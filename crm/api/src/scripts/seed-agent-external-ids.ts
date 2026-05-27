/**
 * One-shot script: populate agents.external_id from the legacy CRM SQL Server.
 *
 * Matches agents by email address (case-insensitive). For each Velocity agent
 * whose external_id is still NULL, it looks up the matching AppUser record in
 * the legacy CRM_Dev database and copies the IdAgent string (e.g. "676-4029357").
 *
 * Run once (or re-run safely — only updates rows where external_id IS NULL):
 *   npx tsx src/scripts/seed-agent-external-ids.ts
 *
 * Environment vars (can be set in .env or passed inline):
 *   DATABASE_URL           — Velocity Postgres connection string (required)
 *   LEGACY_MSSQL_SERVER    — defaults to 172.18.4.25
 *   LEGACY_MSSQL_DATABASE  — defaults to CRM_Dev
 *   LEGACY_MSSQL_USER      — defaults to crm
 *   LEGACY_MSSQL_PASSWORD  — defaults to gabrielsmib
 */
import sql from 'mssql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { eq, isNull } from 'drizzle-orm';
import * as schema from '../db/schema.js';

// ── Legacy SQL Server config ───────────────────────────────────────────────
const mssqlConfig: sql.config = {
  server:   process.env.LEGACY_MSSQL_SERVER   ?? '172.18.4.25',
  database: process.env.LEGACY_MSSQL_DATABASE ?? 'CRM_Dev',
  user:     process.env.LEGACY_MSSQL_USER     ?? 'crm',
  password: process.env.LEGACY_MSSQL_PASSWORD ?? 'gabrielsmib',
  port: 1433,
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
  requestTimeout: 30000,
};

// ── Velocity Postgres ──────────────────────────────────────────────────────
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });
const db   = drizzle(pool, { schema });

interface LegacyRow {
  email: string;
  idAgent: string;
}

async function main() {
  console.log('Connecting to legacy SQL Server…');
  const sqlPool = await sql.connect(mssqlConfig);

  // Pull all email → IdAgent mappings from the legacy DB.
  // IdAgent format: "<accountCode>-<agentCode>" e.g. "676-4029357"
  const result = await sqlPool.request().query<LegacyRow>(`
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
  console.log(`Loaded ${legacyMap.size} email→IdAgent mappings from legacy DB.`);

  // Fetch Velocity agents without an externalId
  const agents = await db.select({
    id:    schema.agents.id,
    email: schema.agents.email,
  })
  .from(schema.agents)
  .where(isNull(schema.agents.externalId));

  console.log(`Found ${agents.length} Velocity agents with no externalId.`);

  let updated = 0;
  let skipped = 0;

  for (const agent of agents) {
    const email = agent.email?.toLowerCase().trim();
    if (!email) { skipped++; continue; }

    const idAgent = legacyMap.get(email);
    if (!idAgent) {
      console.log(`  SKIP  ${email} — no match in legacy DB`);
      skipped++;
      continue;
    }

    await db.update(schema.agents)
      .set({ externalId: idAgent, updatedAt: new Date() })
      .where(eq(schema.agents.id, agent.id));

    console.log(`  SET   ${email}  →  ${idAgent}`);
    updated++;
  }

  console.log(`\nDone. Updated: ${updated}  Skipped: ${skipped}`);
  await sqlPool.close();
  await pool.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
