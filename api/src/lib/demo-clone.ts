/**
 * Demo-data cloning. Used by:
 *   - POST /agents          — when a tester is added, clone the seed agent's
 *                             contacts/activities/leads under the new agent so
 *                             they open the CRM to a populated dashboard.
 *   - POST /admin/reset-demo — wipe + reclone the active agent's data.
 *
 * The seed agent is the canonical source of truth for demo content. Clones
 * get fresh UUIDs and are correctly tenant-scoped to the target agent.
 *
 * Removed when the host platform's auth integrates and beta seeding goes away.
 */
import { sql } from 'drizzle-orm';
import type { db as Db } from '../db/client.js';

export const SEED_AGENT_ID = '00000000-0000-0000-0000-000000000002';

export interface CloneCounts {
  contacts: number;
  activities: number;
  leads: number;
}

type Tx = Parameters<Parameters<typeof Db.transaction>[0]>[0];

/**
 * Clone the seed agent's data under `targetAgentId`. Does NOT delete existing
 * rows — call `wipeAgentData` first for a true reset.
 */
export async function cloneSeedDataToAgent(tx: Tx, orgId: string, targetAgentId: string): Promise<CloneCounts> {
  // 1. Contacts.
  await tx.execute(sql`
    INSERT INTO contacts (
      id, org_id, agent_id, display_as, name, email, phone1, phone1_type, phone2, phone2_type,
      status, source, score, notes, added_date, last_contact, address, city, state, zip, country,
      company, title, birthday, types, tag_labels, group_labels
    )
    SELECT
      gen_random_uuid(), ${orgId}, ${targetAgentId}, display_as, name, email, phone1, phone1_type, phone2, phone2_type,
      status, source, score, notes, added_date, last_contact, address, city, state, zip, country,
      company, title, birthday, types, tag_labels, group_labels
    FROM contacts
    WHERE agent_id = ${SEED_AGENT_ID} AND org_id = ${orgId} AND deleted_at IS NULL;
  `);

  // 2. Activities (re-point contact_id to the freshly cloned rows by name match).
  await tx.execute(sql`
    INSERT INTO activities (
      id, org_id, agent_id, contact_id, type, subtype, status, d, dt, duration_minutes,
      subject, message, location, invitees, source
    )
    SELECT
      gen_random_uuid(), ${orgId}, ${targetAgentId},
      (SELECT nc.id FROM contacts nc
       WHERE nc.agent_id = ${targetAgentId} AND nc.org_id = ${orgId}
         AND nc.name = oc.name AND nc.deleted_at IS NULL LIMIT 1),
      a.type, a.subtype, a.status, a.d, a.dt, a.duration_minutes,
      a.subject, a.message, a.location, a.invitees, a.source
    FROM activities a
    JOIN contacts oc ON oc.id = a.contact_id
    WHERE a.agent_id = ${SEED_AGENT_ID} AND a.org_id = ${orgId} AND a.deleted_at IS NULL
      AND oc.agent_id = ${SEED_AGENT_ID};
  `);

  // 3. Leads.
  await tx.execute(sql`
    INSERT INTO leads (
      id, org_id, agent_id, name, email, phone, source, message, listing, received_at, status
    )
    SELECT
      gen_random_uuid(), ${orgId}, ${targetAgentId},
      name, email, phone, source, message, listing, received_at, status
    FROM leads
    WHERE agent_id = ${SEED_AGENT_ID} AND org_id = ${orgId} AND deleted_at IS NULL;
  `);

  // 4. Counts.
  const result = await tx.execute<{ contacts: string; activities: string; leads: string }>(sql`
    SELECT
      (SELECT COUNT(*) FROM contacts   WHERE agent_id = ${targetAgentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS contacts,
      (SELECT COUNT(*) FROM activities WHERE agent_id = ${targetAgentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS activities,
      (SELECT COUNT(*) FROM leads      WHERE agent_id = ${targetAgentId} AND org_id = ${orgId} AND deleted_at IS NULL)::text AS leads;
  `);
  const row = (result.rows[0] ?? {}) as Record<string, string>;
  return {
    contacts:   Number(row.contacts   ?? 0),
    activities: Number(row.activities ?? 0),
    leads:      Number(row.leads      ?? 0),
  };
}

/**
 * Hard-delete every contact / activity / lead owned by the given agent.
 * Used by the reset-demo flow before recloning. Audit log is preserved.
 */
export async function wipeAgentData(tx: Tx, orgId: string, agentId: string): Promise<void> {
  await tx.execute(sql`DELETE FROM activities WHERE org_id = ${orgId} AND agent_id = ${agentId}`);
  await tx.execute(sql`DELETE FROM leads      WHERE org_id = ${orgId} AND agent_id = ${agentId}`);
  await tx.execute(sql`DELETE FROM contacts   WHERE org_id = ${orgId} AND agent_id = ${agentId}`);
  // Also clear the per-agent sync dismissed blocklist. Without this, a
  // tester's dismissed entries survive the reset and cause stranded
  // contacts in the Dismissed view (the contact rows are gone but the
  // dismissed flag persists, so the sync column filters them out and
  // they'd appear orphaned). Resetting demo data implies "give me a
  // truly clean slate," so the blocklist resets too.
  await tx.execute(sql`DELETE FROM dismissed_provider_contacts WHERE org_id = ${orgId} AND agent_id = ${agentId}`);
}
