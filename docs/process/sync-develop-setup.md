# Getting Contact Sync Working on `develop` — handoff for Jeya

This PR brings `develop` the contact-sync feature set (plus the color-token /
nav polish). Sync is **frontend-orchestrated** today: the browser talks to the
provider via `window.emailProvider` (Google People API / MSAL) and persists
through `vApi` → the Fastify `/contacts` and `/people` routes. Use this doc to
stand it up and verify it.

> **Live app = `velocity-nextjs/`** (Next.js, deployed at `velocity.gabriels.net`). Sync was ported there from the Vite prototype (`crm/app`); the team added incremental `syncToken` pulls (migration `0017` + `/sync-tokens`) and a server-side Dismissed list, and outbound provider writes (create / edit / delete) are now wired (Gmail).
>
> **HTTPS — confirmed.** Google sign-in (GIS) requires a valid HTTPS context; `velocity.gabriels.net` is **now served over valid HTTPS** (confirmed), so the Connect-Google flow works there. The origin is whitelisted in the Google Console. Remaining auth gate: the **Contacts write scope** must be granted on the OAuth consent screen (a push `403` = scope missing).

> Deeper references: `docs/product/sync-help.md` (canonical spec + per-item build
> status + resolved decisions), `docs/features/sync-backend.md` (the sync-engine
> backend scope), `docs/process/sync-howto.md` (concise user/test outline / modal draft).

---

## 1. Prerequisites to make sync actually work

**Google OAuth (origins + scope)**
- `crm/app/public/oauth/config.js` already requests the read/write Contacts
  scope (`https://www.googleapis.com/auth/contacts`). No code change needed.
- In **Google Cloud Console** for the configured client ID, add `develop`'s URL
  to **Authorized JavaScript origins** (and redirect URIs if used). Google
  Identity Services won't initialize from an unregistered origin.
- Make sure the OAuth consent screen has the Contacts scope approved. If a write
  returns **HTTP 403 / "needs Contacts write access,"** the scope isn't granted
  for that account — fix it in the Console.
- Microsoft 365: inbound (read/import) only. Outbound write is **not** wired.

**Backend + database**
- > **Note:** `crm/` (Vite prototype, `:5174`) is the legacy setup. The live app
  > is `velocity-nextjs/` on the Linux server — use the deploy script, not docker compose.
- Bring up the legacy stack from `crm/`: `docker compose up -d` (Postgres, Redis, API,
  portfolio-api). The Vite frontend container is `velocity-app` (`:5174`).
- The sync link columns — `sync_id`, `resource_name`, `sync_source` on
  `contacts`, and `resource_name` on `people` — exist since migration `0001`.
  No new migration; just ensure migrations are applied to develop's DB.
- The `/contacts` (POST/PATCH/DELETE) and `/people` (POST/PATCH/DELETE) routes
  already validate + persist those fields.

**Frontend**
- Ensure `velocity-app` points at develop's API base, then load the app.

---

## 2. Verify sync end-to-end

1. Avatar menu → **connect Google** (orbit spins on connect).
2. **Contacts → Sync Contacts** — your Google contacts populate the Synced rail,
   de-duped against existing CRM contacts.
3. **Import** a contact into a status column → **reload** → it's still in
   List / Grid / Active Clients = persisted (the disappear-on-reload fix).
4. **Add** a new CRM contact → confirm it appears in Google Contacts (outbound create).
5. **Edit** its name/phone in Velocity → confirm the change in Google (edit push).
6. **Edit** it in Google, then **Sync Now** → the CRM copy updates (most-recent-wins).
7. **Merge** a rail card onto a contact → it becomes a household member, persisted.
8. **Delete** a contact with "also delete from provider" checked → gone from Google.
9. Watch the console for `[sync] …` logs and any `403`.

---

## 3. Known gaps (intentionally not done)

- **Outbound is Gmail only** — Outlook create/edit/delete to the provider isn't wired.
- **"Removed at provider" flag** (spec §9) — flagging a CRM contact whose provider
  record was deleted externally needs incremental sync (People API `syncToken`,
  which reports deletions). A single 100-contact page can't distinguish "deleted"
  from "not on this page." Belongs with the backend sync engine.
- **Sync view status columns after reload** are session-scoped (they show the
  current session's imports). Data is persisted to the DB regardless; re-sourcing
  those columns from the DB is a small follow-on.

---

## 4. Matching, conflicts & deletes (quick reference)

- **Match / de-dupe:** a pulled provider contact is hidden from the rail if it
  matches an existing CRM contact (or sub-person) by provider record ID, email,
  primary phone, **or** secondary phone. Record ID is exact; email/phone are
  heuristics, so contacts sharing a phone/email can over-match.
- **Conflict:** most-recent-change-wins (provider `updateTime` vs CRM `updatedAt`).
- **CRM-only fields (never pushed):** status, score, tags.
- **Deletes:** rail-card delete removes the provider record; CRM delete offers
  "also delete from provider"; Velocity data is persistent and never wiped by a
  sync error.
