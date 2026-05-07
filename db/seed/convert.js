#!/usr/bin/env node
// ============================================================================
// Velocity CRM — Seed converter
//
// Reads js/data.js (the in-memory frontend fixtures) and emits SQL INSERT
// statements that populate a fresh database with the same data.
//
// Usage (via Docker — no Node install required on the host):
//
//   cd "Velocity CRM"
//   docker run --rm -v "$PWD:/work" -w /work node:20-alpine \
//     node db/seed/convert.js > db/seed/seed.sql
//
//   # then apply
//   docker cp db/seed/seed.sql velocity-pg:/tmp/seed.sql
//   docker exec velocity-pg psql -U postgres -d velocity -f /tmp/seed.sql
//
// Output:
//   • 1 organization (Acme Realty), 1 agent (test agent)
//   • All contacts from data.js IC[] including Tom Morgan + multi-person
//     households (Angela Rivera with 4 people)
//   • All activities (past, upcoming, events-tab demo for May 15)
//   • All inbound leads from SEED_LEADS
//
// The script is deterministic: re-running with the same data.js produces
// identical UUIDs (md5-based), so seed.sql is idempotent across runs.
// ============================================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

// ── Constants ─────────────────────────────────────────────────────────────
const ORG_ID   = '00000000-0000-0000-0000-000000000001';
const AGENT_ID = '00000000-0000-0000-0000-000000000002';
const VALID_ACTIVITY_TYPES = new Set(['Call', 'Tour', 'Meeting', 'Email', 'Text']);

// ── Helpers ───────────────────────────────────────────────────────────────
function uuidFromString(s) {
  // Deterministic UUID-shaped id from a string. Not RFC v4 — md5-based,
  // shaped as a UUID so Postgres accepts it. Stable across runs.
  const h = crypto.createHash('md5').update(String(s)).digest('hex');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;
}
function sqlString(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  return "'" + String(v).replace(/'/g, "''") + "'";
}
function sqlDate(v) {
  if (!v) return 'NULL';
  return sqlString(v) + '::DATE';
}
function sqlTimestamp(v) {
  if (!v) return 'NULL';
  return sqlString(v) + '::TIMESTAMPTZ';
}
function sqlInt(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : 'NULL';
}
function sqlArray(arr) {
  if (!arr || arr.length === 0) return "'{}'";
  return 'ARRAY[' + arr.map(sqlString).join(',') + ']::TEXT[]';
}

// ── Load data.js in a sandboxed VM ────────────────────────────────────────
const dataPath = path.join(__dirname, '..', '..', 'js', 'data.js');
const source = fs.readFileSync(dataPath, 'utf8');
const sandbox = { window: {}, console, Object, Array, Math, Date, JSON, String, Number };
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'data.js' });

// data.js attaches its exports to `window` at the bottom; read from there.
const { IC, SEED_LEADS, seedActivities, seedUpcomingActivities, seedEventsTabDemo } = sandbox.window;
if (!IC || !Array.isArray(IC)) {
  throw new Error('Failed to load IC[] from data.js — sandbox load may have failed.');
}

// ── Emit SQL ──────────────────────────────────────────────────────────────
const out = [];
out.push('-- ============================================================================');
out.push('-- Velocity CRM — Seed data');
out.push(`-- Generated ${new Date().toISOString()} from js/data.js`);
out.push('-- ============================================================================');
out.push('BEGIN;');
out.push('');
out.push('-- Tenant + agent');
out.push(`INSERT INTO organizations (id, external_id, name) VALUES ('${ORG_ID}', 'seed-org', 'Acme Realty') ON CONFLICT (id) DO NOTHING;`);
out.push(`INSERT INTO agents (id, org_id, external_id, email, name) VALUES ('${AGENT_ID}', '${ORG_ID}', 'seed-agent', 'agent@acme.test', 'Test Agent') ON CONFLICT (id) DO NOTHING;`);
out.push('');

// Contacts + people
out.push(`-- ${IC.length} contacts (with sub-people for multi-person households)`);
let peopleCount = 0;
for (const c of IC) {
  const cid = uuidFromString(c.id);
  const displayAs = c.displayAs === 'company' ? 'company' : 'person';
  out.push(
    `INSERT INTO contacts (id, org_id, agent_id, display_as, name, email, phone1, phone1_type, phone2, phone2_type, status, source, score, notes, added_date, last_contact, address, city, state, zip, country, company, title, birthday, types, tag_labels, group_labels) VALUES (` +
    [
      sqlString(cid), sqlString(ORG_ID), sqlString(AGENT_ID),
      sqlString(displayAs),
      sqlString(c.name), sqlString(c.email),
      sqlString(c.phone1), sqlString(c.phone1Type),
      sqlString(c.phone2), sqlString(c.phone2Type),
      sqlString(c.status), sqlString(c.source),
      sqlInt(c.score), sqlString(c.notes),
      sqlDate(c.created), sqlDate(c.lastContact),
      sqlString(c.address), sqlString(c.city), sqlString(c.state), sqlString(c.zip), sqlString(c.country),
      sqlString(c.company), sqlString(c.title), sqlDate(c.birthday),
      sqlArray(c.types), sqlArray(c.tags), sqlArray(c.groups)
    ].join(', ') + ');'
  );
  if (Array.isArray(c.people)) {
    c.people.forEach((p, idx) => {
      peopleCount++;
      const pid = uuidFromString(p.id);
      out.push(
        `INSERT INTO people (id, contact_id, role, name, email, phone1, phone1_type, phone2, phone2_type, company, title, birthday, address, city, state, zip, country, website, sort_order) VALUES (` +
        [
          sqlString(pid), sqlString(cid),
          sqlString(p.role), sqlString(p.name), sqlString(p.email),
          sqlString(p.phone1), sqlString(p.phone1Type),
          sqlString(p.phone2), sqlString(p.phone2Type),
          sqlString(p.company), sqlString(p.title), sqlDate(p.birthday),
          sqlString(p.address), sqlString(p.city), sqlString(p.state), sqlString(p.zip), sqlString(p.country),
          sqlString(p.website), sqlInt(idx)
        ].join(', ') + ');'
      );
    });
  }
}
out.push(`-- ${peopleCount} sub-people`);
out.push('');

// Activities — merge past + upcoming + events-tab demo
const allActs = {};
const merge = (src) => {
  if (!src) return;
  for (const cid of Object.keys(src)) {
    allActs[cid] = (allActs[cid] || []).concat(src[cid]);
  }
};
if (typeof seedActivities === 'function') merge(seedActivities(IC));
if (typeof seedUpcomingActivities === 'function') merge(seedUpcomingActivities(IC));
if (typeof seedEventsTabDemo === 'function') merge(seedEventsTabDemo(IC));

let actCount = 0, actSkipped = 0;
out.push('-- Activities (Call/Tour/Meeting/Email/Text only — Tasks excluded)');
for (const cid of Object.keys(allActs)) {
  for (const a of allActs[cid]) {
    if (!VALID_ACTIVITY_TYPES.has(a.t)) { actSkipped++; continue; }
    actCount++;
    const aid = uuidFromString(a.id);
    const contactUuid = uuidFromString(cid);
    out.push(
      `INSERT INTO activities (id, org_id, agent_id, contact_id, type, subtype, status, d, dt, duration_minutes, subject, message, location, source) VALUES (` +
      [
        sqlString(aid), sqlString(ORG_ID), sqlString(AGENT_ID), sqlString(contactUuid),
        sqlString(a.t), sqlString(a.sub),
        sqlString(a.status || 'planned'),
        sqlDate(a.d), sqlTimestamp(a.dt),
        sqlInt(a.duration),
        sqlString(a.subject), sqlString(a.m),
        sqlString(a.location || a.l),
        sqlString('crm')
      ].join(', ') + ');'
    );
  }
}
out.push(`-- ${actCount} activities written, ${actSkipped} skipped (non-v1 types)`);
out.push('');

// Leads
out.push(`-- ${(SEED_LEADS||[]).length} inbound leads`);
for (const lead of (SEED_LEADS || [])) {
  const lid = uuidFromString(lead.id);
  out.push(
    `INSERT INTO leads (id, org_id, agent_id, name, email, phone, source, message, listing, received_at, status) VALUES (` +
    [
      sqlString(lid), sqlString(ORG_ID), sqlString(AGENT_ID),
      sqlString(lead.name), sqlString(lead.email), sqlString(lead.phone),
      sqlString(lead.source), sqlString(lead.message), sqlString(lead.listing),
      lead.date ? sqlTimestamp(lead.date + 'T09:00:00Z') : 'now()',
      sqlString('new')
    ].join(', ') + ');'
  );
}
out.push('');

out.push('COMMIT;');

// Summary to stderr (not stdout — stdout is the SQL stream)
process.stderr.write(`Generated: ${IC.length} contacts, ${peopleCount} people, ${actCount} activities, ${(SEED_LEADS||[]).length} leads\n`);

process.stdout.write(out.join('\n') + '\n');
