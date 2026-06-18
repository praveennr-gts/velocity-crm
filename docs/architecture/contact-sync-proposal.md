# Contact Sync Architecture Proposal
## Google Contacts + Microsoft 365 — Production-Grade Design

> **ARCHIVED — target design only.**
> The current implementation is browser-orchestrated (not server-side). For what
> is actually built and shipped, read `SYNC_HELP_NOTES.md` (canonical spec + build
> status) and `SYNC_BACKEND_HANDOFF.md` (backend scope). This doc describes where
> the sync engine should eventually go — it is not a description of today's code.

> Feed this document to your Claude before working on any sync-related code.
> It describes the target architecture, the gap from the current implementation,
> and the migration path. The goal is to match the standard set by Salesforce,
> HubSpot, and Pipedrive — not to ship a proof-of-concept.

---

## 1. How Top-Tier CRMs Do This

Before writing any code, understand what Salesforce, HubSpot, and Pipedrive
actually do. Every one of them shares the same three principles:

**Principle 1 — OAuth tokens never touch the browser.**
The frontend redirects to a Fastify endpoint which handles the OAuth exchange
server-side, stores the refresh token encrypted in the database, and returns
only a session flag ("connected: true") to the browser. The browser never
sees an access token or refresh token.

**Principle 2 — Sync is a background service, not a button click.**
Contacts are synced on a schedule (e.g. every 15–60 minutes) by a worker
process. The frontend shows the result of the last sync — it does not trigger
the sync itself. User-triggered "Sync Now" enqueues a job, it doesn't execute
the sync inline.

**Principle 3 — Deduplication and conflict resolution are server-side.**
The browser never compares a list of provider contacts against a list of CRM
contacts in memory. That comparison happens in the database, where it can be
indexed, paginated, and run at scale without loading everything into a JS array.

---

## 2. Target Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  BROWSER                                                         │
│  SyncBoard UI — reviews candidates, approves/dismisses imports  │
│  Calls: GET /sync/candidates, POST /sync/import, DELETE /sync/dismiss │
│  Never sees: access tokens, refresh tokens, raw provider data   │
└────────────────────────────────────────────────────────────────┘
                         │ HTTPS + JWT
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  FASTIFY API (Node.js — port 3000)                               │
│                                                                  │
│  OAuth routes:                                                   │
│    GET  /oauth/google/start      → redirect to Google           │
│    GET  /oauth/google/callback   → exchange code, store tokens  │
│    GET  /oauth/microsoft/start   → redirect to MS Identity      │
│    GET  /oauth/microsoft/callback→ exchange code, store tokens  │
│    DELETE /oauth/:provider       → disconnect, revoke token     │
│                                                                  │
│  Sync API routes:                                                │
│    POST /sync/:provider/pull     → enqueue immediate sync job   │
│    GET  /sync/candidates         → list pending candidates      │
│    POST /sync/import/:candidateId→ import one candidate         │
│    POST /sync/import/batch       → import all visible           │
│    DELETE /sync/dismiss/:id      → dismiss one candidate        │
│    GET  /sync/status             → last sync time, counts       │
└─────────────────────────────────────────────────────────────────┘
                         │
              ┌──────────┴──────────┐
              ▼                     ▼
┌─────────────────────┐  ┌──────────────────────────────────────┐
│  BullMQ Worker      │  │  PostgreSQL (velocity DB)             │
│  (background sync)  │  │                                       │
│                     │  │  oauth_tokens table                   │
│  Runs every 30 min  │  │    provider, agent_id, access_token  │
│  or on-demand job:  │  │    (encrypted), refresh_token         │
│                     │  │    (encrypted), expires_at            │
│  1. Load token      │  │                                       │
│  2. Call provider   │  │  sync_candidates table                │
│     API with token  │  │    provider_id, provider              │
│  3. Fetch delta     │  │    raw_data (jsonb snapshot)          │
│     (only changes   │  │    matched_contact_id (nullable)      │
│     since last_sync)│  │    status (pending/imported/dismissed)│
│  4. Deduplicate     │  │    confidence_score                   │
│     against DB      │  │    created_at                         │
│  5. Write candidates│  │                                       │
│  6. Notify via SSE  │  │  contacts table                       │
└─────────────────────┘  │    sync_id, resource_name, sync_source│
              │           │    (existing — already correct)       │
              ▼           │                                       │
┌─────────────────────┐  │  dismissed_provider_contacts table    │
│  Google People API  │  │    (existing — already correct)       │
│  MS Graph API       │  └──────────────────────────────────────┘
└─────────────────────┘
```

---

## 3. Database Schema

### `oauth_tokens` table (new)
```sql
CREATE TABLE oauth_tokens (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id     UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  provider     TEXT        NOT NULL,  -- 'google' | 'microsoft'
  access_token TEXT        NOT NULL,  -- encrypted at rest (AES-256-GCM)
  refresh_token TEXT,                 -- encrypted at rest
  expires_at   TIMESTAMPTZ NOT NULL,
  scope        TEXT,                  -- granted OAuth scopes
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  UNIQUE (agent_id, provider)         -- one token per provider per agent
);
```

> **Security:** `access_token` and `refresh_token` must be encrypted before
> storing. Use Node.js `crypto.createCipheriv('aes-256-gcm', ...)` with a
> per-row IV stored alongside the ciphertext. The encryption key comes from
> an environment variable — never hardcoded.

### `sync_candidates` table (new)
```sql
CREATE TABLE sync_candidates (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id           UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  provider           TEXT        NOT NULL,  -- 'google' | 'microsoft'
  provider_id        TEXT        NOT NULL,  -- provider's contact ID
  resource_name      TEXT,                  -- Google: 'people/c123...'
  raw_data           JSONB       NOT NULL,  -- full provider contact snapshot
  matched_contact_id UUID        REFERENCES contacts(id) ON DELETE SET NULL,
  confidence_score   SMALLINT    NOT NULL DEFAULT 0,  -- 0–100; >70 = suggest merge
  status             TEXT        NOT NULL DEFAULT 'pending'
                                 CHECK (status IN ('pending','imported','dismissed','merged')),
  sync_run_id        UUID        NOT NULL,  -- which sync job produced this
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (agent_id, provider, provider_id)  -- no duplicates per agent per provider
);

CREATE INDEX sync_candidates_agent_status ON sync_candidates (agent_id, status);
```

### `sync_runs` table (new — audit trail)
```sql
CREATE TABLE sync_runs (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id     UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  provider     TEXT        NOT NULL,
  status       TEXT        NOT NULL DEFAULT 'running'
                           CHECK (status IN ('running','completed','failed','partial')),
  total_fetched  INTEGER   NOT NULL DEFAULT 0,
  new_candidates INTEGER   NOT NULL DEFAULT 0,
  errors         JSONB,    -- array of error messages
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  next_delta_token TEXT    -- provider's page/delta token for incremental fetches
);
```

---

## 4. OAuth Flow (Server-Side)

```
1. User clicks "Connect Google" in browser

2. Browser → GET /oauth/google/start?redirectTo=/contacts
   Fastify generates state = JWT({ agentId, redirectTo, nonce })
   Fastify redirects to Google:
     https://accounts.google.com/o/oauth2/v2/auth
       ?client_id=...
       &redirect_uri=https://velocity.gabriels.net/oauth/google/callback
       &scope=https://www.googleapis.com/auth/contacts.readonly
       &response_type=code
       &state=<signed-jwt>
       &access_type=offline
       &prompt=consent   ← forces refresh_token to be issued

3. Google redirects to:
   GET /oauth/google/callback?code=AUTH_CODE&state=<signed-jwt>
   Fastify:
     a. Validates state JWT (prevents CSRF)
     b. Exchanges code for { access_token, refresh_token, expires_in }
     c. Encrypts both tokens
     d. Upserts into oauth_tokens
     e. Enqueues first sync job immediately
     f. Redirects browser to /contacts?syncConnected=google

4. Browser sees only: ?syncConnected=google
   Browser NEVER sees access_token or refresh_token
```

---

## 5. Sync Worker (BullMQ)

```typescript
// crm/api/src/workers/contactSyncWorker.ts

import { Worker, Queue } from 'bullmq';
import { google } from 'googleapis';
import * as msal from '@azure/msal-node';
import { decryptToken, encryptToken } from '../lib/crypto.js';

export const syncQueue = new Queue('contact-sync', { connection: redis });

// Enqueue on-demand sync
export function enqueueSyncJob(agentId: string, provider: 'google' | 'microsoft') {
  return syncQueue.add('sync', { agentId, provider }, {
    jobId: `${agentId}:${provider}`,   // deduplication — one job per agent per provider
    removeOnComplete: true,
  });
}

// Worker processes sync jobs
new Worker('contact-sync', async (job) => {
  const { agentId, provider } = job.data;

  // 1. Load + refresh token
  const tokenRow = await db.query.oauthTokens.findFirst({
    where: and(eq(oauthTokens.agentId, agentId), eq(oauthTokens.provider, provider))
  });
  if (!tokenRow) throw new Error('No token — agent has disconnected');

  const accessToken = await refreshIfExpired(tokenRow);  // handles token refresh

  // 2. Fetch contacts from provider (paginated, delta-aware)
  const contacts = await fetchProviderContacts(provider, accessToken, tokenRow.nextDeltaToken);

  // 3. Deduplicate against existing contacts in DB
  const existingSyncIds = new Set(
    (await db.select({ syncId: contacts.syncId })
      .from(contactsTable)
      .where(and(eq(contactsTable.orgId, orgId), eq(contactsTable.agentId, agentId))))
      .map(r => r.syncId)
  );
  const dismissed = new Set(
    (await db.select({ providerId: dismissedTable.providerId })
      .from(dismissedTable)
      .where(and(eq(dismissedTable.agentId, agentId), eq(dismissedTable.provider, provider))))
      .map(r => r.providerId)
  );

  const fresh = contacts.filter(c =>
    !existingSyncIds.has(c.providerId) &&
    !dismissed.has(c.providerId)
  );

  // 4. Score candidates (0-100 confidence)
  // >70: high confidence new contact
  // 30-70: possible duplicate — suggest merge
  const scored = await scoreAndMatchCandidates(fresh, agentId);

  // 5. Upsert into sync_candidates
  await db.insert(syncCandidatesTable)
    .values(scored.map(c => ({ agentId, provider, ...c })))
    .onConflictDoUpdate({ target: [agentId, provider, providerId], set: { rawData: c.rawData, updatedAt: now() } });

  // 6. Notify frontend via SSE
  sseEmitter.emit(agentId, { type: 'sync:complete', count: fresh.length });

}, { connection: redis, concurrency: 5 });
```

---

## 6. Incremental / Delta Sync

Do NOT fetch all contacts on every sync. Use provider delta tokens:

**Google:** `nextSyncToken` from the People API. Pass it on subsequent calls to
get only changed/deleted contacts since last sync.

**Microsoft:** `@odata.deltaLink` from MS Graph. Same concept — delta queries
return only changes since the last sync token.

Store the delta token in `sync_runs.next_delta_token` after each successful
sync. On the next run, start from there instead of page 0.

```
First sync:  fetch all contacts (paginated) → store deltaToken_A
Next sync:   GET /people:listDirectoryPeople?syncToken=deltaToken_A
             → returns only contacts changed since then
             → store deltaToken_B
```

This reduces API calls by 95%+ after the first sync and keeps the app within
provider rate limits without special throttling code.

---

## 7. Conflict Resolution

When a provider contact matches an existing CRM contact (same email, phone, or
sync ID), the worker records `matched_contact_id` and `confidence_score` on
the candidate. The frontend then shows the user three choices:

| Score | Auto-action | User sees |
|---|---|---|
| > 85 | Auto-dismiss (already in CRM) | Not shown |
| 50–85 | Flag for review | "Possible duplicate — merge?" |
| < 50 | New candidate | Normal import card |

**Field-level conflict:** When the CRM contact and provider contact both have a
value for the same field (e.g. phone number differs), the conflict resolution
strategy is configurable per field:

```
phone:   provider_wins | crm_wins | newer_wins | manual
email:   crm_wins      (email is the primary key — never overwrite)
name:    crm_wins      (agent may have corrected provider spelling)
address: provider_wins (provider usually has more current address)
```

This is stored in `sync_settings` (future table) and defaults to `crm_wins`
for all fields until configured otherwise.

---

## 8. Migration Path from Current Implementation

Do this in phases — do not rewrite everything at once.

### Phase A (unblock now — 2 days)
Move `emailProvider.fetchContacts()` calls to a Fastify endpoint:
```
POST /sync/google/pull   → calls Google API with stored token, returns candidates
POST /sync/microsoft/pull → same for MS
```
Frontend calls this endpoint instead of the provider SDK directly. Tokens
stay server-side. This alone makes the current system production-safe.

### Phase B (proper OAuth — 1 week)
- Implement `/oauth/google/start` + `/oauth/google/callback`
- Store encrypted tokens in `oauth_tokens` table
- Remove `window.emailProvider` entirely from frontend
- Frontend only calls Fastify sync endpoints

### Phase C (background worker — 1 week)
- Add BullMQ sync worker
- Add `sync_candidates` table
- Move deduplication from frontend to SQL
- Implement delta sync (sync tokens)
- SSE notification when sync completes

### Phase D (conflict resolution — future)
- Add `sync_settings` table
- Implement confidence scoring
- Build merge/conflict UI

---

## 9. Security Checklist

- [ ] OAuth tokens encrypted at rest (AES-256-GCM with per-row IV)
- [ ] State parameter in OAuth flow is a signed JWT (prevents CSRF)
- [ ] Refresh token rotation — invalidate old token on each refresh
- [ ] Token scopes are minimal — read-only contacts scope only
- [ ] Revocation endpoint — `DELETE /oauth/:provider` calls provider revoke API
- [ ] Rate limiting on sync endpoints (prevent abuse)
- [ ] Agent can only access their own sync candidates (row-level scoping by agent_id)
- [ ] `raw_data` JSONB is provider snapshot only — never used for rendering without sanitisation

---

## 10. What to Keep from the Current Implementation

| Current code | Keep? | Note |
|---|---|---|
| `SyncBoard.tsx` UI | ✅ Keep | Just change data source to `GET /sync/candidates` |
| `dismissedProviderContacts` table | ✅ Keep | Already correct schema |
| `syncId`, `resourceName`, `syncSource` on contacts | ✅ Keep | Correct design |
| `addDismissed` / `removeDismissed` API | ✅ Keep | Works fine |
| 4 import modes (Detailed/Quick/Instant/Batch) | ✅ Keep | Good UX |
| `window.emailProvider` SDK | ❌ Remove | Replace with Fastify endpoint |
| Client-side deduplication loop | ❌ Remove | Replace with SQL query |
| Client-side dismissed Set + localStorage | ❌ Simplify | Keep localStorage as cache only; DB is source of truth |
| Inline `doSyncContacts()` in contacts-page.jsx | ❌ Remove | Replace with worker + SSE notification |

---

*Document owner: Jeya (backend) + Mike (frontend)*
*Last updated: 2026-06-04*
*Related: `docs/architecture/social-publishing.md`, `docs/api/BACKEND_BRIEF.md`*
