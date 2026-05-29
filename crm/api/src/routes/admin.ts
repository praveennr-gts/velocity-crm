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
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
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
   * POST /admin/factory-reset-seed
   *
   * TRUE factory reset for the seed agent — does what /admin/reset-demo
   * intentionally does NOT do: hard-wipes EVERYTHING on the seed agent
   * (including test data added during development) and re-runs the
   * canonical crm/db/seed/seed.sql to rebuild from scratch.
   *
   * Why this exists alongside /admin/reset-demo:
   *   • /admin/reset-demo for SEED agent = restore-only (un-deletes
   *     soft-deleted rows). Non-destructive. Test additions survive.
   *   • /admin/factory-reset-seed = destructive wipe + re-seed. The
   *     50/26/etc counts that accumulate over weeks of testing get
   *     reset to the canonical 36/11 counts that match what the seed
   *     SQL specifies.
   *
   * GUARDED:
   *   • Only the SEED agent can call this. Any other caller → 403.
   *     A tester agent that wants a clean slate already has the
   *     /admin/reset-demo wipe + reclone path.
   *   • The seed SQL file lives at /app/db/seed/seed.sql inside the
   *     velocity-api container (mounted from crm/db/seed/seed.sql).
   *     Path is resolved relative to this file at runtime.
   */
  fastify.post('/admin/factory-reset-seed', async (req, reply) => {
    const { orgId, agentId } = req.scope;
    if (agentId !== SEED_AGENT_ID) {
      reply.code(403);
      return { error: 'factory-reset-seed is only available to the seed agent' };
    }

    // Resolve the seed.sql path. In the velocity-api container the API
    // source lives under /app/api/src; the seed file lives at
    // /app/db/seed/seed.sql. Use process.cwd() + a relative path so
    // local dev (where cwd = crm/api) and container builds both find it.
    // First candidate: relative to the API working directory.
    const candidates = [
      '/seed/seed.sql',                                    // container bind-mount (docker-compose)
      resolvePath(process.cwd(), '../db/seed/seed.sql'),   // local dev (cwd = crm/api)
      resolvePath('/app/db/seed/seed.sql'),                // legacy container layout
      resolvePath(process.cwd(), 'db/seed/seed.sql'),      // tooling-invoked
    ];
    let seedSql: string | null = null;
    let seedPath: string | null = null;
    for (const p of candidates) {
      try {
        seedSql = await readFile(p, 'utf8');
        seedPath = p;
        break;
      } catch { /* try next */ }
    }
    if (!seedSql) {
      reply.code(500);
      return { error: 'seed.sql not found', tried: candidates };
    }

    // The seed.sql starts with `BEGIN;` and ends with `COMMIT;`. We can
    // run it as-is because pg drivers accept multi-statement scripts.
    // The script uses ON CONFLICT DO NOTHING for organizations + agents
    // so re-running won't error on the tenant rows.
    const counts = await db.transaction(async (tx) => {
      await wipeAgentData(tx, orgId, agentId);
      // Strip the outer BEGIN/COMMIT — we're already inside a transaction.
      const cleaned = seedSql!
        .replace(/^\s*BEGIN\s*;\s*$/im, '')
        .replace(/^\s*COMMIT\s*;\s*$/im, '');
      await tx.execute(sql.raw(cleaned));
      // Final row counts after re-seed.
      const result = await tx.execute<{ contacts: string; activities: string; leads: string; people: string }>(sql`
        SELECT
          (SELECT COUNT(*) FROM contacts   WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS contacts,
          (SELECT COUNT(*) FROM activities WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS activities,
          (SELECT COUNT(*) FROM leads      WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS leads,
          (SELECT COUNT(*) FROM people p
            JOIN contacts c ON c.id = p.contact_id
            WHERE c.agent_id = ${agentId} AND c.org_id = ${orgId} AND p.deleted_at IS NULL)::text AS people
      `);
      const row = result.rows[0] as { contacts: string; activities: string; leads: string; people: string };
      return {
        contacts:   Number(row.contacts),
        activities: Number(row.activities),
        leads:      Number(row.leads),
        people:     Number(row.people),
      };
    });

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'session',
      entityId: agentId,
      after: { reason: 'factory-reset-seed', counts, seedPath },
    });

    return { mode: 'factory-reset', counts, seedPath };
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
