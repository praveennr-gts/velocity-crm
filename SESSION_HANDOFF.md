# Session Handoff — Sync Slice 1 + UX Polish

Snapshot of where we left off, what's been built, what's pending, and the
test plan to validate it. Use this alongside CLAUDE.md to orient.

> **⚠ Path note (May 2026 reorg):** the project was restructured. The CRM
> application now lives under `crm/` (not the root). Path references in this
> document that read `db/migrations/...`, `api/src/...`, `js/...` should be
> interpreted as `crm/db/migrations/...`, `crm/api/src/...`, `crm/js/...`.
> See the project root `README.md` for the new top-level layout.

---

## What just shipped

### Backend infrastructure (Postgres + Fastify API)

- Multi-tenant Postgres schema with org_id / agent_id scoping
- Soft deletes via `deleted_at` partial indexes
- Append-only `audit_events` log
- Drizzle ORM on Fastify API service running in Docker
- Dev-mode auth via headers; production-ready JWT path stubbed

### Dismissed-contacts storage (replaces localStorage-only)

- New table: `dismissed_provider_contacts(org_id, agent_id, provider, provider_id, dismissed_at)`
- Migration: `db/migrations/0004_dismissed_provider_contacts.sql`
- API routes: GET/POST/DELETE/POST-bulk for `/dismissed`
- Frontend: in-memory Set + localStorage cache + API source of truth
- localStorage is a write-through cache for instant UI; API is canonical
- One-time bulk migration of pre-existing localStorage entries on first load

### Two-way sync — field-level merge with deletion detection

- Field list synced (Gmail): name, email, phone1+type, phone2+type, company,
  title, address, city, state, zip, country, birthday, social URL + socialType
- Three-way merge using `syncSource` (last-synced snapshot) as ancestor
- Per-field rules:
  - Same value → no-op
  - Only one side changed → that side wins
  - Both sides changed → record-level last-write-wins (Google updateTime
    vs syncSource.updatedAt baseline)
- **Deletions propagate correctly** because we compare against the ancestor:
  `prev=value, crm=empty` is recognized as a deletion and pushed
- After each merge, `syncSource` is refreshed to the merged values so the
  next sync has a fresh baseline
- Sub-people sync the same field set as primary contacts. **No
  inheritance from primary** — each sub-person stands on its own.

### Sync UX

- Sync Now button on the toolbar (force pull while connected; opens
  Connect modal when disconnected)
- Empty-state copy unified ("All Contacts Synced" in title + body)
- Title carries provider name with info-pill tooltip explaining sort + meaning
- Slide-down animation only on cards the user hasn't seen (separate "seen"
  sets for sync vs dismissed views, persist across SyncBoard remounts)
- Fly-back animation when deleting an imported contact CRM-only — same
  motion as the cancel-import flow
- Sync delete modal restyled to match standard `DeleteContactModal`
- Auto-show Connect modal on disconnected Sync view
- View navigation no longer triggers a full sync refetch when cached data exists
- Provider auto-reconnect on browser restart (`emailProvider` localStorage flag)
- Logout no longer revokes the OAuth grant — just clears local session

### Avatar / Connect UX (heavily iterated)

- Avatar size 48px, gold dot 11px centered on the SVG ring
- SVG ring (instead of CSS border) for crisp rendering at any zoom
- Initials color matches column headers + New Leads info pill (`#94a3b8`)
- Hover state: initials → gold (`#F4BD58`)
- Connect orbit animation in gold, lands at the static dot's resting position
- Connected submenu has provider icon + "Connected" in gold + tooltip with email
- Info-pill style matches dashboard's New Leads (gray circle, white italic "i")
- Submenu hotspot extends left of avatar but no longer extends below
- Tooltip portal-rendered with configurable `gap` prop
- Submenu glow + soft halo to differentiate from black nav

---

## Pending — known unfinished work

1. **Mirror Gmail field expansion + merge logic in Outlook (`outlook.js`).**
   Microsoft Graph has different field shapes (`businessAddress`,
   `birthday` as ISO string, etc.) but the same conceptual mapping. Defer
   until Outlook testing.

2. **Sub-person social UI in detail-page.** Data model supports
   `social/socialType` on sub-people; form doesn't expose them yet. Sub-
   people fall back to empty (no parent inheritance).

3. **`RECENT_PAGE_SIZE` bump 10 → ~50.** Currently 10 to exercise Load More
   on small phonebooks during testing. Bump to 50 once testing passes.

4. **Notes persistence.** Deferred until frontend Notes UI is finalized.

---

## Refactor opportunities (after testing passes)

These are NOT urgent. They reduce risk of bugs when we add features later
but should be done AFTER current behavior is validated:

1. **Single source of truth for syncable field list.** Currently hardcoded
   in 4 places (flattenPeopleForPush, fieldsToCheck array, gmailCreateContact
   params, gmailUpdateContact params). Should be one `SYNC_FIELDS` constant.

2. **Extract `mergeContactWithProvider()` as a pure function.** Currently
   the three-way merge lives inside `runTwoWaySync` and is Gmail-specific.
   Generalize before adding Outlook so the merge logic isn't duplicated.

3. **First-class `lastSyncedAt` field on contacts.** We're using
   `syncSource.updatedAt` as the sync baseline — works but non-obvious.
   A dedicated column would make merge code clearer.

4. **JSX cleanup in `app.jsx`.** The nav line is one massive >200-char
   line. Splitting into `<UserMenu>` / `<UserAvatar>` components would
   be more readable. No functional change.

---

## Test plan for sync slice 1

Before declaring this slice complete, walk through:

1. **Field coverage round-trip.** Edit a contact in CRM (set address,
   birthday, social URL with type) → click Sync Now → verify the values
   appear in Google Contacts. Edit in Google → wait for pull or click
   Sync Now → verify values land in CRM.

2. **Deletion semantics.** Clear a field on one side → sync → field
   clears on the other side. Edit a different field on one side, clear
   a field on the other → sync → both changes apply (the merge is
   field-by-field).

3. **Conflict on the same field.** Edit the same field on both sides
   without syncing in between, then sync. The more recently saved record
   should win for that field.

4. **Sub-people independence.** Create a multi-person household, edit
   a sub-person's address (different from primary's) → sync → only that
   sub-person's record gets the change in Google.

5. **Dismissed cross-device.** Dismiss a contact on browser A. Open the
   CRM in browser B (same agent, incognito or different machine). The
   dismissal should be visible — contact is filtered out of B's sync
   column without B ever having dismissed it.

6. **Logout / re-login consent.** Logout from the avatar menu, then
   sign in again. Google should NOT show the consent screen with all
   the scope checkboxes. (First-time grants still show consent. After
   that, `prompt: select_account` should skip the checkboxes.)

7. **Animations.** Drop a sync card to a kanban column → save → click
   trash → confirm Yes (no "delete from Google") → kanban card flies
   back to sync rail. Tab between List and Sync views → no spurious
   re-animations on cards already seen.

---

## Open questions / decisions logged

- **Per-field timestamps vs record-level:** chose record-level. Industry
  standard for CRMs (Salesforce, HubSpot, Follow Up Boss all use this).
  Per-field timestamps add storage cost without solving real problems
  for two-way sync (the ancestor IS the field-level signal).

- **Logout = pause vs revoke:** chose pause. Revoke would force re-consent
  every login, which is poor UX. Real revoke flow is via Google account
  settings.

- **Sync Now manual button:** added so users have an explicit refresh path.
  Auto-pull every 14 min covers ambient freshness; the button covers "I
  just made a change in Google, want it now" cases.

- **Slide-in animation only for unseen cards:** prevents distracting
  re-animation on every tab-flip back to Sync view. Tracked via parent-
  level `seenSyncIdsRef` and `seenDismissedIdsRef` that survive SyncBoard
  remounts.

- **Sub-people no parent-fallback at push time:** detail-page exposes a
  full editable form for each sub-person, so they're meant to have their
  own values. An empty sub-person field stays empty after push.

---

## How a fresh chat should orient

1. Read this file (`SESSION_HANDOFF.md`)
2. Read `CLAUDE.md` for stack + conventions
3. Read `SYNC_HELP_NOTES.md` for the canonical sync semantics
4. Skim `db/migrations/` for schema, `api/src/routes/` for endpoints
5. Skim `js/contacts-page.jsx` `runTwoWaySync` for the merge logic
6. Skim `js/gmail.js` for the provider mapping (and `js/outlook.js` —
   not yet expanded to match Gmail's field set)

The codebase is the source of truth. This doc is the map.
