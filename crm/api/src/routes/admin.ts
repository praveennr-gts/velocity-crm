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
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { dirname, resolve as resolvePath } from 'node:path';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { cloneSeedDataToAgent, wipeAgentData, SEED_AGENT_ID } from '../lib/demo-clone.js';
import { encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';

// Helper — load the canonical seed.sql from disk. Path resolution
// tries the container bind-mount first, then local-dev paths so the
// same code works in both `docker compose` and `npm run dev`.
async function loadSeedSql(): Promise<{ sql: string; path: string }> {
  const candidates = [
    '/seed/seed.sql',                                    // container bind-mount (docker-compose)
    resolvePath(process.cwd(), '../db/seed/seed.sql'),   // local dev (cwd = crm/api)
    resolvePath('/app/db/seed/seed.sql'),                // legacy container layout
    resolvePath(process.cwd(), 'db/seed/seed.sql'),      // tooling-invoked
  ];
  for (const p of candidates) {
    try {
      const content = await readFile(p, 'utf8');
      return { sql: content, path: p };
    } catch { /* try next */ }
  }
  throw new Error('seed.sql not found; tried: ' + candidates.join(', '));
}

// Helper — wipe a seed agent's data and re-execute the canonical
// seed.sql inside a single transaction. A partial failure rolls back
// the wipe so the agent's account never ends up empty mid-reset.
async function wipeAndReseedAgent(orgId: string, agentId: string): Promise<{
  contacts: number; activities: number; leads: number; people: number;
  plannedFuture: number; seedPath: string;
}> {
  const { sql: seedSql, path: seedPath } = await loadSeedSql();
  // seed.sql brackets its content with BEGIN; ... COMMIT; — strip both
  // since we're running inside an outer transaction below.
  const cleaned = seedSql.replace(/^\s*BEGIN\s*;\s*$/im, '').replace(/^\s*COMMIT\s*;\s*$/im, '');

  const counts = await db.transaction(async (tx) => {
    await wipeAgentData(tx, orgId, agentId);
    await tx.execute(sql.raw(cleaned));
    // Time-shift the seed's planned activities so the Dashboard's
    // Schedule section always has upcoming items regardless of when
    // the reset is run. seed.sql was generated at a fixed point in
    // time (2026-05-04) and includes ~158 planned activities for the
    // ~2 weeks after that; without this shift, by the time you reset
    // any time after ~mid-May 2026 the Schedule section would be empty.
    //
    // Strategy: find the gap between the seed's latest planned date
    // and "today + 3 days", and add that delta to every planned row.
    // Historical (status != 'planned') activities stay where they are
    // because they represent "what already happened".
    await tx.execute(sql`
      WITH cfg AS (
        SELECT
          (CURRENT_DATE + INTERVAL '3 days')::date AS target_max,
          (SELECT MAX(d) FROM activities
            WHERE agent_id = ${agentId} AND org_id = ${orgId}
              AND status = 'planned' AND d IS NOT NULL) AS seed_max
      )
      UPDATE activities a
         SET d  = a.d  + ((cfg.target_max - cfg.seed_max) * INTERVAL '1 day'),
             dt = CASE WHEN a.dt IS NULL THEN NULL
                  ELSE a.dt + ((cfg.target_max - cfg.seed_max) * INTERVAL '1 day')
                  END
        FROM cfg
       WHERE a.agent_id = ${agentId} AND a.org_id = ${orgId}
         AND a.status = 'planned' AND cfg.seed_max IS NOT NULL
         AND cfg.target_max > cfg.seed_max
    `);
    const result = await tx.execute<{ contacts: string; activities: string; leads: string; people: string; planned_future: string }>(sql`
      SELECT
        (SELECT COUNT(*) FROM contacts   WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS contacts,
        (SELECT COUNT(*) FROM activities WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS activities,
        (SELECT COUNT(*) FROM leads      WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS leads,
        (SELECT COUNT(*) FROM people p
          JOIN contacts c ON c.id = p.contact_id
          WHERE c.agent_id = ${agentId} AND c.org_id = ${orgId} AND p.deleted_at IS NULL)::text AS people,
        (SELECT COUNT(*) FROM activities WHERE agent_id = ${agentId} AND org_id = ${orgId} AND deleted_at IS NULL
          AND status = 'planned' AND d >= CURRENT_DATE)::text AS planned_future
    `);
    const row = result.rows[0] as { contacts: string; activities: string; leads: string; people: string; planned_future: string };
    return {
      contacts:       Number(row.contacts),
      activities:     Number(row.activities),
      leads:          Number(row.leads),
      people:         Number(row.people),
      plannedFuture:  Number(row.planned_future),
    };
  });

  return { ...counts, seedPath };
}

export async function adminRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /admin/reset-demo
   *
   * Two paths based on which agent is logged in — both arrive at the
   * SAME outcome (the agent's data matches the canonical seed):
   *
   *   • TESTER agent → wipe + reclone from seed agent's current data.
   *     Always destructive. The agent's account ends up looking like
   *     the seed agent did at the time of the call.
   *
   *   • SEED agent → wipe + re-execute crm/db/seed/seed.sql. Also
   *     destructive: test data accumulated on the seed agent during
   *     development gets reset to the canonical 36/11/etc counts
   *     specified in the SQL file. Earlier versions of this endpoint
   *     used a non-destructive "restore soft-deletes only" path, but
   *     that left test additions in place and confused users who
   *     clicked Reset expecting clean state. Now both paths are
   *     destructive and predictable.
   */
  fastify.post('/admin/reset-demo', async (req) => {
    const { orgId, agentId } = req.scope;

    if (agentId === SEED_AGENT_ID) {
      // Seed agent path: wipe + re-execute canonical seed.sql.
      const { seedPath, ...counts } = await wipeAndReseedAgent(orgId, agentId);
      await recordAudit({
        request: req,
        action: 'other',
        entityType: 'session',
        entityId: agentId,
        after: { reason: 'reset-demo-seed', counts, seedPath },
      });
      return { mode: 'reseed', counts };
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

  // ─── Agent externalId seeding ──────────────────────────────────────────────
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * POST /admin/agents/seed-external-ids
   *
   * Connects to the legacy SQL Server, queries AppUser_Contexts for the
   * email→IdAgent mapping, and populates agents.external_id for any Velocity
   * agent whose external_id is currently NULL. Safe to run repeatedly.
   *
   * The externalId (e.g. "676-4029357") is what the ES contacts index uses as
   * the `idAgent` field — without it, the ES agent filter falls back to the
   * Velocity UUID and no legacy contacts appear in the list.
   */
  f.post('/admin/agents/seed-external-ids', {}, async (req, reply) => {
    let sqlPool: mssql.ConnectionPool | null = null;
    try {
      req.log.info('Connecting to legacy SQL Server for agent externalId seed…');
      sqlPool = await mssql.connect(LEGACY_MSSQL_CONFIG);

      const result = await sqlPool.request().query<{ email: string; idAgent: string }>(`
        SELECT LOWER(RTRIM(LTRIM(au.Email))) AS email,
               RTRIM(LTRIM(ac.IdAgent))      AS idAgent
        FROM   AppUser           au
        JOIN   AppUser_Contexts  ac ON ac.IdAppUser = au.IdAppUser
        WHERE  au.Active  = 'Y'
          AND  au.Email  IS NOT NULL
          AND  au.Email  <> ''
          AND  ac.IdAgent IS NOT NULL
          AND  ac.IdAgent <> ''
      `);

      const legacyMap = new Map<string, string>();
      for (const row of result.recordset) {
        if (!legacyMap.has(row.email)) legacyMap.set(row.email, row.idAgent);
      }
      req.log.info({ count: legacyMap.size }, 'Loaded legacy email→IdAgent map');

      const agents = await db
        .select({ id: schema.agents.id, email: schema.agents.email })
        .from(schema.agents)
        .where(isNull(schema.agents.externalId));

      const skipped: string[] = [];
      let updated = 0;

      for (const agent of agents) {
        const email   = agent.email?.toLowerCase().trim() ?? '';
        const idAgent = legacyMap.get(email);
        if (!idAgent) { skipped.push(email || agent.id); continue; }

        await db.update(schema.agents)
          .set({ externalId: idAgent, updatedAt: new Date() })
          .where(eq(schema.agents.id, agent.id));

        updated++;
      }

      req.log.info({ updated, skipped: skipped.length }, 'Agent externalId seed complete');
      return { updated, skipped };
    } catch (err) {
      req.log.error({ err }, 'Agent externalId seed failed');
      return reply.internalServerError('Seed failed — check server logs');
    } finally {
      await sqlPool?.close();
    }
  });

  /**
   * PATCH /admin/agents/:id/external-id
   *
   * Manually set or clear the externalId for one agent. Use when the email
   * doesn't match between Velocity and the legacy DB and the bulk seed skips
   * the agent.
   */
  f.patch('/admin/agents/:id/external-id', {
    schema: {
      params: z.object({ id: z.string().uuid() }),
      body:   z.object({ externalId: z.string().min(1).nullable() }),
    },
  }, async (req, reply) => {
    const { id } = req.params;
    const { externalId } = req.body;

    const rows = await db.select({ id: schema.agents.id })
      .from(schema.agents)
      .where(eq(schema.agents.id, id))
      .limit(1);

    if (rows.length === 0) return reply.notFound('Agent not found');

    const [updated] = await db.update(schema.agents)
      .set({ externalId, updatedAt: new Date() })
      .where(eq(schema.agents.id, id))
      .returning();

    return updated;
  });
}
