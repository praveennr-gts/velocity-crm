/**
 * Social platform account connections.
 *
 *   GET    /social-accounts                  list this agent's connected accounts
 *   GET    /social-accounts/:id              single account
 *   POST   /social-accounts                  upsert (record/refresh tokens after OAuth callback)
 *   DELETE /social-accounts/:id              soft disconnect (preserves audit trail)
 *
 * Phase 1 (this commit): plain CRUD over the social_accounts table.
 * The actual OAuth flow per platform (redirect → callback → token
 * exchange → save here) ships in Stage 5 of the Phase 2 roadmap. For
 * now this route exists so the composer's per-platform chip can read
 * "which accounts are connected" and so the publish flow has somewhere
 * to look up tokens once it's wired.
 *
 * Token storage: dev keeps access_token and refresh_token in plaintext.
 * Production will swap to an envelope-encrypted column (KMS / pgsodium).
 * The encryption boundary is the app layer — we'll keep the column type
 * as TEXT regardless and decrypt at read time.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull, desc } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';

const PLATFORMS = ['instagram', 'facebook', 'tiktok', 'linkedin', 'youtube'] as const;

// Body shape for upsert. Created by the OAuth callback handler once
// platform-specific OAuth ships — for now it's also callable directly
// (e.g., from an admin / dev tool) so we can seed test connections.
const AccountBody = z.object({
  platform:            z.enum(PLATFORMS),
  externalAccountId:   z.string().min(1).max(255),
  accountLabel:        z.string().min(1).max(255),
  accountAvatarUrl:    z.string().max(2048).nullish(),
  accessToken:         z.string().min(1),
  refreshToken:        z.string().nullish(),
  tokenExpiresAt:      z.string().datetime({ offset: true }).nullish(),
  scopes:              z.array(z.string()).optional(),
  metadata:            z.record(z.unknown()).optional(),
});

const IdParams = z.object({ id: z.string().uuid() });
const ListQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
});

// Public view of the account — strips token fields so a compromised
// frontend client can never accidentally leak credentials. The publish
// pipeline reads tokens server-side directly from the DB.
type PublicAccount = Omit<typeof schema.socialAccounts.$inferSelect, 'accessToken' | 'refreshToken'>;
function toPublic(row: typeof schema.socialAccounts.$inferSelect): PublicAccount {
  const { accessToken, refreshToken, ...rest } = row;
  void accessToken; void refreshToken;
  return rest;
}

export async function socialAccountsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ────────────────────────────────────────────────────────────────
  f.get('/social-accounts', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { platform } = req.query;

    const conditions = [
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      isNull(schema.socialAccounts.deletedAt),
      isNull(schema.socialAccounts.disconnectedAt),
    ];
    if (platform) conditions.push(eq(schema.socialAccounts.platform, platform));

    const rows = await db.select().from(schema.socialAccounts)
      .where(and(...conditions))
      .orderBy(desc(schema.socialAccounts.connectedAt));

    return { data: rows.map(toPublic) };
  });

  // ─── Get one ─────────────────────────────────────────────────────────────
  f.get('/social-accounts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.id, id),
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      isNull(schema.socialAccounts.deletedAt),
    )).limit(1);

    if (rows.length === 0) return reply.notFound('Account not found');
    return toPublic(rows[0]!);
  });

  // ─── Upsert (OAuth callback / token refresh) ─────────────────────────────
  // If a row already exists for (agent, platform, external_account_id),
  // it's updated with the new token + reconnected. Otherwise inserted.
  // The unique partial index in the migration enforces that there's only
  // one active row per (agent, platform, external_account_id).
  f.post('/social-accounts', { schema: { body: AccountBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const existing = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      eq(schema.socialAccounts.platform, body.platform),
      eq(schema.socialAccounts.externalAccountId, body.externalAccountId),
      isNull(schema.socialAccounts.deletedAt),
    )).limit(1);

    const tokenExpiresAt = body.tokenExpiresAt ? new Date(body.tokenExpiresAt) : null;

    // Tokens are AES-256-GCM encrypted at the API boundary (see
    // lib/oauth-tokens.ts). After this point the columns hold
    // ciphertext; only the publish worker decrypts when it needs to
    // make HTTP calls to the platform. The audit log captures
    // ciphertext as well, which is the desired behaviour — auditing
    // plaintext credentials defeats the encryption.
    const encryptedAccessToken  = encryptToken(body.accessToken);
    const encryptedRefreshToken = encryptTokenOrNull(body.refreshToken);

    if (existing.length > 0) {
      // Re-connect / refresh tokens on an existing row.
      const before = existing[0]!;
      const [updated] = await db.update(schema.socialAccounts)
        .set({
          accountLabel:     body.accountLabel,
          accountAvatarUrl: body.accountAvatarUrl ?? null,
          accessToken:      encryptedAccessToken,
          refreshToken:     encryptedRefreshToken,
          tokenExpiresAt,
          scopes:           body.scopes ?? [],
          metadata:         body.metadata ?? {},
          connectedAt:      new Date(),
          disconnectedAt:   null,    // re-activate if previously disconnected
        })
        .where(eq(schema.socialAccounts.id, before.id))
        .returning();
      if (!updated) return reply.internalServerError('Update returned no row');

      await recordAudit({
        request: req,
        action: 'reconnect',
        entityType: 'social_account',
        entityId: updated.id,
        before,
        after: updated,
      });

      return toPublic(updated);
    }

    // Fresh connect — tokens already encrypted above the if-branch.
    const [created] = await db.insert(schema.socialAccounts).values({
      orgId,
      agentId,
      platform:          body.platform,
      externalAccountId: body.externalAccountId,
      accountLabel:      body.accountLabel,
      accountAvatarUrl:  body.accountAvatarUrl ?? null,
      accessToken:       encryptedAccessToken,
      refreshToken:      encryptedRefreshToken,
      tokenExpiresAt,
      scopes:            body.scopes ?? [],
      metadata:          body.metadata ?? {},
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req,
      action: 'connect',
      entityType: 'social_account',
      entityId: created.id,
      after: created,
    });

    reply.code(201);
    return toPublic(created);
  });

  // ─── Disconnect (soft) ───────────────────────────────────────────────────
  // Sets disconnected_at instead of deleted_at so the row survives for
  // audit + so future re-connects can reuse the row (see POST handler).
  // Hard delete is a separate admin-only action (not exposed here).
  f.delete('/social-accounts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const existing = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.id, id),
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      isNull(schema.socialAccounts.deletedAt),
    )).limit(1);
    if (existing.length === 0) return reply.notFound('Account not found');

    const [updated] = await db.update(schema.socialAccounts)
      .set({ disconnectedAt: new Date() })
      .where(eq(schema.socialAccounts.id, id))
      .returning();

    await recordAudit({
      request: req,
      action: 'disconnect',
      entityType: 'social_account',
      entityId: id,
      before: existing[0],
      after: updated,
    });

    return { ok: true };
  });
}
