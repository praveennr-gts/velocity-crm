/**
 * Admin routes — beta-only operations.
 *
 *   POST /admin/reset-demo                       Tester agents → wipe + reclone from seed.
 *                                                Seed agent     → restore soft-deleted rows.
 *   POST /admin/social-accounts/import-page-token  Manual Facebook Page token import for
 *                                                  pre-App-Review testing. See route doc
 *                                                  below — strictly a dev/testing tool.
 *
 * Removed when the host platform's auth integrates.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { cloneSeedDataToAgent, wipeAgentData, SEED_AGENT_ID } from '../lib/demo-clone.js';
import { encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';

export async function adminRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/admin/reset-demo', async (req) => {
    const { orgId, agentId } = req.scope;

    if (agentId === SEED_AGENT_ID) {
      // Seed agent path: this account holds the canonical demo data
      // that other testers clone from, so we can't wipe + reclone
      // (there's nothing else to clone from). Instead, restore every
      // soft-deleted row owned by this agent — the seed agent's
      // contract is "always represents the seeded state," and any
      // soft-delete on it should be reversible. User-created entries
      // (e.g. test leads added while logged in as seed) come back
      // too; that's fine — the seed agent isn't where you should be
      // doing personal work. Use a tester agent for sandboxing.
      const counts = await db.transaction(async (tx) => {
        const r1 = await tx.execute(sql`
          UPDATE leads SET deleted_at = NULL
           WHERE org_id = ${orgId} AND agent_id = ${agentId} AND deleted_at IS NOT NULL
        `);
        const r2 = await tx.execute(sql`
          UPDATE contacts SET deleted_at = NULL
           WHERE org_id = ${orgId} AND agent_id = ${agentId} AND deleted_at IS NOT NULL
        `);
        const r3 = await tx.execute(sql`
          UPDATE activities SET deleted_at = NULL
           WHERE org_id = ${orgId} AND agent_id = ${agentId} AND deleted_at IS NOT NULL
        `);
        // People hang off contacts (no direct agent_id). Restore by
        // join through contacts owned by the seed agent.
        const r4 = await tx.execute(sql`
          UPDATE people p SET deleted_at = NULL
            FROM contacts c
           WHERE p.contact_id = c.id
             AND c.org_id = ${orgId}
             AND c.agent_id = ${agentId}
             AND p.deleted_at IS NOT NULL
        `);
        return {
          leads:      r1.rowCount ?? 0,
          contacts:   r2.rowCount ?? 0,
          activities: r3.rowCount ?? 0,
          people:     r4.rowCount ?? 0,
        };
      });

      await recordAudit({
        request: req,
        action: 'other',
        entityType: 'session',
        entityId: agentId,
        after: { reason: 'restore-seed', counts },
      });

      return { mode: 'restore', counts };
    }

    // Tester agent path: hard wipe and re-clone from the seed agent.
    const counts = await db.transaction(async (tx) => {
      await wipeAgentData(tx, orgId, agentId);
      return cloneSeedDataToAgent(tx, orgId, agentId);
    });

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'session',
      entityId: agentId,
      after: { reason: 'reset-demo', counts },
    });

    return { mode: 'reclone', counts };
  });

  /**
   * POST /admin/social-accounts/import-page-token
   *
   * Manually import a Facebook Page Access Token as a `facebook`
   * social_accounts row, bypassing the OAuth flow. Strictly a
   * development / pre-App-Review testing aid — let an agent who's a
   * Page admin paste a Page Access Token (generated via Meta's Graph
   * API Explorer) so we can exercise the FB Reels publish path
   * before the full App Review process grants `pages_manage_posts`
   * for the OAuth login dialog.
   *
   * Why this works without App Review: Page Access Tokens inherit
   * permissions from the user's role on the Page (Admin/Editor),
   * not from app-level scope grants. An Admin's PAT can publish to
   * that page even if the app's OAuth flow can't yet request
   * `pages_manage_posts` from end users.
   *
   * Body: { pageId, pageAccessToken, accountLabel? }
   * Result: { ok, accountId, action: 'created' | 'updated' }
   *
   * Removed when App Review is complete and the regular OAuth flow
   * delivers FB tokens to all agents (not just the app admin).
   */
  const ImportPageTokenBody = z.object({
    pageId:           z.string().min(1),
    pageAccessToken:  z.string().min(20),       // PATs are long; cheap sanity floor
    accountLabel:     z.string().min(1).max(120).optional(),
  });
  fastify.post('/admin/social-accounts/import-page-token', { schema: { body: ImportPageTokenBody } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { pageId, pageAccessToken, accountLabel } = req.body as z.infer<typeof ImportPageTokenBody>;

    const accessTokenEnc = encryptToken(pageAccessToken);
    const metadata = {
      page_id:           pageId,
      page_name:         accountLabel ?? 'Facebook Page',
      // Marker so we know this row came in via the manual import path
      // and not OAuth — useful for cleanup later when App Review
      // lands and we want to migrate / re-acquire via OAuth.
      imported_manually: true,
      imported_at:       new Date().toISOString(),
    };

    // Upsert by (org, agent, platform, externalAccountId) — same
    // uniqueness key the OAuth callback uses, so re-running the
    // import refreshes the token instead of creating duplicates.
    const existing = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      eq(schema.socialAccounts.platform, 'facebook'),
      eq(schema.socialAccounts.externalAccountId, pageId),
      isNull(schema.socialAccounts.deletedAt),
    )).limit(1);

    if (existing.length > 0) {
      const [updated] = await db.update(schema.socialAccounts).set({
        accountLabel:    accountLabel ?? existing[0]!.accountLabel,
        accessToken:     accessTokenEnc,
        refreshToken:    encryptTokenOrNull(null),
        tokenExpiresAt:  null,
        metadata,
        connectedAt:     new Date(),
        disconnectedAt:  null,
      }).where(eq(schema.socialAccounts.id, existing[0]!.id)).returning();
      await recordAudit({
        request: req, action: 'reconnect', entityType: 'social_account',
        entityId: updated!.id, after: { reason: 'manual-import' },
      });
      return { ok: true, accountId: updated!.id, action: 'updated' as const };
    }

    const [created] = await db.insert(schema.socialAccounts).values({
      orgId, agentId,
      platform:           'facebook',
      externalAccountId:  pageId,
      accountLabel:       accountLabel ?? 'Facebook Page',
      accountAvatarUrl:   null,
      accessToken:        accessTokenEnc,
      refreshToken:       encryptTokenOrNull(null),
      tokenExpiresAt:     null,
      scopes:             ['pages_manage_posts', 'pages_read_engagement', 'read_insights'],  // claimed; PAT actually inherits from page role
      metadata,
    }).returning();
    await recordAudit({
      request: req, action: 'connect', entityType: 'social_account',
      entityId: created!.id, after: { reason: 'manual-import' },
    });
    return { ok: true, accountId: created!.id, action: 'created' as const };
  });
}
