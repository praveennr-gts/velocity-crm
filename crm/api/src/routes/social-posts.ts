/**
 * Social posts routes.
 *
 *   GET    /social-posts                list this agent's posts (paged, sortable)
 *   GET    /social-posts/:id            single post
 *   POST   /social-posts                create (draft)
 *   PATCH  /social-posts/:id            partial update
 *   DELETE /social-posts/:id            soft delete
 *   POST   /social-posts/:id/publish    record publish intent (Phase 2: queue the actual publish)
 *
 * All queries scope by (org_id, agent_id) from req.scope. Mutations write
 * an audit_events row so we have a full edit history per post.
 *
 * This route REPLACES the localStorage-based persistence in
 * crm/js/social-marketing.jsx. The client wrapper at
 * window.vSocialApi.* maps directly to these endpoints.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

// ── Zod schemas ─────────────────────────────────────────────────────────────
const POST_TYPES    = ['video', 'carousel', 'photo'] as const;
const ASPECT_RATIOS = ['9:16', '1:1', '16:9']        as const;
const TONES         = ['energetic', 'cinematic', 'luxury'] as const;
const STATUSES      = ['draft', 'scheduled', 'publishing', 'published', 'failed', 'archived'] as const;
const PLATFORMS     = ['instagram', 'facebook', 'tiktok', 'linkedin', 'youtube'] as const;

// CustomStatus is the colored pill the agent customizes — { label, color }.
const CustomStatusBody = z.object({
  label: z.string(),
  color: z.string(),
}).nullable();

// Photo state — one entry per photo in the listing, preserving order
// and inclusion. idx references the position in the listing's photos[]
// array (managed by the listings service).
const PhotoOrderBody = z.array(z.object({
  idx:      z.number().int().nonnegative(),
  included: z.boolean(),
}));

// Shared body shape for create / update. All fields nullable on PATCH;
// on create the required ones come through the CreateBody refinement.
const PostBody = z.object({
  listingId:                z.string().min(1).max(255),
  listingAddr:              z.string().max(255).nullish(),
  listingCity:              z.string().max(255).nullish(),
  primaryPhoto:             z.string().max(2048).nullish(),

  caption:                  z.string().max(10_000).optional(),
  narrationScript:          z.string().max(10_000).optional(),

  postType:                 z.enum(POST_TYPES),
  aspectRatio:              z.enum(ASPECT_RATIOS),
  tone:                     z.enum(TONES),
  voice:                    z.string().max(64).optional(),
  music:                    z.string().max(64).optional(),

  customHeadline:           z.string().max(500).nullish(),
  customSubhead:            z.string().max(500).nullish(),
  customStatus:             CustomStatusBody.optional(),
  customPrice:              z.string().max(64).nullish(),

  hidePrice:                z.boolean().optional(),
  hideStats:                z.boolean().optional(),
  hideStatus:               z.boolean().optional(),
  hideHeadline:             z.boolean().optional(),
  hideSubhead:              z.boolean().optional(),
  hideEnd:                  z.boolean().optional(),

  photoOrder:               PhotoOrderBody.optional(),
  platforms:                z.array(z.enum(PLATFORMS)).optional(),

  status:                   z.enum(STATUSES).optional(),
  scheduledAt:              z.string().datetime({ offset: true }).nullish(),

  renderedVideoUrl:         z.string().max(2048).nullish(),
  renderedVideoDurationMs:  z.number().int().nonnegative().nullish(),
  narrationAudioUrl:        z.string().max(2048).nullish(),
});

// Create allows an optional client-supplied id so optimistic UI in the
// frontend can keep the same id locally and remotely. Must be a valid
// UUID per Postgres column.
const CreateBody = PostBody.extend({ id: z.string().uuid().optional() });

// PATCH accepts a partial. Frontend usually sends only the fields it
// changed (the autosave snapshot keeps writes small).
const UpdateBody = PostBody.partial();

const ListQuery = z.object({
  status:     z.enum(STATUSES).optional(),
  listingId:  z.string().optional(),       // filter to one listing
  limit:      z.coerce.number().int().positive().max(200).default(50),
  offset:     z.coerce.number().int().nonnegative().default(0),
});

const IdParams = z.object({ id: z.string().uuid() });

// ── Helpers ─────────────────────────────────────────────────────────────────
// scheduledAt arrives as an ISO string; the DB wants a Date. NULL passes through.
function parseScheduled(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d : null;
}

// ── Routes ──────────────────────────────────────────────────────────────────
export async function socialPostsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ────────────────────────────────────────────────────────────────
  f.get('/social-posts', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { status, listingId, limit, offset } = req.query;

    const conditions = [
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    ];
    if (status)    conditions.push(eq(schema.socialPosts.status, status));
    if (listingId) conditions.push(eq(schema.socialPosts.listingId, listingId));

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.socialPosts).where(and(...conditions))
        .orderBy(desc(schema.socialPosts.createdAt))
        .limit(limit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.socialPosts).where(and(...conditions)),
    ]);
    const total = countRows[0]?.total ?? 0;

    return { data: rows, pagination: { total, limit, offset, returned: rows.length } };
  });

  // ─── Get one ─────────────────────────────────────────────────────────────
  f.get('/social-posts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);

    if (rows.length === 0) return reply.notFound('Social post not found');

    // Include publish attempts inline — composer needs them to show
    // per-platform status badges on reopen.
    const publishes = await db.select().from(schema.socialPostPublishes)
      .where(eq(schema.socialPostPublishes.postId, id));

    return { ...rows[0], publishes };
  });

  // ─── Create ──────────────────────────────────────────────────────────────
  f.post('/social-posts', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const [created] = await db.insert(schema.socialPosts).values({
      ...(body.id ? { id: body.id } : {}),
      orgId,
      agentId,
      listingId:        body.listingId,
      listingAddr:      body.listingAddr ?? null,
      listingCity:      body.listingCity ?? null,
      primaryPhoto:     body.primaryPhoto ?? null,
      caption:          body.caption ?? '',
      narrationScript:  body.narrationScript ?? '',
      postType:         body.postType,
      aspectRatio:      body.aspectRatio,
      tone:             body.tone,
      voice:            body.voice ?? 'none',
      music:            body.music ?? 'none',
      customHeadline:   body.customHeadline ?? null,
      customSubhead:    body.customSubhead ?? null,
      customStatus:     body.customStatus ?? null,
      customPrice:      body.customPrice ?? null,
      hidePrice:        body.hidePrice    ?? false,
      hideStats:        body.hideStats    ?? false,
      hideStatus:       body.hideStatus   ?? false,
      hideHeadline:     body.hideHeadline ?? false,
      hideSubhead:      body.hideSubhead  ?? false,
      hideEnd:          body.hideEnd      ?? false,
      photoOrder:       body.photoOrder   ?? [],
      platforms:        body.platforms    ?? [],
      status:           body.status       ?? 'draft',
      scheduledAt:      parseScheduled(body.scheduledAt),
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req,
      action: 'create',
      entityType: 'social_post',
      entityId: created.id,
      after: created,
    });

    reply.code(201);
    return created;
  });

  // ─── Update (partial) ────────────────────────────────────────────────────
  f.patch('/social-posts/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    // Read the existing row first so we can record before/after in audit
    // and so a no-such-row returns 404 cleanly.
    const existing = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (existing.length === 0) return reply.notFound('Social post not found');

    // Build the update set from only the fields actually present in the
    // body. This keeps PATCH semantically a partial update — a missing
    // key means "don't touch this column" rather than "set it to null".
    const update: Record<string, unknown> = {};
    if (body.listingAddr     !== undefined) update.listingAddr     = body.listingAddr;
    if (body.listingCity     !== undefined) update.listingCity     = body.listingCity;
    if (body.primaryPhoto    !== undefined) update.primaryPhoto    = body.primaryPhoto;
    if (body.caption         !== undefined) update.caption         = body.caption;
    if (body.narrationScript !== undefined) update.narrationScript = body.narrationScript;
    if (body.postType        !== undefined) update.postType        = body.postType;
    if (body.aspectRatio     !== undefined) update.aspectRatio     = body.aspectRatio;
    if (body.tone            !== undefined) update.tone            = body.tone;
    if (body.voice           !== undefined) update.voice           = body.voice;
    if (body.music           !== undefined) update.music           = body.music;
    if (body.customHeadline  !== undefined) update.customHeadline  = body.customHeadline;
    if (body.customSubhead   !== undefined) update.customSubhead   = body.customSubhead;
    if (body.customStatus    !== undefined) update.customStatus    = body.customStatus;
    if (body.customPrice     !== undefined) update.customPrice     = body.customPrice;
    if (body.hidePrice       !== undefined) update.hidePrice       = body.hidePrice;
    if (body.hideStats       !== undefined) update.hideStats       = body.hideStats;
    if (body.hideStatus      !== undefined) update.hideStatus      = body.hideStatus;
    if (body.hideHeadline    !== undefined) update.hideHeadline    = body.hideHeadline;
    if (body.hideSubhead     !== undefined) update.hideSubhead     = body.hideSubhead;
    if (body.hideEnd         !== undefined) update.hideEnd         = body.hideEnd;
    if (body.photoOrder      !== undefined) update.photoOrder      = body.photoOrder;
    if (body.platforms       !== undefined) update.platforms       = body.platforms;
    if (body.status          !== undefined) update.status          = body.status;
    if (body.scheduledAt     !== undefined) update.scheduledAt     = parseScheduled(body.scheduledAt);
    if (body.renderedVideoUrl !== undefined) update.renderedVideoUrl = body.renderedVideoUrl;
    if (body.renderedVideoDurationMs !== undefined) update.renderedVideoDurationMs = body.renderedVideoDurationMs;
    if (body.narrationAudioUrl !== undefined) update.narrationAudioUrl = body.narrationAudioUrl;

    if (Object.keys(update).length === 0) return existing[0];

    const [updated] = await db.update(schema.socialPosts)
      .set(update)
      .where(and(
        eq(schema.socialPosts.id, id),
        eq(schema.socialPosts.orgId, orgId),
        eq(schema.socialPosts.agentId, agentId),
      ))
      .returning();

    if (!updated) return reply.internalServerError('Update returned no row');

    await recordAudit({
      request: req,
      action: 'update',
      entityType: 'social_post',
      entityId: id,
      before: existing[0],
      after: updated,
    });

    return updated;
  });

  // ─── Soft delete ─────────────────────────────────────────────────────────
  f.delete('/social-posts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const existing = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (existing.length === 0) return reply.notFound('Social post not found');

    const [deleted] = await db.update(schema.socialPosts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.socialPosts.id, id))
      .returning();

    await recordAudit({
      request: req,
      action: 'delete',
      entityType: 'social_post',
      entityId: id,
      before: existing[0],
      after: deleted,
    });

    return { ok: true };
  });

  // ─── Publish ─────────────────────────────────────────────────────────────
  // Phase 1 (this commit): records the publish INTENT — creates one
  // social_post_publishes row per selected platform with status='pending'
  // and flips the post's status to 'publishing'. The actual upload + post
  // happens in Stage 5 (Meta) / Stage 6 (TikTok/LinkedIn) of the Phase 2
  // roadmap. Until then, these pending rows are just records of intent.
  f.post('/social-posts/:id/publish', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const existing = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (existing.length === 0) return reply.notFound('Social post not found');

    const post = existing[0]!;
    const platforms = Array.isArray(post.platforms) ? post.platforms : [];
    if (platforms.length === 0) {
      return reply.badRequest('Post has no target platforms selected');
    }

    // Mark the post as publishing.
    await db.update(schema.socialPosts)
      .set({ status: 'publishing' })
      .where(eq(schema.socialPosts.id, id));

    // Create one pending publish row per platform. Idempotent-ish: we
    // don't dedupe here because a re-publish is a legitimate user action
    // (e.g., the agent fixes a failed post and re-publishes).
    const publishRows = platforms.map(p => ({
      orgId,
      postId: id,
      agentId,
      platform: p,
      status: 'pending',
    }));

    const created = await db.insert(schema.socialPostPublishes)
      .values(publishRows)
      .returning();

    await recordAudit({
      request: req,
      action: 'publish_queued',
      entityType: 'social_post',
      entityId: id,
      metadata: { platforms },
    });

    return { ok: true, publishes: created };
  });
}
