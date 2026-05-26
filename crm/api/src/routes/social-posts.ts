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
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { env } from '../lib/env.js';
import { submitRender, registerMockCallbackDispatcher, isShotstackLive } from '../lib/shotstack.js';
import { buildShotstackEdit } from '../lib/shotstack-spec.js';
import { ensureMusicOnShotstack, uploadToShotstack } from '../lib/shotstack-ingest.js';
import {
  MUSIC_TRACKS, type MusicTrackPublic,
  toPublic, tracksByStyle, selectTrackForRender,
} from '../lib/music-library.js';
import { promises as fs, createReadStream, statSync } from 'node:fs';
import { join as joinPath, normalize as normalizePath } from 'node:path';
import { listingsDb, schema as listingsSchema } from '../db/listings-client.js';
import { synthesizeVoice, isAzureSpeechLive } from '../lib/azure-speech.js';
import { enqueuePublish, PUBLISH_PRIORITY, cancelPublishJobsForPostId } from '../lib/social-publish-queue.js';
import { cancelRenderJobsForPostId } from '../lib/render-queue.js';
import { resolvePublicVideoUrl } from '../lib/public-video-url.js';
import { isPlatformLive } from '../lib/publishers/registry.js';
import { generateCopy, isAnthropicLive, lintCopy } from '../lib/anthropic.js';

// ── Zod schemas ─────────────────────────────────────────────────────────────
const POST_TYPES    = ['video', 'carousel', 'photo'] as const;
const ASPECT_RATIOS = ['9:16', '1:1', '16:9']        as const;
const TONES         = ['energetic', 'cinematic', 'luxury'] as const;
const STATUSES      = ['draft', 'scheduled', 'publishing', 'published', 'failed', 'archived'] as const;
const PLATFORMS     = ['instagram', 'facebook', 'tiktok', 'youtube'] as const;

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
  // Composer volume slider values. Three discrete steps to match the
  // 3-stop UI control. Render route maps these to Shotstack's 0..1
  // linear volume scale via VOLUME_LEVELS (shotstack-spec.ts).
  musicVolume:              z.enum(['low', 'medium', 'high']).optional(),
  voiceVolume:              z.enum(['low', 'medium', 'high']).optional(),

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

    // Attach per-post publish rows inline so the landing-page cards can
    // render per-platform state (Retrying / Posted to N of M / Failed)
    // without an N+1 fetch. One round-trip with WHERE post_id IN (...).
    // Skipped when the page is empty.
    let publishesByPost = new Map<string, typeof schema.socialPostPublishes.$inferSelect[]>();
    if (rows.length > 0) {
      const postIds = rows.map(r => r.id);
      const allPublishes = await db.select().from(schema.socialPostPublishes)
        .where(inArray(schema.socialPostPublishes.postId, postIds));
      for (const p of allPublishes) {
        const arr = publishesByPost.get(p.postId) ?? [];
        arr.push(p);
        publishesByPost.set(p.postId, arr);
      }
    }
    const data = rows.map(r => ({ ...r, publishes: publishesByPost.get(r.id) ?? [] }));

    return { data, pagination: { total, limit, offset, returned: rows.length } };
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
      musicVolume:      body.musicVolume ?? 'medium',
      voiceVolume:      body.voiceVolume ?? 'medium',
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
      // Pass-through render output when the client provides it. The
      // composer leaves these null on a fresh CREATE (render hasn't
      // happened yet), but the Duplicate flow clones the rendered MP4
      // from the source post — without these fields on insert, the
      // duplicate would land as "Saved Draft" instead of "Created"
      // (the card needs renderedVideoUrl populated to flip into the
      // isReadyToPublish branch of the status pyramid).
      renderedVideoUrl:        body.renderedVideoUrl ?? null,
      renderedVideoDurationMs: body.renderedVideoDurationMs ?? null,
      narrationAudioUrl:       body.narrationAudioUrl ?? null,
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
    if (body.musicVolume     !== undefined) update.musicVolume     = body.musicVolume;
    if (body.voiceVolume     !== undefined) update.voiceVolume     = body.voiceVolume;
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

    // Invalidate the cached voiceover when any input that drives
    // synthesis changes (script text, voice id, tone-derived rate).
    // The next render re-synthesizes with the new values. Skip when
    // the caller explicitly passed narrationAudioUrl in the body
    // (they're authoritative — they may be saving a fresh synth).
    if (body.narrationAudioUrl === undefined) {
      const inputChanged =
        (body.narrationScript !== undefined && body.narrationScript !== existing[0]!.narrationScript) ||
        (body.voice !== undefined && body.voice !== existing[0]!.voice) ||
        (body.tone !== undefined && body.tone !== existing[0]!.tone);
      if (inputChanged) update.narrationAudioUrl = null;
    }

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

    // Cancel any in-flight render + publish jobs for this post so we
    // don't keep burning CPU / Shotstack credits / Meta API calls on
    // content the agent already discarded. Both helpers are best-
    // effort (silent on Redis errors) so a queue outage doesn't
    // block the deletion. The render worker also re-checks deletedAt
    // at job start as defense in depth for the race where a worker
    // had already pulled the job between our list + remove calls.
    const [cancelledRenders, cancelledPublishes] = await Promise.all([
      cancelRenderJobsForPostId(id),
      cancelPublishJobsForPostId(id),
    ]);
    if (cancelledRenders > 0 || cancelledPublishes > 0) {
      req.log.info(
        { postId: id, cancelledRenders, cancelledPublishes },
        'cancelled in-flight queue jobs on post delete',
      );
    }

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

  // The legacy "Phase 1" POST /social-posts/:id/publish placeholder was
  // removed in the social-publishing branch — the real implementation
  // (which enqueues real BullMQ jobs against MetaPublisher) lives
  // further down in this file. Two registrations of the same route
  // were causing FST_ERR_DUPLICATED_ROUTE on API boot.

  // ─── Render progress ─────────────────────────────────────────────────────
  // Returns the current progress (0-100) and state of the most recent
  // render job for this post. The frontend polls this every few seconds
  // while a card is in the "rendering" state so the badge can show
  // real percent-complete instead of just elapsed time.
  //
  // Returns null fields when no job is found (rendered already / job
  // aged out of BullMQ history). Frontend falls back to elapsed-time
  // display in that case.
  f.get('/social-posts/:id/render-progress', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    // Security: confirm the post belongs to this agent before
    // disclosing any render state (otherwise this endpoint becomes
    // a side-channel for guessing post ids across orgs).
    const existing = await db.select({ id: schema.socialPosts.id })
      .from(schema.socialPosts)
      .where(and(
        eq(schema.socialPosts.id, id),
        eq(schema.socialPosts.orgId, orgId),
        eq(schema.socialPosts.agentId, agentId),
        isNull(schema.socialPosts.deletedAt),
      ))
      .limit(1);
    if (existing.length === 0) return reply.notFound('Social post not found');
    const { getRenderJobByPostId } = await import('../lib/render-queue.js');
    const info = await getRenderJobByPostId(id);
    if (!info) return { progress: null, state: null };
    return info;
  });

  // ─── Render ──────────────────────────────────────────────────────────────
  // Triggers a Shotstack render for this post. Returns immediately with
  // the Shotstack job id; the actual MP4 lands via the webhook below
  // (`/social-renders/callback`) which updates the post's
  // rendered_video_url. Frontend polls GET /social-posts/:id to detect
  // completion.
  //
  // In mock mode (no SHOTSTACK_API_KEY set) the entire flow still runs
  // — the mock callback dispatcher is registered below and fires after
  // a fake delay with a placeholder MP4 URL.
  f.post('/social-posts/:id/render', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    // Optional debug override — the composer's P1-P8 buttons POST
    // { patternOverride: 0..7 } so the agent can render the same
    // post repeatedly against each Ken Burns pattern. We accept any
    // integer in [0,7]; the composition clamps again and falls back
    // to PATTERN_ORDER rotation if invalid. Body is intentionally
    // schema-less here because /render's default call has no body
    // and Fastify would otherwise 400 the empty payload.
    const rawOverride = (req.body as { patternOverride?: unknown } | undefined)?.patternOverride;
    const patternOverride =
      typeof rawOverride === 'number' && Number.isFinite(rawOverride) && rawOverride >= 0 && rawOverride < 8
        ? Math.floor(rawOverride)
        : null;

    const existing = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (existing.length === 0) return reply.notFound('Social post not found');
    const post = existing[0]!;

    // If this is a retry of a previously-failed render, bump the
    // renderRetryCount so the card UI can show the progressive
    // escalation states (1st retry → 2nd attempt → Contact Support).
    // Mirrors the publish-retry counter on social_post_publishes.
    // We DON'T reset to draft here — the worker will flip status back
    // to whatever it should be when the render completes (or fails again).
    if (post.status === 'failed') {
      await db.update(schema.socialPosts).set({
        renderRetryCount: (post.renderRetryCount ?? 0) + 1,
        updatedAt: new Date(),
      }).where(eq(schema.socialPosts.id, id));
    }

    // Materialize the photo list. The post stores photo_order (array of
    // { idx, included }); the actual URLs live on the listing row in
    // the listings DB. Pull them, then filter+order.
    if (!listingsDb) {
      return reply.serviceUnavailable('Listings service unavailable — cannot resolve photo URLs');
    }
    const listingRows = await listingsDb.select().from(listingsSchema.listings)
      .where(eq(listingsSchema.listings.id, post.listingId)).limit(1);
    if (listingRows.length === 0) {
      return reply.unprocessableEntity('Listing for this post no longer exists');
    }
    const listingPhotos = (listingRows[0]!.photos as string[]) ?? [];
    const photoOrder = (post.photoOrder ?? []) as { idx: number; included: boolean }[];
    const orderedIncluded = photoOrder
      .filter(p => p.included && p.idx >= 0 && p.idx < listingPhotos.length)
      .map(p => listingPhotos[p.idx]!);
    // Fallback: if photo_order is empty (shouldn't happen but defend
    // against legacy localStorage migrations), use the listing photos
    // up to the 8-photo cap.
    const finalPhotos = orderedIncluded.length > 0 ? orderedIncluded : listingPhotos.slice(0, 8);
    if (finalPhotos.length === 0) {
      return reply.unprocessableEntity('No photos selected for this post');
    }

    // Build the Shotstack edit JSON.
    const callbackUrl = env.CRM_API_PUBLIC_URL
      ? `${env.CRM_API_PUBLIC_URL.replace(/\/$/, '')}/social-renders/callback`
      : undefined;

    // Resolve music + voiceover URLs. Both are PUBLIC URLs that
    // Shotstack workers can fetch. CRM_API_PUBLIC_URL is required for
    // the live path — in dev (mock Shotstack) we'd hand a localhost URL
    // that Shotstack can't reach, which is fine because mock mode never
    // actually fetches anything. Mock just stores the URL alongside the
    // edit so we can inspect what would be sent.
    const publicBase = env.CRM_API_PUBLIC_URL?.replace(/\/$/, '') || '';
    // post.music can be either a style ("cinematic") or a specific
    // track id ("cinematic-1"). selectTrackForRender accepts either.
    const selectedTrack = await selectTrackForRender(post.music || 'none', musicFileExists);
    // Music URL resolution — three paths:
    //   1. Live Shotstack: upload (once) to Shotstack's Ingest API
    //      and use the resulting CDN URL. Cached in-process by track
    //      id; subsequent renders reuse without re-uploading.
    //   2. Mock Shotstack with CRM_API_PUBLIC_URL set: use that URL.
    //   3. Mock Shotstack without public URL: local path (mock
    //      doesn't fetch anything, so this is fine for in-process
    //      mock callback testing).
    let musicUrl: string | undefined;
    if (selectedTrack) {
      if (isShotstackLive()) {
        try {
          const bytes = await fs.readFile(joinPath(MUSIC_DIR, selectedTrack.file));
          musicUrl = await ensureMusicOnShotstack(selectedTrack.id, bytes);
          req.log.info({ trackId: selectedTrack.id }, 'music ready on Shotstack CDN');
        } catch (err: any) {
          req.log.warn({ err, trackId: selectedTrack.id }, 'Shotstack music upload failed — render proceeds silent');
        }
      } else {
        musicUrl = publicBase ? `${publicBase}/music/${selectedTrack.file}` : `/music/${selectedTrack.file}`;
      }
    }
    // Voice synthesis at render time. Previously the composer's
    // Generate Voice button pre-synthesized the audio and stored it
    // on the post row; we removed that button to simplify the UI.
    // Now if narrationAudioUrl is null AND the post has a voice +
    // script, we synthesize on the fly here and cache the result
    // on the post row so subsequent renders of the same post don't
    // burn additional Azure quota.
    //
    // Voice URL caveat: same Shotstack-fetch problem as music.
    // narrationAudioUrl is a base64 data: URL which Shotstack's
    // render workers won't accept — they want https URLs. So when
    // there's no public CRM_API_PUBLIC_URL configured AND we're
    // in live Shotstack mode, we skip voice too. Mock mode doesn't
    // fetch anything so data: URLs pass through fine.
    let voiceoverUrl: string | undefined = post.narrationAudioUrl || undefined;
    if (!voiceoverUrl && post.voice && post.voice !== 'none' && post.narrationScript?.trim()) {
      try {
        // Voice rate stays MEDIUM regardless of video speed.
        //
        // Earlier we mapped fast/slow speed to Azure's fast/slow
        // prosody — agent feedback was that "slow" speech sounded
        // robotic and stilted (Azure's slow rate inserts pauses +
        // elongates vowels in a way that lands "off" for short
        // copy). Decoupling voice rate from video speed keeps the
        // narration natural-sounding; the video pacing adjusts to
        // the script length on its own via slot duration.
        //
        // If we ever need to tighten / loosen voice timing
        // independently, we can expose a "voice tempo" slider
        // separately from the video speed slider — for now,
        // medium-natural is the right default.
        const rate = 'medium';
        const result = await synthesizeVoice({ text: post.narrationScript, voice: post.voice, rate });
        voiceoverUrl = result.audioUrl;
        // For LIVE Shotstack, the data: URL Azure returns is useless
        // — Shotstack workers want an https URL. Upload the raw MP3
        // bytes to Shotstack's Ingest CDN, then cache that hosted URL
        // on the post row instead of the data URL. Subsequent renders
        // reuse the hosted URL with zero re-upload.
        if (isShotstackLive() && voiceoverUrl.startsWith('data:audio/mp3;base64,')) {
          const b64 = voiceoverUrl.slice('data:audio/mp3;base64,'.length);
          const bytes = Buffer.from(b64, 'base64');
          try {
            // The data URL is "data:audio/mp3;base64,..." — pass .mp3
            // as the filename so Shotstack's ingest can detect the
            // file type during processing. Without an extension the
            // processing step fails and we fall back to silent render.
            voiceoverUrl = await uploadToShotstack(bytes, `voice:${id}`, `voice-${id}.mp3`);
            req.log.info({ postId: id }, 'voiceover uploaded to Shotstack CDN');
          } catch (uErr: any) {
            req.log.warn({ err: uErr, postId: id }, 'Shotstack voice upload failed — render proceeds silent');
            voiceoverUrl = undefined;
          }
        }
        // Persist whatever URL we ended up with (hosted in live mode,
        // data URL in mock mode) so future renders skip the synth
        // step entirely. Invalidation happens in the PATCH route
        // when script/voice/tone changes.
        if (voiceoverUrl) {
          await db.update(schema.socialPosts).set({ narrationAudioUrl: voiceoverUrl })
            .where(eq(schema.socialPosts.id, id));
        }
        req.log.info({ postId: id, mock: result.mock, chars: post.narrationScript.length },
          'auto-synthesized voiceover on render');
      } catch (err: any) {
        req.log.warn({ err, postId: id }, 'auto-synthesis failed — render will proceed without voiceover');
      }
    }

    // voiceoverUrl by this point is either a Shotstack CDN URL (live
    // mode, post-ingest), a data: URL (mock mode, OK because mock
    // doesn't fetch), or undefined (no voice, or upload failed).
    // Build the overlay payload — status pill + address + price +
    // stats composited over the photos. Pull listing data (price /
    // beds / baths / sqft) as the canonical source, then layer the
    // agent's per-post overrides (customStatus / customHeadline /
    // customPrice) on top. Each "hide_*" boolean toggles its piece
    // off so agents can suppress data they don't want shown.
    const listing = listingRows[0]!;
    // Default status: "JUST LISTED" when no custom status set. Matches
    // the preview's default-status logic and reads as the most common
    // real-estate label. Agents can override per-post.
    const statusLabel = post.hideStatus
      ? undefined
      : (post.customStatus?.label || 'JUST LISTED');
    const statusColor = post.customStatus?.color || '#5a52e0';
    // Price formatter — match the preview's "$12.5M / $750K / $4,250"
    // pattern so the rendered MP4 reads the same as what the agent
    // saw in the editor.
    const fmtPrice = (n: number | null | undefined): string | undefined => {
      if (!n || n <= 0) return undefined;
      if (n >= 1_000_000) {
        const m = n / 1_000_000;
        return `$${m >= 10 ? m.toFixed(1).replace(/\.0$/, '') : m.toFixed(2).replace(/\.?0+$/, '')}M`;
      }
      if (n >= 10_000) return `$${Math.round(n / 1000)}K`;
      return `$${n.toLocaleString('en-US')}`;
    };
    const priceText = post.customPrice || fmtPrice(listing.price);
    // Headline / subhead — mirror the AnimatedPostPreview's resolution
    // pattern exactly so the rendered MP4 reads the same as the
    // preview. customHeadline overrides; otherwise fall back to the
    // listing address. Same for subhead → listing city.
    //
    // This used to render BOTH the custom headline AND a separate
    // address line, which produced duplicate text on screen when the
    // agent set their custom_headline to the address itself. We now
    // collapse to a single resolved value, exactly like the preview.
    const headline = post.hideHeadline
      ? undefined
      : ((post.customHeadline && post.customHeadline.trim()) || post.listingAddr || undefined);
    const subhead = post.hideSubhead
      ? undefined
      : ((post.customSubhead && post.customSubhead.trim()) || post.listingCity || undefined);

    // ── Render engine selection ──
    // RENDER_ENGINE=remotion → enqueue a BullMQ job, worker container
    //                          (crm/render) renders + writes back to
    //                          the row.
    // RENDER_ENGINE=shotstack (default for backward compat during
    //                          cutover) → use the legacy Shotstack
    //                          submission path below.
    //
    // Both paths end the same way: rendered_video_url eventually gets
    // populated on the social_posts row and the frontend's polling
    // picks it up. Frontend doesn't know or care which engine ran.
    const engine = (process.env.RENDER_ENGINE ?? 'shotstack').toLowerCase();

    // Resolve overlay payload — shared by both engines so we have ONE
    // definition of "what the rendered video should show."
    const overlays = {
      status: statusLabel,
      statusColor,
      headline,
      subhead,
      // Stats — individual fields, rendered magazine-style by both
      // engines (Remotion via JSX, Shotstack-spec via HTML).
      beds:  post.hideStats ? undefined : (listing.beds  || undefined),
      baths: post.hideStats ? undefined : (listing.baths || undefined),
      sqft:  post.hideStats ? undefined : (listing.sqft  || undefined),
      // Price — formatted string. Custom override (e.g., "Inquire")
      // OR the formatted listing price. Suppressed by hide_price.
      price: post.hidePrice ? undefined : priceText,
    };

    if (engine === 'remotion') {
      // Remotion path: enqueue and return immediately. Worker container
      // pulls the job, renders, muxes voice + music, uploads to storage,
      // writes rendered_video_url back to this row.
      //
      // Volume mapping — the worker takes ALREADY-resolved linear gains,
      // not slider labels. We translate "low"/"medium"/"high" here
      // because the API has the slider labels and the worker shouldn't
      // have to duplicate the table.
      // Bumped from 0.60/0.85/1.00 to match the frontend's higher
      // VOICE_VOLUME_LEVELS so the rendered MP4's voice loudness
      // matches what the agent heard during audition. Change both
      // places together or the in-modal audition will drift from
      // the actual render.
      const VOICE_GAINS: Record<string, number> = { low: 0.75, medium: 0.92, high: 1.00 };
      // Per-voice loudness compensation. Azure's en-GB voices (Sonia,
      // Ryan) ship ~3 dB quieter than the en-US neural set, so a
      // boost factor levels them out. Mirrors VOICE_GAIN_COMPENSATION
      // in crm/js/social-marketing.jsx — change BOTH places or the
      // in-modal audition drifts from what the rendered MP4 sounds
      // like. 1.0 = pass through unchanged; >1 = louder.
      const VOICE_GAIN_COMPENSATION: Record<string, number> = {
        // Female (7)
        aria: 1.0, ava: 1.0, cora: 1.0, emma: 1.0, jenny: 1.0, michelle: 1.0,
        sonia: 1.4,                          // British female — +3 dB
        // Male (7)
        andrew: 1.0, brian: 1.0, davis: 1.0, eric: 1.0, jason: 1.0, tony: 1.0,
        ryan: 1.4,                           // British male — +3 dB
      };
      // Music ducks when voice is present (broadcast convention).
      const MUSIC_GAINS_VOICE: Record<string, number> = { low: 0.10, medium: 0.25, high: 0.40 };
      const MUSIC_GAINS_NO_VOICE: Record<string, number> = { low: 0.30, medium: 0.65, high: 1.00 };
      const musicVol = (voiceoverUrl ? MUSIC_GAINS_VOICE : MUSIC_GAINS_NO_VOICE)[post.musicVolume] ?? 0.65;
      const sliderVoice = VOICE_GAINS[post.voiceVolume] ?? 0.85;
      const voiceComp  = VOICE_GAIN_COMPENSATION[post.voice ?? ''] ?? 1.0;
      // Final voice gain — slider × per-voice compensation, capped
      // at 1.0 so we never feed an over-unity gain to ffmpeg (which
      // would clip on loud syllables).
      const voiceVol = Math.min(1.0, sliderVoice * voiceComp);

      // Voice URL handling: if voiceoverUrl is a data: URL (mock mode
      // or pre-Shotstack-ingest legacy), Remotion's worker can't fetch
      // it directly. For now we pass it through and let the worker
      // decode the base64 (TODO: standardize on http(s):// URLs only).
      // Music URL: the worker mounts the API's /app/static/music
      // volume so it can read MP3 files by local path. Use the
      // selectedTrack.file (the actual on-disk filename) rather than
      // synthesizing one from the id — file names follow the track
      // TITLE convention now (e.g. "You Got Jazz.mp3"), not the
      // legacy "<id>.mp3" pattern. Building the path from id would
      // produce "/static/music/lounge-1.mp3" which doesn't exist
      // (the file is "cinematic-1.mp3") and ffmpeg fails the mux.
      const musicLocalPath = selectedTrack
        ? `/static/music/${selectedTrack.file}`
        : null;

      const { enqueueRender } = await import('../lib/render-queue.js');
      try {
        const jobId = await enqueueRender({
          postId: id,
          props: {
            photos: finalPhotos,
            tone: post.tone as 'energetic' | 'cinematic' | 'luxury',
            aspectRatio: post.aspectRatio as '9:16' | '1:1' | '16:9',
            overlays,
            // Forwarded to the composition. null = use env / rotation.
            patternOverride,
          },
          voiceSrc: voiceoverUrl ?? null,
          musicSrc: musicLocalPath,
          voiceVolume: voiceVol,
          musicVolume: musicVol,
        });
        req.log.info({ postId: id, jobId }, 'enqueued remotion render');
        // Note: we don't persist the BullMQ job id on the post row
        // (social_posts has no metadata column today). If we ever need
        // job→post lookups for debugging, the worker logs both ids.
        return { jobId, engine: 'remotion', mock: false };
      } catch (err: any) {
        req.log.error({ err }, 'remotion enqueue failed');
        return reply.serviceUnavailable('Render service unavailable: ' + (err?.message ?? 'unknown'));
      }
    }

    // ── Legacy Shotstack path (kept as fallback) ──
    const edit = buildShotstackEdit({
      postId: id,
      photos: finalPhotos,
      tone: post.tone,
      aspectRatio: post.aspectRatio as '9:16' | '1:1' | '16:9',
      callbackUrl: isShotstackLive() ? callbackUrl : undefined,
      musicUrl,
      voiceoverUrl,
      // Volume preferences from the post row — agent's composer-time
      // slider values, persisted so the render matches what they heard.
      musicVolume: post.musicVolume as 'low' | 'medium' | 'high',
      voiceVolume: post.voiceVolume as 'low' | 'medium' | 'high',
      overlays,
    });

    // Submit to Shotstack (or trigger mock).
    let submit;
    try {
      submit = await submitRender(edit);
    } catch (err: any) {
      req.log.error({ err }, 'shotstack submit failed');
      return reply.serviceUnavailable('Render service unavailable: ' + (err?.message ?? 'unknown'));
    }

    // Persist the job id in metadata. Even in mock mode this lets the
    // callback handler reverse-lookup the post when it fires.
    const updatedMetadata: Record<string, unknown> = {
      shotstackJobId: submit.jobId,
      mock: submit.mock,
      submittedAt: new Date().toISOString(),
    };
    await db.update(schema.socialPosts).set({
      // Reset previous render URL — the frontend uses null to mean
      // "render in progress, please poll."
      renderedVideoUrl: null,
      // No status enum change here — render is independent of the
      // post publish lifecycle (a post may render multiple times
      // during composition before the agent hits Publish).
    }).where(eq(schema.socialPosts.id, id));

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'social_post',
      entityId: id,
      metadata: { event: 'render_submitted', ...updatedMetadata },
    });

    return { ok: true, jobId: submit.jobId, mock: submit.mock };
  });

  // ─── Render callback (Shotstack webhook OR mock dispatcher) ──────────────
  // POST /social-renders/callback — Shotstack hits this when a render
  // completes (or fails). The body looks like:
  //   { type:'render', action:'render', id:<jobId>, status:'done', url:<mp4> }
  //
  // Mock mode (no SHOTSTACK_API_KEY) reuses the same handler in-process
  // via registerMockCallbackDispatcher (see below).
  //
  // Auth: this is a PUBLIC route (Shotstack doesn't sign callbacks by
  // default in the free tier). In production we'd add a shared-secret
  // header. For mock + dev, an unauthenticated handler is fine.
  async function processRenderCallback(payload: any) {
    const jobId = String(payload?.id ?? '');
    const status = String(payload?.status ?? '');
    const url = payload?.url ?? null;
    if (!jobId) return;

    // Find the post by Shotstack job id. We can't index audit_events
    // directly so we scan posts that haven't been rendered yet — for
    // typical agent volume (low) this is fine; if it scales, store the
    // job id on the post row directly in a follow-up.
    const candidates = await db.select().from(schema.socialPosts).where(and(
      isNull(schema.socialPosts.deletedAt),
      isNull(schema.socialPosts.renderedVideoUrl),
    )).limit(500);

    // Match via audit metadata — recordAudit stored shotstackJobId
    // when we submitted. Linear scan is OK at small scale.
    for (const post of candidates) {
      const auditRows = await db.select().from(schema.auditEvents)
        .where(and(
          eq(schema.auditEvents.entityType, 'social_post'),
          eq(schema.auditEvents.entityId, post.id),
        ))
        .orderBy(desc(schema.auditEvents.ts))
        .limit(20);
      const match = auditRows.find(a => {
        const meta = a.metadata as Record<string, unknown> | null;
        return meta && meta.shotstackJobId === jobId;
      });
      if (!match) continue;

      // Found our post. Update it.
      if (status === 'done' && url) {
        await db.update(schema.socialPosts).set({
          renderedVideoUrl: url,
          // Reset render-retry counter on success so a later failed
          // re-render (e.g., after the agent edits + re-renders) starts
          // fresh from the 1st-attempt state instead of inheriting the
          // last failure's count.
          renderRetryCount: 0,
        }).where(eq(schema.socialPosts.id, post.id));
      } else if (status === 'failed') {
        // Leave renderedVideoUrl null so the frontend keeps showing
        // "render failed — try again." A future commit can persist the
        // failure reason on the post row.
        console.warn(`[render-callback] post ${post.id} render failed:`, payload?.error);
      }
      // Match found — stop looking.
      return;
    }
    console.warn(`[render-callback] received jobId ${jobId} but no matching post found`);
  }

  // Public webhook endpoint. No auth in v1 (Shotstack stage env doesn't
  // sign callbacks). Production hardening: shared secret in header.
  fastify.post('/social-renders/callback', async (req, reply) => {
    try {
      await processRenderCallback(req.body);
      return { ok: true };
    } catch (err: any) {
      req.log.error({ err }, 'render-callback processing failed');
      return reply.internalServerError('callback processing failed');
    }
  });

  // Mock-mode dispatcher: bypass HTTP, just invoke the handler directly
  // ~5s after submission (per shotstack.ts setTimeout).
  registerMockCallbackDispatcher(processRenderCallback);

  // ─── Synthesize voiceover (Azure AI Speech) ──────────────────────────────
  // Renders the post's narration_script into an MP3 via Azure's neural
  // TTS, stores the result on the post as narration_audio_url. In mock
  // mode (no AZURE_SPEECH_KEY) returns a tiny silent audio data URL so
  // the rest of the pipeline can be exercised.
  //
  // The audio URL is what Stage 2b will mux into the Shotstack render
  // as the voiceover track (separate from any background music from
  // Stage 4). For now it's just stored — the composer can play it
  // back via the audio preview when the agent unmutes.
  f.post('/social-posts/:id/synthesize-voice', { schema: { params: IdParams } }, async (req, reply) => {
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

    if (!post.narrationScript?.trim()) {
      return reply.badRequest('Post has no narration_script — nothing to synthesize');
    }
    if (!post.voice || post.voice === 'none') {
      return reply.badRequest('Post has no voice selected');
    }

    let result;
    try {
      result = await synthesizeVoice({
        text: post.narrationScript,
        voice: post.voice,
        // Voice rate is ALWAYS 'medium'. The post's `tone` field
        // controls VISUAL pacing (Ken Burns slot duration) — not
        // speech speed. Mapping luxury→slow elongates Azure vowels
        // in a way agents flagged as "robotic" on short narration.
        // Matches the locked 'medium' rate the render path uses
        // (this file, line ~564) and the Preview button in
        // crm/js/social-marketing.jsx.
        rate: 'medium',
      });
    } catch (err: any) {
      req.log.error({ err }, 'azure tts failed');
      return reply.serviceUnavailable('Voice synthesis failed: ' + (err?.message ?? 'unknown'));
    }

    await db.update(schema.socialPosts).set({
      narrationAudioUrl: result.audioUrl,
    }).where(eq(schema.socialPosts.id, id));

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'social_post',
      entityId: id,
      metadata: {
        event: 'voice_synthesized',
        voice: post.voice,
        chars: post.narrationScript.length,
        durationMs: result.durationMs,
        mock: result.mock,
      },
    });

    return {
      ok: true,
      durationMs: result.durationMs,
      mock: result.mock,
      // Don't return the audioUrl in the response — it's a potentially
      // large data: URL. The frontend re-fetches the post (GET) to get it.
    };
  });

  // ─── AI-generated caption / narration (Anthropic Claude) ─────────────────
  // Generates a fresh caption OR narration script from the post's
  // listing data via Claude. Replaces the deterministic template
  // output the frontend's AI Generate buttons currently produce.
  //
  // Two routes (one per copy type) so the agent can regenerate either
  // independently and the prompt is tuned per output (caption is
  // punchy + hashtagged; narration is spoken-word + no hashtags).
  //
  // The result is returned in the response body AND written to the
  // appropriate post column (caption or narration_script). Frontend
  // can either use the response directly (fast) or re-fetch the post
  // (canonical).
  //
  // When ANTHROPIC_API_KEY isn't set, the routes still work — they
  // return the same templated string the frontend used to generate
  // locally, so existing behavior is preserved.
  const GenerateQuery = z.object({
    // Hard char cap, used by the LLM as a soft constraint and by the
    // server as a hard post-process truncation. Defaults match the
    // composer's defaults (280 for caption / dynamic for narration).
    maxChars: z.coerce.number().int().positive().max(2000).optional(),
    agentVoiceNotes: z.string().max(500).optional(),
  });

  async function loadPostAndListing(id: string, scope: { orgId: string; agentId: string }, reply: any) {
    const existing = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, id),
      eq(schema.socialPosts.orgId, scope.orgId),
      eq(schema.socialPosts.agentId, scope.agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (existing.length === 0) { reply.notFound('Social post not found'); return null; }
    const post = existing[0]!;

    if (!listingsDb) {
      reply.serviceUnavailable('Listings service unavailable — cannot read listing data for caption generation');
      return null;
    }
    const listingRows = await listingsDb.select().from(listingsSchema.listings)
      .where(eq(listingsSchema.listings.id, post.listingId)).limit(1);
    if (listingRows.length === 0) {
      reply.unprocessableEntity('Listing for this post no longer exists');
      return null;
    }
    return { post, listing: listingRows[0]! };
  }

  f.post('/social-posts/:id/generate-caption', {
    schema: { params: IdParams, querystring: GenerateQuery },
  }, async (req, reply) => {
    const ctx = await loadPostAndListing(req.params.id, req.scope, reply);
    if (!ctx) return;
    const { post, listing } = ctx;
    const maxChars = req.query.maxChars ?? 280;

    let result;
    try {
      result = await generateCopy({
        kind: 'caption',
        listing: {
          addr: listing.addr,
          city: listing.city,
          state: listing.state,
          price: Number(listing.price),
          beds: listing.beds,
          baths: listing.baths,
          sqft: listing.sqft,
          type: listing.type,
          status: listing.status,
          description: listing.description ?? null,
        },
        tone: post.tone as 'energetic' | 'cinematic' | 'luxury',
        maxChars,
        agentVoiceNotes: req.query.agentVoiceNotes,
      });
    } catch (err: any) {
      req.log.error({ err }, 'caption generation failed');
      return reply.serviceUnavailable('Caption generation failed: ' + (err?.message ?? 'unknown'));
    }

    // Hard-truncate at maxChars in case the model overshot. Drops mid-
    // word; the agent can edit. Better than blowing the platform limit.
    const text = result.text.length > maxChars
      ? result.text.slice(0, maxChars).trim()
      : result.text;

    await db.update(schema.socialPosts).set({ caption: text })
      .where(eq(schema.socialPosts.id, post.id));

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'social_post',
      entityId: post.id,
      metadata: {
        event: 'caption_generated',
        mock: result.mock,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        chars: text.length,
      },
    });

    return { ok: true, text, mock: result.mock };
  });

  // ─── Stateless generation (no post required) ────────────────────────────
  // Generates a caption or narration WITHOUT persisting anything. Used by
  // the composer's AI Generate buttons so the agent can preview AI output
  // without committing the post to the DB. The post-specific endpoints
  // below ALSO exist for cases where we DO want to write the result back
  // to a saved post (e.g., from an automation pipeline).
  const StatelessGenerateBody = z.object({
    listingId: z.string().min(1),
    tone: z.enum(['energetic', 'cinematic', 'luxury']),
    maxChars: z.coerce.number().int().positive().max(2000).optional(),
    agentVoiceNotes: z.string().max(500).optional(),
    // For narration only — used to size the script to the video loop.
    photoCount: z.coerce.number().int().positive().max(50).optional(),
  });

  async function loadListing(listingId: string, reply: any) {
    if (!listingsDb) {
      reply.serviceUnavailable('Listings service unavailable');
      return null;
    }
    const rows = await listingsDb.select().from(listingsSchema.listings)
      .where(eq(listingsSchema.listings.id, listingId)).limit(1);
    if (rows.length === 0) { reply.notFound('Listing not found'); return null; }
    return rows[0]!;
  }

  f.post('/social-marketing/generate-caption', { schema: { body: StatelessGenerateBody } }, async (req, reply) => {
    const { listingId, tone, maxChars: requestedMax, agentVoiceNotes } = req.body;
    const listing = await loadListing(listingId, reply);
    if (!listing) return;
    const maxChars = requestedMax ?? 280;
    let result;
    try {
      result = await generateCopy({
        kind: 'caption',
        listing: {
          addr: listing.addr, city: listing.city, state: listing.state,
          price: Number(listing.price), beds: listing.beds, baths: listing.baths,
          sqft: listing.sqft, type: listing.type, status: listing.status,
          description: listing.description ?? null,
        },
        tone, maxChars, agentVoiceNotes,
      });
    } catch (err: any) {
      req.log.error({ err }, 'stateless caption generation failed');
      return reply.serviceUnavailable('Caption generation failed: ' + (err?.message ?? 'unknown'));
    }
    const text = result.text.length > maxChars ? result.text.slice(0, maxChars).trim() : result.text;
    return { ok: true, text, mock: result.mock };
  });

  f.post('/social-marketing/generate-narration', { schema: { body: StatelessGenerateBody } }, async (req, reply) => {
    const { listingId, tone, maxChars: requestedMax, agentVoiceNotes, photoCount } = req.body;
    const listing = await loadListing(listingId, reply);
    if (!listing) return;
    // Slot durations match SLOT_MS_BY_TONE in render/src/timing.ts.
    // Schema tone keys (energetic/cinematic/luxury) stay; UI labels
    // these Slow/Medium/Fast.
    const slotMs = tone === 'energetic' ? 6000 : tone === 'luxury' ? 9000 : 7500;
    const count = photoCount ?? 8;
    // Video duration with crossfade overlap (matches render +
    // frontend preview after the parity fix). Used to be (count+1)
    // for an end-card slot that the render never produced — fixed
    // so narration budget reflects the actual MP4 length.
    const overlapMs = slotMs * 0.20;
    const loopSec = Math.round((count * slotMs - Math.max(0, count - 1) * overlapMs) / 1000);
    const defaultMax = Math.max(80, Math.round(loopSec * 12.5));
    const maxChars = requestedMax ?? defaultMax;
    let result;
    try {
      result = await generateCopy({
        kind: 'narration',
        listing: {
          addr: listing.addr, city: listing.city, state: listing.state,
          price: Number(listing.price), beds: listing.beds, baths: listing.baths,
          sqft: listing.sqft, type: listing.type, status: listing.status,
          description: listing.description ?? null,
        },
        tone, maxChars, agentVoiceNotes,
      });
    } catch (err: any) {
      req.log.error({ err }, 'stateless narration generation failed');
      return reply.serviceUnavailable('Narration generation failed: ' + (err?.message ?? 'unknown'));
    }
    const text = result.text.length > maxChars ? result.text.slice(0, maxChars).trim() : result.text;
    return { ok: true, text, mock: result.mock, maxChars };
  });

  // ─── Stateless voice synthesis (Stage 3 — composer-driven) ──────────────
  // Mirrors the stateless caption/narration generation endpoints: no
  // post row is touched. The composer holds the narration script in
  // local state, sends it here on "Generate Voice", and gets back an
  // audio URL it can play in the preview and persist on Save.
  //
  // Why stateless (vs the existing post-scoped /social-posts/:id/
  // synthesize-voice): the agent typically wants to hear the voice
  // BEFORE saving a draft, so they can audition combinations
  // (script + voice + tone) without committing a post row. Same
  // rationale as the caption/narration generation split.
  const StatelessSynthesizeBody = z.object({
    text: z.string().min(1).max(2000),
    voice: z.string().min(1).max(50),
    rate: z.enum(['slow', 'medium', 'fast']).optional(),
  });
  f.post('/social-marketing/synthesize-voice', { schema: { body: StatelessSynthesizeBody } }, async (req, reply) => {
    const { text, voice, rate } = req.body;
    if (voice === 'none') {
      return reply.badRequest('voice must not be "none" — pick a voice first');
    }
    try {
      const result = await synthesizeVoice({ text, voice, rate });
      return {
        ok: true,
        audioUrl: result.audioUrl,
        durationMs: result.durationMs,
        mock: result.mock,
      };
    } catch (err: any) {
      req.log.error({ err }, 'stateless voice synthesis failed');
      return reply.serviceUnavailable('Voice synthesis failed: ' + (err?.message ?? 'unknown'));
    }
  });

  // ─── Compliance lint (Stage 8) ──────────────────────────────────────────
  // Fair Housing Act gatekeeper. The frontend Calls this with the current
  // caption / narration; the response is a list of issues with snippet,
  // severity, reason, and a suggested rewrite. The agent decides whether
  // to act — we never block Publish on lint output. It's an advisor, not
  // a guard. (Blocking would create perverse incentive: agents start
  // working around the linter instead of writing better copy.)
  //
  // Stateless: doesn't read or write any post row. The current draft
  // lives in the composer's local state until Save.
  const LintBody = z.object({
    text: z.string().min(1).max(5000),
    kind: z.enum(['caption', 'narration']),
  });
  f.post('/social-marketing/lint-copy', { schema: { body: LintBody } }, async (req, reply) => {
    const { text, kind } = req.body;
    try {
      const result = await lintCopy({ text, kind });
      return { ok: true, issues: result.issues, mock: result.mock };
    } catch (err: any) {
      req.log.error({ err }, 'compliance lint failed');
      return reply.serviceUnavailable('Compliance check failed: ' + (err?.message ?? 'unknown'));
    }
  });

  // ─── Music library (Stage 4) ─────────────────────────────────────────────
  // Three concerns live together:
  //  1. Serving the actual MP3 files (static file route, GET /music/*).
  //  2. Listing the curated catalog so the frontend can populate the
  //     composer's music override + play tracks in preview.
  //  3. fileExists helper used by the render selector — quietly skips
  //     manifest entries whose file isn't on disk so the system stays
  //     functional while the curator is still building the catalog.
  //
  // The directory is crm/api/static/music/ (inside the container after
  // the Dockerfile copies it). Mounted read-only — agent uploads happen
  // through a different path (none today; future user-music feature).
  // Resolved off __dirname so it works both in dev (src/) and prod
  // (dist/) — dist/routes/social-posts.js → ../../static/music.
  const MUSIC_DIR = (() => {
    // import.meta.url style would work for ESM, but the project compiles
    // to module=es20xx with node module resolution and the dist layout
    // is dist/routes/social-posts.js. Walk up from cwd to the api root
    // and append static/music.
    return joinPath(process.cwd(), 'static', 'music');
  })();
  async function musicFileExists(file: string): Promise<boolean> {
    try {
      const safe = normalizePath(file);
      // Reject anything that escapes the music dir. file names are
      // expected to be flat (no slashes) since the manifest enforces
      // <style>-<n>.mp3.
      if (safe.includes('..') || safe.includes('/') || safe.includes('\\')) return false;
      await fs.access(joinPath(MUSIC_DIR, safe));
      return true;
    } catch { return false; }
  }

  // GET /music/<file>.mp3 — public, no auth. Serves the static MP3.
  // We want this PUBLIC so Shotstack's render workers can fetch it
  // without needing our auth headers. The file name is constrained
  // via the same path-traversal guard as musicFileExists so an
  // attacker can't read arbitrary files via this route.
  // Auth bypass is in middleware/auth.ts (URL allowlist). Don't refactor
  // this without updating that file in lockstep — Shotstack workers must
  // be able to GET this without auth headers.
  f.get<{ Params: { file: string } }>('/music/:file', {
    schema: { params: z.object({ file: z.string().min(1).max(100) }) },
  }, async (req, reply) => {
    const { file } = req.params;
    const safe = normalizePath(file);
    if (safe.includes('..') || safe.includes('/') || safe.includes('\\') || !safe.toLowerCase().endsWith('.mp3')) {
      return reply.notFound();
    }
    const full = joinPath(MUSIC_DIR, safe);
    if (!await musicFileExists(safe)) return reply.notFound();
    const stat = statSync(full);
    reply.header('content-type', 'audio/mpeg');
    reply.header('content-length', stat.size);
    // Allow caching — tracks are immutable for the life of the file.
    reply.header('cache-control', 'public, max-age=86400');
    // CRITICAL: override Helmet's default Cross-Origin-Resource-Policy:
    // same-origin so the browser allows the CRM frontend (different
    // origin than the API in dev — page on file:// or localhost:8000,
    // API on localhost:3000) to actually load the MP3. Without this,
    // the <audio> element's fetch returns
    // ERR_BLOCKED_BY_RESPONSE.NotSameOrigin and playback fails silently.
    // Static audio is intentionally public, no sensitive headers
    // returned — cross-origin is safe.
    reply.header('cross-origin-resource-policy', 'cross-origin');
    return reply.send(createReadStream(full));
  });

  // ─── Voice samples (Stage 3 preview, free playback) ─────────────────────
  // Pre-rendered short narration clips, one per neural voice. Lets the
  // composer play a representative sample when the agent changes the
  // voice dropdown — same UX as speech.microsoft.com/portal/voicegallery
  // but hosted from our own CDN so no quota is consumed per preview.
  //
  // Files live in crm/api/static/voice-samples/<voice>.mp3 and are
  // regenerated rarely (whenever we change the sample script or add a
  // voice). See ../static/voice-samples/README.md for the regeneration
  // recipe.
  const VOICE_SAMPLES_DIR = joinPath(process.cwd(), 'static', 'voice-samples');
  async function voiceSampleExists(file: string): Promise<boolean> {
    try {
      const safe = normalizePath(file);
      if (safe.includes('..') || safe.includes('/') || safe.includes('\\')) return false;
      await fs.access(joinPath(VOICE_SAMPLES_DIR, safe));
      return true;
    } catch { return false; }
  }
  f.get<{ Params: { file: string } }>('/voice-samples/:file', {
    schema: { params: z.object({ file: z.string().min(1).max(50) }) },
  }, async (req, reply) => {
    const { file } = req.params;
    const safe = normalizePath(file);
    if (safe.includes('..') || safe.includes('/') || safe.includes('\\') || !safe.toLowerCase().endsWith('.mp3')) {
      return reply.notFound();
    }
    if (!await voiceSampleExists(safe)) return reply.notFound();
    const full = joinPath(VOICE_SAMPLES_DIR, safe);
    const stat = statSync(full);
    reply.header('content-type', 'audio/mpeg');
    reply.header('content-length', stat.size);
    // Samples are immutable for the life of the file — long cache.
    reply.header('cache-control', 'public, max-age=86400');
    // Same Cross-Origin-Resource-Policy override as /music — without
    // this Helmet's default same-origin policy blocks the browser
    // from loading the MP3 across the dev API/frontend origin split.
    reply.header('cross-origin-resource-policy', 'cross-origin');
    return reply.send(createReadStream(full));
  });

  // ─── Rendered video files (public) ──────────────────────────────────────
  // GET /renders/<id>.mp4 — serves the rendered social-post MP4 the render
  // worker wrote to the shared LOCAL storage volume (mounted read-only into
  // this container at RENDERS_DIR).
  //
  // WHY THE API SERVES THIS (and not just nginx):
  // The platforms' servers fetch the video by its PUBLIC url — Meta PULL,
  // and our own TikTok FILE_UPLOAD path (the publish worker downloads the
  // bytes before PUT-ing them to TikTok). In dev that public url is a
  // single ngrok tunnel, and that tunnel MUST point at the API because the
  // OAuth callbacks (`/oauth/<platform>/callback`) live here. nginx (the
  // frontend) also serves /renders for the in-browser preview, but it's
  // NOT reachable through the tunnel. So a video fetch through the public
  // url hit the API, which had no /renders route and 401'd at the auth
  // preHandler — every Meta/TikTok publish failed with "HTTP 401 fetching
  // rendered video". Mirroring the /music + /voice-samples public static
  // routes here makes the API the single public ingress. In prod
  // PUBLIC_VIDEO_BASE_URL points at R2 and this route is unused.
  const RENDERS_DIR = process.env.RENDERS_DIR || '/storage/renders';
  f.get<{ Params: { file: string } }>('/renders/:file', {
    schema: { params: z.object({ file: z.string().min(1).max(200) }) },
  }, async (req, reply) => {
    const { file } = req.params;
    const safe = normalizePath(file);
    // Path-traversal + extension guard — only flat .mp4 names, no
    // directory separators, no parent refs.
    if (safe.includes('..') || safe.includes('/') || safe.includes('\\') || !safe.toLowerCase().endsWith('.mp4')) {
      return reply.notFound();
    }
    const full = joinPath(RENDERS_DIR, safe);
    let stat;
    try { stat = statSync(full); }
    catch { return reply.notFound(); }
    reply.header('content-type', 'video/mp4');
    reply.header('content-length', stat.size);
    // Rendered files are immutable (timestamped filename) — long cache.
    reply.header('cache-control', 'public, max-age=86400');
    // Same Helmet CORP override as /music: the browser preview loads this
    // cross-origin (page on :8000, API on :3000) and platform fetches are
    // cross-origin too. Static media, no sensitive headers.
    reply.header('cross-origin-resource-policy', 'cross-origin');
    return reply.send(createReadStream(full));
  });

  // GET /social-marketing/music-tracks — list the catalog. Optional
  // ?style filters to one style. We also annotate each track with
  // `available` (true when the underlying file is on disk) so the
  // frontend can grey out missing entries instead of letting the
  // agent pick a track that will silently fail to play.
  type MusicListItem = MusicTrackPublic & { url: string; available: boolean };
  const MusicListQuery = z.object({
    // Categories match MusicStyle in lib/music-library.ts (May 2026
    // agent-facing rename): jazz / upbeat / classical / happy / pop /
    // lounge. Older composers that still send the legacy style names
    // ('cinematic' / 'luxury' / 'inspirational' / 'ambient') will get
    // a 400 — that's fine, the cache-busted frontend (v=221+) never
    // sends the legacy names. selectTrackForRender still maps legacy
    // values stored in posts via its cross-library fallback so
    // rendering of OLD posts keeps working.
    style: z.enum(['jazz', 'upbeat', 'classical', 'happy', 'pop', 'lounge']).optional(),
  });
  f.get('/social-marketing/music-tracks', { schema: { querystring: MusicListQuery } }, async (req) => {
    const base = req.query.style
      ? tracksByStyle(req.query.style)
      : MUSIC_TRACKS;
    const out: MusicListItem[] = [];
    for (const t of base) {
      const available = await musicFileExists(t.file);
      out.push({
        ...toPublic(t),
        // Frontend builds the absolute URL by combining its API base
        // with this path — same pattern as our other public assets.
        url: `/music/${t.file}`,
        available,
      });
    }
    return { ok: true, tracks: out };
  });

  // ─── Post-scoped generation (writes to a saved post) ─────────────────────
  // Use these when you want the generation persisted on a specific post
  // row (e.g. automation pipelines, or post-save regeneration). The
  // composer's AI Generate buttons use the stateless variants above.
  f.post('/social-posts/:id/generate-narration', {
    schema: { params: IdParams, querystring: GenerateQuery },
  }, async (req, reply) => {
    const ctx = await loadPostAndListing(req.params.id, req.scope, reply);
    if (!ctx) return;
    const { post, listing } = ctx;
    // Narration budget = video duration × ~12.5 chars/sec. Match
    // SLOT_MS_BY_TONE in render/timing.ts. Schema column is tone;
    // UI labels show Slow/Medium/Fast.
    const slotMs = post.tone === 'energetic' ? 6000
                : post.tone === 'luxury'    ? 9000
                :                              7500;
    const includedPhotos = (post.photoOrder as { idx: number; included: boolean }[] | null ?? [])
      .filter(p => p.included).length || 1;
    // Real video duration (with crossfade overlap subtracted) — same
    // formula as totalDurationSec() in render/timing.ts and the
    // frontend's preview math after the parity fix. Old code added
    // a `+1 end-card slot` that the render never produced, so
    // narration ran ~SLOT_MS longer than the video — Claude's
    // output would dangle past the end.
    const overlapMs = slotMs * 0.20;
    const loopSec = Math.round((includedPhotos * slotMs - Math.max(0, includedPhotos - 1) * overlapMs) / 1000);
    const defaultMax = Math.max(80, Math.round(loopSec * 12.5));
    const maxChars = req.query.maxChars ?? defaultMax;

    let result;
    try {
      result = await generateCopy({
        kind: 'narration',
        listing: {
          addr: listing.addr,
          city: listing.city,
          state: listing.state,
          price: Number(listing.price),
          beds: listing.beds,
          baths: listing.baths,
          sqft: listing.sqft,
          type: listing.type,
          status: listing.status,
          description: listing.description ?? null,
        },
        tone: post.tone as 'energetic' | 'cinematic' | 'luxury',
        maxChars,
        agentVoiceNotes: req.query.agentVoiceNotes,
      });
    } catch (err: any) {
      req.log.error({ err }, 'narration generation failed');
      return reply.serviceUnavailable('Narration generation failed: ' + (err?.message ?? 'unknown'));
    }

    const text = result.text.length > maxChars
      ? result.text.slice(0, maxChars).trim()
      : result.text;

    await db.update(schema.socialPosts).set({ narrationScript: text })
      .where(eq(schema.socialPosts.id, post.id));

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'social_post',
      entityId: post.id,
      metadata: {
        event: 'narration_generated',
        mock: result.mock,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        chars: text.length,
        loopSec,
      },
    });

    return { ok: true, text, mock: result.mock, maxChars };
  });

  // ─── Publish ─────────────────────────────────────────────────────────────
  // POST /social-posts/:id/publish — body: { platforms: ['instagram', 'facebook'] }
  //
  // Flow:
  //   1. Validate post is rendered (has rendered_video_url) and the agent
  //      has connected accounts for every requested platform
  //   2. Resolve the public video URL (host-rewrite localhost → public)
  //   3. INSERT one social_post_publishes row per (platform, account)
  //   4. Enqueue one BullMQ job per row
  //   5. Update post status → 'publishing'
  //   6. Return the publish row ids so the composer can start polling
  //
  // Errors before any state change:
  //   422 — post not rendered yet
  //   422 — requested platform not connected
  //   400 — empty platforms array
  //   500 — Redis unreachable (queue rejects)
  const PublishBody = z.object({
    platforms: z.array(z.enum(['instagram', 'facebook', 'tiktok', 'youtube'])).min(1).max(4),
  });

  f.post('/social-posts/:id/publish', {
    schema: { params: IdParams, body: PublishBody },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id: postId } = req.params;
    const { platforms } = req.body;

    // 1. Load the post + verify ownership + verify render is done.
    const postRows = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, postId),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (postRows.length === 0) return reply.notFound('Post not found');
    const post = postRows[0]!;

    if (!post.renderedVideoUrl) {
      return reply.unprocessableEntity(
        'Post is not rendered yet. Wait for the render to finish, then publish.',
      );
    }

    // 2. Resolve the public video URL.
    //
    // The render-worker writes MP4s to either:
    //   • local nginx (dev) at http://localhost:8000/renders/...
    //   • Cloudflare R2 (prod) at https://r2.../renders/...
    //
    // Meta + other platforms need a publicly-reachable URL. In dev,
    // PUBLIC_VIDEO_BASE_URL is expected to point at an ngrok or
    // cloudflared tunnel that maps to localhost:8000. In prod, R2's
    // public URL is used directly (already public) and the rewrite
    // is a no-op.
    const publicVideoUrl = resolvePublicVideoUrl(post.renderedVideoUrl);

    // 3. For each requested platform: find a connected account, check
    //    the publisher is wired up, build the publish-row insert payload.
    const accountByPlatform = new Map<string, typeof schema.socialAccounts.$inferSelect>();
    for (const platform of platforms) {
      if (!isPlatformLive(platform)) {
        return reply.unprocessableEntity(
          `Platform '${platform}' is not connectable in this environment ` +
          `(credentials missing). Set the required env vars and restart the API.`,
        );
      }
      const accountRows = await db.select().from(schema.socialAccounts).where(and(
        eq(schema.socialAccounts.orgId, orgId),
        eq(schema.socialAccounts.agentId, agentId),
        eq(schema.socialAccounts.platform, platform),
        isNull(schema.socialAccounts.deletedAt),
        isNull(schema.socialAccounts.disconnectedAt),
      )).orderBy(desc(schema.socialAccounts.lastUsedAt)).limit(1);
      if (accountRows.length === 0) {
        return reply.unprocessableEntity(
          `No connected ${platform} account found. Connect one at /connected-accounts.html first.`,
        );
      }
      accountByPlatform.set(platform, accountRows[0]!);
    }

    // 4. Insert publish rows (one per platform). Single transactional
    //    insert so we don't leave half-created rows if one fails.
    const inserts = platforms.map(platform => {
      const account = accountByPlatform.get(platform)!;
      return {
        orgId,
        agentId,
        postId,
        platform,
        socialAccountId: account.id,
        status: 'pending' as const,
      };
    });
    const insertedRows = await db.insert(schema.socialPostPublishes)
      .values(inserts)
      .returning();

    // 5. Enqueue jobs. If Redis is down the enqueue throws; we've
    //    already inserted the rows so the agent will see them in
    //    'pending' forever until they manually retry. Trade-off:
    //    better UX than rolling back the inserts (which would lose
    //    the audit trail of the attempt).
    const jobIds: string[] = [];
    for (const row of insertedRows) {
      const account = accountByPlatform.get(row.platform)!;
      try {
        const jobId = await enqueuePublish({
          publishRowId:   row.id,
          postId,
          accountId:      account.id,
          platform:       row.platform,
          orgId,
          agentId,
          videoUrl:       publicVideoUrl,
          idempotencyKey: `${postId}:${row.platform}:${account.id}`,
        }, {
          priority:    PUBLISH_PRIORITY.INTERACTIVE,
          scheduledAt: post.scheduledAt ?? undefined,
        });
        jobIds.push(jobId);
      } catch (err: any) {
        req.log.error({ err, publishRowId: row.id }, 'failed to enqueue publish job');
        // Mark the row failed so the UI shows the issue immediately
        // rather than waiting for the agent to wonder why nothing's
        // happening.
        await db.update(schema.socialPostPublishes).set({
          status:       'failed',
          errorCode:    'enqueue_failed',
          errorMessage: err?.message ?? 'Redis unavailable',
        }).where(eq(schema.socialPostPublishes.id, row.id));
      }
    }

    // 6. Flip post status to publishing (or stay scheduled if future-dated).
    const newStatus = post.scheduledAt && post.scheduledAt.getTime() > Date.now()
      ? 'scheduled'
      : 'publishing';
    await db.update(schema.socialPosts)
      .set({ status: newStatus })
      .where(eq(schema.socialPosts.id, postId));

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'social_post',
      entityId: postId,
      metadata: {
        event: 'publish_requested',
        platforms,
        publishRowIds: insertedRows.map(r => r.id),
        scheduledAt:   post.scheduledAt?.toISOString() ?? null,
      },
    });

    reply.code(202);
    return {
      ok: true,
      status: newStatus,
      publishes: insertedRows.map(r => ({
        id:       r.id,
        platform: r.platform,
        status:   r.status,
      })),
    };
  });

  // ─── Publish status (polling) ────────────────────────────────────────────
  // GET /social-posts/:id/publish-status
  //
  // Returns the array of per-platform publish rows so the composer can
  // show "Posted to ▣ IG ▣ FB ✗ TikTok" without a separate query per
  // platform. Polled by the composer every ~3s after a publish kick-off
  // until every row is terminal (posted or failed).
  f.get('/social-posts/:id/publish-status', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id: postId } = req.params;

    // Scope check via a single join — confirms the post belongs to the
    // agent before we expose its publish rows.
    const postRows = await db.select({ id: schema.socialPosts.id })
      .from(schema.socialPosts)
      .where(and(
        eq(schema.socialPosts.id, postId),
        eq(schema.socialPosts.orgId, orgId),
        eq(schema.socialPosts.agentId, agentId),
        isNull(schema.socialPosts.deletedAt),
      ))
      .limit(1);
    if (postRows.length === 0) return reply.notFound('Post not found');

    const rows = await db.select({
      id:                schema.socialPostPublishes.id,
      platform:          schema.socialPostPublishes.platform,
      status:            schema.socialPostPublishes.status,
      externalPostId:    schema.socialPostPublishes.externalPostId,
      externalPermalink: schema.socialPostPublishes.externalPermalink,
      errorCode:         schema.socialPostPublishes.errorCode,
      errorMessage:      schema.socialPostPublishes.errorMessage,
      retryCount:        schema.socialPostPublishes.retryCount,
      manualRetryCount:  schema.socialPostPublishes.manualRetryCount,
      nextRetryAt:       schema.socialPostPublishes.nextRetryAt,
      queuedAt:          schema.socialPostPublishes.queuedAt,
      attemptedAt:       schema.socialPostPublishes.attemptedAt,
      postedAt:          schema.socialPostPublishes.postedAt,
    })
      .from(schema.socialPostPublishes)
      .where(eq(schema.socialPostPublishes.postId, postId))
      .orderBy(desc(schema.socialPostPublishes.queuedAt));

    // Terminal rows = posted or failed. If ALL rows are terminal the
    // frontend can stop polling.
    const allTerminal = rows.every(r => r.status === 'posted' || r.status === 'failed');

    return {
      ok: true,
      allTerminal,
      publishes: rows,
    };
  });

  // ─── Insights / Analytics ──────────────────────────────────────────────
  // GET /social-posts/:id/insights
  //
  // Returns the analytics dataset for a single post, ready for the
  // Analytics view to render. Aggregates social_post_insights rows into
  // three buckets:
  //
  //   • headline — latest value per metric per platform (the big KPI tiles)
  //   • series   — engagement time-series for charting (1-hour buckets
  //                for posts < 24h old, then daily buckets up to 30 days)
  //   • dims     — demographic breakdowns (reach by age / gender / country)
  //
  // Platforms pull cumulative counters; the API computes deltas between
  // adjacent rows for the chart. The frontend whitelists which metrics
  // to show per platform so adding new pulls in the worker doesn't
  // surface noise.
  //
  // Authorization: scoped to the agent's org. If the post belongs to a
  // different agent in the same org, we return 403 — analytics are
  // private to the post owner.
  const InsightsQuery = z.object({
    platform: z.enum(['instagram', 'facebook', 'tiktok']).optional(),
    // 'all' returns everything; the other windows trim the series to
    // recent data. Defaults to '30d' which is the longest window most
    // platforms guarantee data for.
    window:   z.enum(['24h', '7d', '30d', 'all']).optional().default('30d'),
  });
  f.get('/social-posts/:id/insights', {
    schema: { params: IdParams, querystring: InsightsQuery },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id: postId } = req.params;
    const { platform: filterPlatform, window } = req.query;

    // Ownership check — same pattern as publish-status.
    const postRows = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, postId),
      eq(schema.socialPosts.orgId, orgId),
      eq(schema.socialPosts.agentId, agentId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (postRows.length === 0) return reply.notFound('Post not found');

    // Window cutoff for trimming the time-series. 'all' has no cutoff.
    const cutoff = window === '24h' ? new Date(Date.now() - 24 * 3600 * 1000)
                : window === '7d'  ? new Date(Date.now() - 7 * 24 * 3600 * 1000)
                : window === '30d' ? new Date(Date.now() - 30 * 24 * 3600 * 1000)
                : null;

    const conditions = [eq(schema.socialPostInsights.postId, postId)];
    if (filterPlatform) conditions.push(eq(schema.socialPostInsights.platform, filterPlatform));
    if (cutoff)         conditions.push(gte(schema.socialPostInsights.capturedAt, cutoff));

    const rows = await db.select().from(schema.socialPostInsights)
      .where(and(...conditions))
      .orderBy(schema.socialPostInsights.capturedAt);

    // Bucket rows into the three response sections.
    // Latest-per-metric: walk rows in capturedAt order, last write wins.
    const headlineMap = new Map<string, { platform: string; metric: string; value: number; capturedAt: string }>();
    const seriesByMetric = new Map<string, { platform: string; metric: string; points: { t: string; v: number }[] }>();
    const dimsByMetric = new Map<string, { platform: string; metric: string; breakdown: { name: string; value: string; n: number }[] }>();

    for (const r of rows) {
      const numeric = Number(r.metricValue);
      if (r.dimensionName) {
        // Demographic row — bucket into dims by (platform, metric, dim).
        const key = `${r.platform}::${r.metricName}`;
        let entry = dimsByMetric.get(key);
        if (!entry) { entry = { platform: r.platform, metric: r.metricName, breakdown: [] }; dimsByMetric.set(key, entry); }
        // Take the LATEST capture per (dim, dim-value); overwrite earlier values.
        const existing = entry.breakdown.find(b => b.name === r.dimensionName && b.value === r.dimensionValue);
        if (existing) existing.n = numeric;
        else entry.breakdown.push({ name: r.dimensionName, value: r.dimensionValue ?? '', n: numeric });
      } else {
        // Top-line counter — append to series and update headline.
        const key = `${r.platform}::${r.metricName}`;
        let series = seriesByMetric.get(key);
        if (!series) { series = { platform: r.platform, metric: r.metricName, points: [] }; seriesByMetric.set(key, series); }
        series.points.push({ t: r.capturedAt.toISOString(), v: numeric });
        headlineMap.set(key, { platform: r.platform, metric: r.metricName, value: numeric, capturedAt: r.capturedAt.toISOString() });
      }
    }

    return {
      ok:       true,
      postId,
      window,
      headline: Array.from(headlineMap.values()),
      series:   Array.from(seriesByMetric.values()),
      dims:     Array.from(dimsByMetric.values()),
    };
  });

  // ─── Cross-post insights leaderboard ────────────────────────────────────
  // GET /social-posts/insights/leaderboard
  //
  // Returns top-performing posts by engagement rate over the selected
  // window. Cross-post aggregation — answers "which of my posts is
  // working best?" in one query. Powers the Top Performers section
  // inside the Analytics modal and (Tier 2 follow-on) a future Reports
  // dashboard.
  //
  // Engagement rate = (likes + comments + shares + saves) ÷ reach.
  // We compute this in the API rather than the frontend so a single
  // ranked list comes back ordered, ready to render.
  //
  // For each post we use the LATEST captured value per metric (per
  // platform). When a post is published to multiple platforms, we
  // pick the platform that matches the `platform` filter or, if no
  // filter is set, the highest-engagement-rate platform per post.
  const LeaderboardQuery = z.object({
    window:   z.enum(['7d', '30d', '90d', 'all']).optional().default('30d'),
    platform: z.enum(['instagram', 'facebook', 'tiktok']).optional(),
    limit:    z.coerce.number().int().positive().max(50).default(10),
  });
  f.get('/social-posts/insights/leaderboard', {
    schema: { querystring: LeaderboardQuery },
  }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { window, platform, limit } = req.query;

    // Window cutoff for the insights table. 'all' returns everything;
    // others trim to the trailing N days. We use this on capturedAt so
    // posts published earlier still appear if their metrics were
    // captured recently (i.e., still being polled).
    const cutoff = window === '7d'  ? new Date(Date.now() - 7 * 24 * 3600 * 1000)
                : window === '30d' ? new Date(Date.now() - 30 * 24 * 3600 * 1000)
                : window === '90d' ? new Date(Date.now() - 90 * 24 * 3600 * 1000)
                : null;

    // Pull the latest value per (post, platform, metric) within the
    // window. Postgres DISTINCT ON is the cleanest way to do this — for
    // each (post, platform, metric) group, take the row with the most
    // recent capturedAt. We can then bucket in JS without a second pass.
    const rows = await db.execute<{
      post_id: string;
      platform: string;
      metric_name: string;
      metric_value: string;   // numeric arrives as string from pg
    }>(sql`
      SELECT DISTINCT ON (i.post_id, i.platform, i.metric_name)
        i.post_id, i.platform, i.metric_name, i.metric_value
      FROM social_post_insights i
      INNER JOIN social_posts p ON p.id = i.post_id
      WHERE p.org_id = ${orgId}
        AND p.agent_id = ${agentId}
        AND p.deleted_at IS NULL
        AND i.dimension_name IS NULL
        ${cutoff ? sql`AND i.captured_at >= ${cutoff}` : sql``}
        ${platform ? sql`AND i.platform = ${platform}` : sql``}
      ORDER BY i.post_id, i.platform, i.metric_name, i.captured_at DESC
    `);

    // Bucket into per-post-per-platform metric maps.
    const byPostPlatform = new Map<string, Map<string, Map<string, number>>>();
    for (const r of rows.rows ?? []) {
      let perPost = byPostPlatform.get(r.post_id);
      if (!perPost) { perPost = new Map(); byPostPlatform.set(r.post_id, perPost); }
      let perPlatform = perPost.get(r.platform);
      if (!perPlatform) { perPlatform = new Map(); perPost.set(r.platform, perPlatform); }
      perPlatform.set(r.metric_name, Number(r.metric_value));
    }

    // Compute engagement rate per (post, platform). If multi-platform
    // and no platform filter, pick the platform with the highest rate.
    // engagement_rate = (likes + comments + shares + saves) / reach,
    // with platform-specific fallbacks (reactions for FB, plays for IG
    // when reach unavailable).
    interface Ranked {
      postId:        string;
      platform:      string;
      engagementRate:number;
      reach:         number;
      likes:         number;
      comments:      number;
      shares:        number;
      saves:         number;
    }
    const ranked: Ranked[] = [];
    for (const [postId, perPost] of byPostPlatform) {
      let best: Ranked | null = null;
      for (const [pl, metrics] of perPost) {
        const reach = metrics.get('reach') || metrics.get('total_video_views') || metrics.get('total_video_impressions') || 0;
        if (reach <= 0) continue;
        const likes = metrics.get('likes') || 0;
        const comments = metrics.get('comments') || 0;
        const shares = metrics.get('shares') || 0;
        const saves = metrics.get('saved') || metrics.get('reactions') || 0;
        const rate = (likes + comments + shares + saves) / reach * 100;
        const entry: Ranked = { postId, platform: pl, engagementRate: rate, reach, likes, comments, shares, saves };
        if (!best || rate > best.engagementRate) best = entry;
      }
      if (best) ranked.push(best);
    }

    // Sort descending by engagement rate, take top N.
    ranked.sort((a, b) => b.engagementRate - a.engagementRate);
    const top = ranked.slice(0, limit);

    // Hydrate with post metadata (listing addr, first published date)
    // in one batch query so the frontend doesn't N+1.
    if (top.length === 0) return { ok: true, window, leaderboard: [] };
    const postIds = top.map(r => r.postId);
    const posts = await db.select({
      id:                 schema.socialPosts.id,
      listingAddr:        schema.socialPosts.listingAddr,
      listingCity:        schema.socialPosts.listingCity,
      primaryPhoto:       schema.socialPosts.primaryPhoto,
      firstPublishedAt:   schema.socialPosts.firstPublishedAt,
      createdAt:          schema.socialPosts.createdAt,
    }).from(schema.socialPosts).where(inArray(schema.socialPosts.id, postIds));
    const postsById = new Map(posts.map(p => [p.id, p]));

    return {
      ok:          true,
      window,
      leaderboard: top.map((r, i) => {
        const post = postsById.get(r.postId);
        return {
          rank:           i + 1,
          postId:         r.postId,
          platform:       r.platform,
          engagementRate: r.engagementRate,
          reach:          r.reach,
          likes:          r.likes,
          comments:       r.comments,
          shares:         r.shares,
          saves:          r.saves,
          listingAddr:    post?.listingAddr ?? null,
          listingCity:    post?.listingCity ?? null,
          primaryPhoto:   post?.primaryPhoto ?? null,
          publishedAt:    post?.firstPublishedAt?.toISOString() ?? post?.createdAt?.toISOString() ?? null,
        };
      }),
    };
  });

  // ─── Listing performance (cross-post aggregation by listing) ───────────
  // GET /social-posts/insights/listings
  //
  // Answers "which listings am I getting the most engagement from?"
  // Aggregates ALL of an agent's posts grouped by listing_id, then ranks
  // by total engagement (likes + comments + shares + saves across every
  // post for that listing).
  //
  // A single listing can have multiple posts (e.g., recurring "still
  // available" posts, different cuts of the same property). This view
  // tells the agent which properties resonate most with their audience.
  const ListingsLeaderboardQuery = z.object({
    window:   z.enum(['7d', '30d', '90d', 'all']).optional().default('30d'),
    platform: z.enum(['instagram', 'facebook', 'tiktok']).optional(),
    limit:    z.coerce.number().int().positive().max(50).default(10),
  });
  f.get('/social-posts/insights/listings', {
    schema: { querystring: ListingsLeaderboardQuery },
  }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { window, platform, limit } = req.query;

    const cutoff = window === '7d'  ? new Date(Date.now() - 7 * 24 * 3600 * 1000)
                : window === '30d' ? new Date(Date.now() - 30 * 24 * 3600 * 1000)
                : window === '90d' ? new Date(Date.now() - 90 * 24 * 3600 * 1000)
                : null;

    // Same DISTINCT ON pattern as the post leaderboard, but joined to
    // social_posts so we can group by listing_id.
    const rows = await db.execute<{
      listing_id: string;
      listing_addr: string | null;
      listing_city: string | null;
      primary_photo: string | null;
      post_id: string;
      platform: string;
      metric_name: string;
      metric_value: string;
    }>(sql`
      SELECT DISTINCT ON (i.post_id, i.platform, i.metric_name)
        p.listing_id, p.listing_addr, p.listing_city, p.primary_photo,
        i.post_id, i.platform, i.metric_name, i.metric_value
      FROM social_post_insights i
      INNER JOIN social_posts p ON p.id = i.post_id
      WHERE p.org_id = ${orgId}
        AND p.agent_id = ${agentId}
        AND p.deleted_at IS NULL
        AND i.dimension_name IS NULL
        ${cutoff ? sql`AND i.captured_at >= ${cutoff}` : sql``}
        ${platform ? sql`AND i.platform = ${platform}` : sql``}
      ORDER BY i.post_id, i.platform, i.metric_name, i.captured_at DESC
    `);

    // Bucket: listing → set of posts → per-platform metric maps.
    interface Agg {
      listingId:     string;
      listingAddr:   string | null;
      listingCity:   string | null;
      primaryPhoto:  string | null;
      postIds:       Set<string>;
      totalReach:    number;
      totalEng:      number;
    }
    const byListing = new Map<string, Agg>();
    // Per-post-platform metric maps so we can compute reach+eng correctly
    // (latest value per metric per platform, then take the best platform).
    const byPostPlatform = new Map<string, Map<string, Map<string, number>>>();
    const postToListing = new Map<string, { listingId: string; addr: string | null; city: string | null; photo: string | null }>();
    for (const r of rows.rows ?? []) {
      let perPost = byPostPlatform.get(r.post_id);
      if (!perPost) { perPost = new Map(); byPostPlatform.set(r.post_id, perPost); }
      let perPlatform = perPost.get(r.platform);
      if (!perPlatform) { perPlatform = new Map(); perPost.set(r.platform, perPlatform); }
      perPlatform.set(r.metric_name, Number(r.metric_value));
      postToListing.set(r.post_id, {
        listingId: r.listing_id,
        addr:      r.listing_addr,
        city:      r.listing_city,
        photo:     r.primary_photo,
      });
    }

    // For each post pick its best-performing platform, then add its
    // reach + engagement to the listing's totals.
    for (const [postId, perPost] of byPostPlatform) {
      let bestReach = 0, bestEng = 0;
      for (const [, metrics] of perPost) {
        const reach = metrics.get('reach') || metrics.get('total_video_views') || metrics.get('total_video_impressions') || 0;
        if (reach <= 0) continue;
        const likes = metrics.get('likes') || 0;
        const comments = metrics.get('comments') || 0;
        const shares = metrics.get('shares') || 0;
        const saves = metrics.get('saved') || metrics.get('reactions') || 0;
        const eng = likes + comments + shares + saves;
        if (eng > bestEng) { bestReach = reach; bestEng = eng; }
      }
      const meta = postToListing.get(postId);
      if (!meta) continue;
      let agg = byListing.get(meta.listingId);
      if (!agg) {
        agg = {
          listingId:    meta.listingId,
          listingAddr:  meta.addr,
          listingCity:  meta.city,
          primaryPhoto: meta.photo,
          postIds:      new Set(),
          totalReach:   0,
          totalEng:     0,
        };
        byListing.set(meta.listingId, agg);
      }
      agg.postIds.add(postId);
      agg.totalReach += bestReach;
      agg.totalEng   += bestEng;
    }

    // Rank by total engagement (the rawest "audience cared" signal).
    // Tie-break by average engagement rate (more efficient listings win).
    const listings = Array.from(byListing.values()).map(a => ({
      listingId:      a.listingId,
      listingAddr:    a.listingAddr,
      listingCity:    a.listingCity,
      primaryPhoto:   a.primaryPhoto,
      postCount:      a.postIds.size,
      totalReach:     a.totalReach,
      totalEng:       a.totalEng,
      avgEngagementRate: a.totalReach > 0 ? (a.totalEng / a.totalReach * 100) : 0,
    })).sort((a, b) => b.totalEng - a.totalEng || b.avgEngagementRate - a.avgEngagementRate);

    return { ok: true, window, listings: listings.slice(0, limit) };
  });

  // ─── Hashtag performance (cross-post aggregation by caption tag) ────────
  // GET /social-posts/insights/hashtags
  //
  // Extracts hashtags from every published post's caption, then for each
  // hashtag aggregates the engagement of all posts that used it. Answers
  // "which hashtags drive the most reach?" — useful for an agent
  // refining their content strategy.
  //
  // Mechanics:
  //   1. Pull all published posts + their captions
  //   2. Regex out hashtags (case-folded to lowercase for grouping)
  //   3. For each post pull its best-platform reach + engagement
  //   4. Aggregate hashtag → totals, average reach, average engagement rate
  //   5. Rank by average reach (the truest "this hashtag broadens audience"
  //      signal — totals would unfairly favor hashtags on multiple posts)
  const HashtagsLeaderboardQuery = z.object({
    window: z.enum(['7d', '30d', '90d', 'all']).optional().default('30d'),
    limit:  z.coerce.number().int().positive().max(50).default(10),
    // Skip rare hashtags — only include those used on at least N posts
    // to avoid one-off noise dominating the ranking.
    minPosts: z.coerce.number().int().positive().max(20).default(1),
  });
  f.get('/social-posts/insights/hashtags', {
    schema: { querystring: HashtagsLeaderboardQuery },
  }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { window, limit, minPosts } = req.query;

    const cutoff = window === '7d'  ? new Date(Date.now() - 7 * 24 * 3600 * 1000)
                : window === '30d' ? new Date(Date.now() - 30 * 24 * 3600 * 1000)
                : window === '90d' ? new Date(Date.now() - 90 * 24 * 3600 * 1000)
                : null;

    // Single combined query: every post + its latest metrics, only the
    // captions we need for hashtag extraction.
    const rows = await db.execute<{
      post_id: string;
      caption: string;
      platform: string;
      metric_name: string;
      metric_value: string;
    }>(sql`
      SELECT DISTINCT ON (i.post_id, i.platform, i.metric_name)
        i.post_id, p.caption, i.platform, i.metric_name, i.metric_value
      FROM social_post_insights i
      INNER JOIN social_posts p ON p.id = i.post_id
      WHERE p.org_id = ${orgId}
        AND p.agent_id = ${agentId}
        AND p.deleted_at IS NULL
        AND i.dimension_name IS NULL
        ${cutoff ? sql`AND i.captured_at >= ${cutoff}` : sql``}
      ORDER BY i.post_id, i.platform, i.metric_name, i.captured_at DESC
    `);

    // Bucket per post.
    interface PostPerf { caption: string; perPlatform: Map<string, Map<string, number>>; }
    const byPost = new Map<string, PostPerf>();
    for (const r of rows.rows ?? []) {
      let p = byPost.get(r.post_id);
      if (!p) { p = { caption: r.caption || '', perPlatform: new Map() }; byPost.set(r.post_id, p); }
      let metrics = p.perPlatform.get(r.platform);
      if (!metrics) { metrics = new Map(); p.perPlatform.set(r.platform, metrics); }
      metrics.set(r.metric_name, Number(r.metric_value));
    }

    // For each post compute best-platform reach + eng, then split by
    // its caption's hashtags.
    interface HAgg { tag: string; postCount: number; totalReach: number; totalEng: number; samples: number; }
    const byTag = new Map<string, HAgg>();
    const TAG_RE = /#([A-Za-z0-9_]+)/g;
    for (const [, p] of byPost) {
      // Best platform per post.
      let bestReach = 0, bestEng = 0;
      for (const [, metrics] of p.perPlatform) {
        const reach = metrics.get('reach') || metrics.get('total_video_views') || metrics.get('total_video_impressions') || 0;
        if (reach <= 0) continue;
        const likes = metrics.get('likes') || 0;
        const comments = metrics.get('comments') || 0;
        const shares = metrics.get('shares') || 0;
        const saves = metrics.get('saved') || metrics.get('reactions') || 0;
        const eng = likes + comments + shares + saves;
        if (eng > bestEng) { bestReach = reach; bestEng = eng; }
      }
      if (bestReach <= 0) continue;
      // Extract unique hashtags (avoid double-counting if the same tag
      // appears twice in one caption).
      const tags = new Set<string>();
      let match: RegExpExecArray | null;
      TAG_RE.lastIndex = 0;
      while ((match = TAG_RE.exec(p.caption)) !== null) {
        tags.add(match[1]!.toLowerCase());
      }
      for (const tag of tags) {
        let agg = byTag.get(tag);
        if (!agg) { agg = { tag, postCount: 0, totalReach: 0, totalEng: 0, samples: 0 }; byTag.set(tag, agg); }
        agg.postCount += 1;
        agg.totalReach += bestReach;
        agg.totalEng += bestEng;
        agg.samples += 1;
      }
    }

    const hashtags = Array.from(byTag.values())
      .filter(h => h.postCount >= minPosts)
      .map(h => ({
        tag:               h.tag,
        postCount:         h.postCount,
        totalReach:        h.totalReach,
        totalEng:          h.totalEng,
        avgReach:          h.totalReach / h.samples,
        avgEngagementRate: h.totalReach > 0 ? (h.totalEng / h.totalReach * 100) : 0,
      }))
      .sort((a, b) => b.avgReach - a.avgReach || b.avgEngagementRate - a.avgEngagementRate);

    return { ok: true, window, hashtags: hashtags.slice(0, limit) };
  });

  // ─── Engagement timing heatmap (day-of-week × hour-of-day) ────────────
  // GET /social-posts/insights/timing
  //
  // Aggregates engagement DELTAS across all an agent's posts and buckets
  // them by (day-of-week, hour-of-day) of the capture timestamp. Answers
  // "when is my audience most active?" — the basis for "best time to
  // post" recommendations.
  //
  // Mechanics:
  //   1. For each post-platform pair, walk insights ordered by captured_at
  //      and compute deltas between adjacent samples
  //   2. Bucket each delta by (dow, hour) of the LATER capture
  //   3. Sum across all posts in the window
  //   4. Return as a 7×24 sparse grid + identify the peak bucket
  //
  // The deltas approach is essential — platforms expose cumulative
  // counters, so raw values don't tell you WHEN engagement happened.
  // The difference between consecutive captures does.
  //
  // We aggregate the four "real engagement" metrics: likes + comments
  // + shares + saves. Plays/views are excluded since those track
  // discovery, not active interaction.
  const TimingQuery = z.object({
    window:   z.enum(['7d', '30d', '90d', 'all']).optional().default('30d'),
    platform: z.enum(['instagram', 'facebook', 'tiktok']).optional(),
  });
  f.get('/social-posts/insights/timing', {
    schema: { querystring: TimingQuery },
  }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { window, platform } = req.query;

    const cutoff = window === '7d'  ? new Date(Date.now() - 7 * 24 * 3600 * 1000)
                : window === '30d' ? new Date(Date.now() - 30 * 24 * 3600 * 1000)
                : window === '90d' ? new Date(Date.now() - 90 * 24 * 3600 * 1000)
                : null;

    // We only need the engagement metrics (likes/comments/shares/saves/
    // reactions). Pull these ordered by post + platform + metric +
    // captured_at so deltas compute in a single pass.
    const ENGAGEMENT_METRICS = ['likes', 'comments', 'shares', 'saved', 'reactions'];
    const rows = await db.execute<{
      post_id: string;
      platform: string;
      metric_name: string;
      metric_value: string;
      captured_at: Date;
    }>(sql`
      SELECT i.post_id, i.platform, i.metric_name, i.metric_value, i.captured_at
      FROM social_post_insights i
      INNER JOIN social_posts p ON p.id = i.post_id
      WHERE p.org_id = ${orgId}
        AND p.agent_id = ${agentId}
        AND p.deleted_at IS NULL
        AND i.dimension_name IS NULL
        AND i.metric_name IN (${sql.join(ENGAGEMENT_METRICS.map(m => sql`${m}`), sql`, `)})
        ${cutoff ? sql`AND i.captured_at >= ${cutoff}` : sql``}
        ${platform ? sql`AND i.platform = ${platform}` : sql``}
      ORDER BY i.post_id, i.platform, i.metric_name, i.captured_at
    `);

    // 7×24 grid initialized to zero. Index: grid[dow][hour].
    // dow: 0 = Sunday ... 6 = Saturday (matches JS Date.getDay()).
    const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    let totalDeltas = 0;

    // Walk the rows. Each (post, platform, metric) group is a sorted
    // time-series; deltas accumulate between adjacent rows of the
    // same group.
    let prevKey = ''; let prevVal: number | null = null;
    for (const r of rows.rows ?? []) {
      const key = `${r.post_id}::${r.platform}::${r.metric_name}`;
      const val = Number(r.metric_value);
      if (key !== prevKey) {
        // Group boundary — reset.
        prevKey = key;
        prevVal = val;
        continue;
      }
      // Same group as previous row — compute delta.
      if (prevVal !== null) {
        const delta = val - prevVal;
        if (delta > 0) {  // clamp: platforms sometimes revise down
          const t = new Date(r.captured_at);
          const row = grid[t.getDay()]!;
          row[t.getHours()] = (row[t.getHours()] ?? 0) + delta;
          totalDeltas += delta;
        }
      }
      prevVal = val;
    }

    // Find peak bucket for the "your audience is most active at X" headline.
    let peakDow = 0, peakHour = 0, peakValue = 0;
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        if (grid[d]![h]! > peakValue) {
          peakValue = grid[d]![h]!;
          peakDow = d;
          peakHour = h;
        }
      }
    }

    // Sparse representation — only return non-zero cells so the frontend
    // can densify into the heatmap grid without 168 mostly-empty cells
    // on the wire.
    const cells: Array<{ dayOfWeek: number; hour: number; engagement: number }> = [];
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        const v = grid[d]![h]!;
        if (v > 0) cells.push({ dayOfWeek: d, hour: h, engagement: v });
      }
    }

    return {
      ok:           true,
      window,
      heatmap:      cells,
      totalEngagementDeltas: totalDeltas,
      peakDayOfWeek: peakDow,
      peakHour,
      peakValue,
    };
  });

  // ─── Retry a failed publish row (per-platform) ─────────────────────────
  // POST /social-posts/:id/publish/:publishRowId/retry
  //
  // The bulk Publish endpoint fans out to every requested platform; if
  // ONE platform fails (rate limit, transient API error, expired token
  // we already refreshed) the agent wants to retry just that one rather
  // than re-publishing everything. This endpoint targets a single
  // social_post_publishes row.
  //
  // Guards:
  //   • Row status must be 'failed'   (no retrying in-flight rows)
  //   • Post must still be rendered   (URL valid for the platform fetch)
  //   • Account must still be connected (no orphaned token retries)
  //
  // Idempotency key includes retryCount + 1 so BullMQ accepts the new
  // job — the original key sits in the completed/failed history and
  // would otherwise be deduped.
  const RetryParams = z.object({
    id:             z.string().uuid(),
    publishRowId:   z.string().uuid(),
  });
  f.post('/social-posts/:id/publish/:publishRowId/retry', {
    schema: { params: RetryParams },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id: postId, publishRowId } = req.params;

    const rows = await db.select().from(schema.socialPostPublishes).where(and(
      eq(schema.socialPostPublishes.id, publishRowId),
      eq(schema.socialPostPublishes.postId, postId),
      eq(schema.socialPostPublishes.orgId, orgId),
      eq(schema.socialPostPublishes.agentId, agentId),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Publish not found');
    const row = rows[0]!;
    if (row.status !== 'failed') {
      return reply.unprocessableEntity(
        `Only failed publishes can be retried (current status: ${row.status})`,
      );
    }

    const postRows = await db.select().from(schema.socialPosts).where(and(
      eq(schema.socialPosts.id, postId),
      isNull(schema.socialPosts.deletedAt),
    )).limit(1);
    if (postRows.length === 0) return reply.notFound('Post not found');
    const post = postRows[0]!;
    if (!post.renderedVideoUrl) {
      return reply.unprocessableEntity('Post has no rendered video to publish');
    }

    // socialAccountId is nullable (FK uses ON DELETE SET NULL so a
    // deleted account doesn't orphan the publish row). A null here
    // means the original account is gone — the agent needs to reconnect
    // before we can retry.
    if (!row.socialAccountId) {
      return reply.unprocessableEntity(
        'The connected account for this platform was removed. Reconnect, then publish again.',
      );
    }
    const accountRows = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.id, row.socialAccountId),
      isNull(schema.socialAccounts.deletedAt),
      isNull(schema.socialAccounts.disconnectedAt),
    )).limit(1);
    if (accountRows.length === 0) {
      return reply.unprocessableEntity(
        'The connected account for this platform is no longer available. Reconnect, then publish again.',
      );
    }
    const account = accountRows[0]!;
    // attempt = total publish attempts (incl. prior BullMQ auto-retries),
    // used only to make the idempotency key unique so BullMQ accepts the
    // new job. The progressive-escalation UI keys off manualRetryCount,
    // which counts USER-initiated retries only.
    const attempt = (row.retryCount ?? 0) + 1;
    const manualAttempt = (row.manualRetryCount ?? 0) + 1;

    // Reset row state BEFORE enqueue so the UI flips to pending the
    // moment the agent clicks — even if Redis is slow.
    await db.update(schema.socialPostPublishes).set({
      status:           'pending',
      errorCode:        null,
      errorMessage:     null,
      retryCount:       attempt,
      manualRetryCount: manualAttempt,
      nextRetryAt:      null,
    }).where(eq(schema.socialPostPublishes.id, publishRowId));

    const publicVideoUrl = resolvePublicVideoUrl(post.renderedVideoUrl);
    try {
      await enqueuePublish({
        publishRowId:   row.id,
        postId,
        accountId:      account.id,
        platform:       row.platform,
        orgId,
        agentId,
        videoUrl:       publicVideoUrl,
        idempotencyKey: `${postId}:${row.platform}:${account.id}:retry${attempt}`,
      }, { priority: PUBLISH_PRIORITY.INTERACTIVE });
    } catch (err: any) {
      req.log.error({ err, publishRowId }, 'retry enqueue failed');
      await db.update(schema.socialPostPublishes).set({
        status:       'failed',
        errorCode:    'enqueue_failed',
        errorMessage: err?.message ?? 'Redis unavailable',
      }).where(eq(schema.socialPostPublishes.id, publishRowId));
      return reply.serviceUnavailable('Publish queue unavailable — try again in a moment.');
    }

    await recordAudit({
      request:    req,
      action:     'other',
      entityType: 'social_post',
      entityId:   postId,
      metadata:   { event: 'publish_retried', publishRowId, platform: row.platform, attempt },
    });

    reply.code(202);
    return { ok: true, status: 'pending', attempt };
  });
}

/**
 * Translate a rendered_video_url (possibly localhost) into a URL that
 * Meta / other platform servers can reach from the public internet.
 *
 * Rules:
 *   1. If the URL is already absolute https://... and doesn't reference
 *      localhost, return it unchanged (R2 / production CDN case).
 *   2. If PUBLIC_VIDEO_BASE_URL is set, replace the URL's
 *      protocol+host:port with that base. This is the ngrok / cloudflared
 *      dev path: the agent's local frontend at http://localhost:8000/...
 *      becomes https://<ngrok-id>.ngrok.io/... .
 *   3. Otherwise return the URL unchanged — the publish worker will
 *      log a warning because Meta won't be able to fetch it.
 *
 * Implementation note: we only rewrite the host. Path, query, hash are
 * preserved so the same MP4 file is fetched, just from a public host.
 */
// resolvePublicVideoUrl moved to lib/public-video-url.ts so the
// scheduled-publish sweeper can reuse it. Re-exported below as a
// no-op shim during the refactor — remove once all in-route callers
// switch to the lib import directly.
