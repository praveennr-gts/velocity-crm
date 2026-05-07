# Seed data

Converts the in-memory frontend fixtures (`js/data.js`) into SQL INSERTs against the new schema. Useful for local dev, demos, and the staging environment.

## Files

| File | Purpose |
|---|---|
| `convert.js` | Node script. Loads `js/data.js` in a sandbox, walks the contacts/activities/leads it exposes, emits SQL to stdout. |
| `seed.sql` | Generated output. Re-run `convert.js` to regenerate. |

## Generate

No Node install required — runs inside a Docker container:

```bash
docker run --rm -v "$PWD:/work" -w /work node:20-alpine \
  node db/seed/convert.js > db/seed/seed.sql
```

Output to stderr:
```
Generated: 36 contacts, 7 people, 1566 activities, 11 leads
```

## Apply

Against the local container:

```bash
docker cp db/seed/seed.sql velocity-pg:/tmp/seed.sql
docker exec velocity-pg psql -U postgres -d velocity -f /tmp/seed.sql
```

Against any environment with `psql` reach:

```bash
psql "$DATABASE_URL" -f db/seed/seed.sql
```

The seed assumes empty tables. To re-seed an existing database, truncate first:

```sql
TRUNCATE TABLE audit_events, attachments, leads, activities, people,
               contacts, sync_state, contact_types, sources, groups,
               tags, agents, organizations
RESTART IDENTITY CASCADE;
```

## Determinism

UUIDs are derived from the source `id` strings via MD5, so re-running with the *same* `data.js` produces an identical `seed.sql`. The `data.js` ids come from `Math.random()` so they change between editor sessions; treat seed data as fresh-per-generation.

## What gets loaded

- 1 organization (Acme Realty) and 1 agent (test agent) for tenant scoping.
- All contacts from `IC[]` including the multi-person Tom Morgan and Angela Rivera households (4 people each).
- All activities returned by `seedActivities` + `seedUpcomingActivities` + `seedEventsTabDemo`. Filtered to types Call/Tour/Meeting/Email/Text — Tasks are excluded (not in v1 scope).
- All inbound leads from `SEED_LEADS`.

Activities are written with `source = 'crm'` (not pulled from a calendar provider).
