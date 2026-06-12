# Contact Sync — How It Should Work (canonical spec)

Plain-language outline of the **intended** contact-sync behavior. Use it as the
testing checklist: if the app doesn't match an item, that's a bug or a
to-build. Once it's solid we'll distill a user-facing version into the Connect
Provider modal ("How Sync Works").

> **Implementation target:** the live app is **`velocity-nextjs/`** (Next.js, deployed at `velocity.gabriels.net`). The Vite app (`crm/app`) was the prototype this was ported from. File references below are the Next.js app.

**Status legend:** ✅ built · 🔨 needs building · ☑️ decided (not yet built)

## Direction principle
The two directions are intentionally **not symmetric**:
- **Outbound — Velocity → provider: automatic.** The CRM is the source of truth, so every new or edited CRM contact mirrors to the connected provider immediately, no review step.
- **Inbound — provider → Velocity: review-then-import.** New provider contacts are **shown in the Synced rail** for you to import or dismiss — never auto-added to the CRM. (Edits to already-linked contacts do flow in on sync; see §6.)

---

## 1. Connecting
- ✅ Pick **Google** or **Microsoft 365** and authorize in a popup.
- ✅ The provider connection is **separate from your Velocity login** — logging out of Velocity does not disconnect the provider.
- ✅ Access tokens expire (~1 hr, and lapse overnight). Velocity re-authenticates silently when it can; if it can't, it asks you to reconnect.
- ✅ The avatar dot shows **only when actually connected** — a dead/unrestorable session clears it (no false "connected").

## 2. When sync runs
- ✅ One pull when you **open the Sync Contacts page** while connected.
- ✅ On demand via **Sync Now**.
- ✅ **No background or overnight syncing** — sync only happens while you're in the CRM.

## 3. How contacts match (dedup)
A pulled provider contact is treated as "already in Velocity" (hidden from the Synced rail) when it matches an existing CRM contact by **any** of:
- ✅ Provider **resource ID** (the Google/Outlook record id)
- ✅ **Email** (case-insensitive)
- ✅ **Phone** — primary **and secondary** phone.
- ✅ Matching also checks **sub-people** on multi-person contacts (their email, resource id, **and phones**).

## 4. Provider → Velocity (importing)
- ✅ Unmatched provider contacts appear in the **Synced rail**.
- ✅ Import a rail contact into a status column (New / Warm / Hot / Cold) — fast/bulk or detailed modes.
- ✅ An imported contact keeps a **link to its provider record** (resource id) and a **snapshot**, so it can be restored to the rail if later removed.
- ✅ Imported and dismissed contacts are **remembered** so they don't reappear in the rail.

## 5. Velocity → Provider (new contacts)
- ✅ A contact **created in Velocity** (not from sync) is **created in the connected provider** so both sides match; the provider's record id is saved back on the CRM contact (linked). **Gmail only** today (Outlook write not yet in the provider facade).
- ☑️ **Decided: automatic** — every new CRM contact pushes to the provider while connected, no opt-in.

## 6. Edits (keep both sides in sync)
- ✅ CRM edits (status, type, source, tags, name, people) save to the **Velocity database**.
- ✅ An edit to a **linked** contact in Velocity (name, phone, email, company, title, etc.) **pushes to the provider** record. Gmail only.
- ✅ An edit made in the **provider** pulls into the linked CRM contact on the next sync — including **already-imported** contacts — when the provider record is newer (most-recent-wins, compared on the provider's update time vs the CRM's).
- ☑️ **Decided: most-recent-change-wins** when both sides edited the same field between syncs.
- ☑️ **Decided: CRM-only fields never pushed** to the provider = **status, score, tags** (Velocity-internal); name / phone / email / company do push.

## 7. Merging
- ✅ Drag a rail card onto an existing CRM card to attach it as a **secondary person** (e.g. spouse); it leaves the rail.
- ✅ **Stay linked** — the merged person keeps its provider resource id + snapshot so future edits/deletes can sync.

## 8. Dismissing
- ✅ Dismiss a rail card to hide it **without importing**.
- ✅ Dismissed contacts move to a **Dismissed** list you can show and restore.
- ✅ Dismissals persist across reloads.

## 9. Deletes
- ✅ Deleting a contact **from the rail** ("Delete from Provider") removes it **from the provider** (irreversible) and from the rail.
- ✅ Deleting an **imported** contact in the CRM removes the Velocity copy and **flies its card back to the rail** — the provider record is untouched **unless** you also choose "delete from provider."
- ✅ **Velocity data is persistent** — a provider error never wipes your CRM contacts.
- ✅ A contact **deleted in the provider** (externally) does **not** delete the CRM contact — the CRM contact stays and is **flagged** "removed at provider" on the next incremental sync. The flag shows as a red badge on the contact header and is click-to-clear. *(Wired in the Next.js app; awaits a live-Gmail round-trip test.)*

## 10. Multi-person contacts (households)
- ✅ A CRM contact can hold **multiple people** (`people[]`, e.g. spouses); each carries its own provider link (resource id), preserved on merge.
- ✅ Sub-people now **persist** to the DB (`/people`) on import and merge, with their `resourceName`; sub-person **edits** push to the provider, and sub-person **deletes** (with "also delete from provider") remove the provider record. (CRM persistence verified against Postgres; the provider round-trips await live-Gmail verification.)

---

## Build status (velocity-nextjs)
Provider writes are **Gmail only** today.

**Done:**
1. ✅ **Matching / dedup** — provider resource id, email, phone1, **phone2**, and sub-people (§3).
2. ✅ **Import persistence** — imports + merges persist to the CRM DB with the provider link (`syncId`/`resourceName`/`syncSource`); sub-people persist with their own `resourceName` (§4/§10).
3. ✅ **Inbound edit pull** — linked/imported contacts refresh from the provider on sync, **most-recent-wins** (§6).
4. ✅ **Incremental pulls** — `syncToken` per agent/provider (migration `0017_contact_sync_tokens` + `/sync-tokens` route); on-open pulls fetch only changes since last sync.
5. ✅ **Server-side Dismissed list** — `/dismissed` route; dismissals persist across reloads/devices (§8).
6. ✅ **Outbound create / edit / delete** — new CRM contacts push to the provider; field edits push (name/phone/email/company/title — never status/score/tags); deletes honor "also delete from provider" for contacts **and** sub-people; the rail "Delete from Provider" removes the record (§5/§6/§9). *(Wired in the Next.js app; awaits a live-Gmail round-trip test.)*
7. ✅ **"Removed-at-provider" flag** (§9) — `gmailFetchContacts` now does a real incremental sync: it requests + sends the People API `syncToken` and surfaces deleted connections (`metadata.deleted`). On sync, each deleted resource is matched to its linked CRM contact (own record or a sub-person's) and the contact is flagged via `provider_removed_at` (migration `0018`), not deleted. A red "Removed at provider" badge shows on the contact header (click to clear). *(Wired; awaits a live-Gmail round-trip test — needs the 0018 migration deployed + a contact deleted in Google then re-synced.)*

**Still to build:**
8. 🔨 **Outlook (Microsoft 365) provider writes** — the provider facade is Gmail-only; Outlook `createContact`/`updateContact`/`deleteContact` aren't implemented, and the MS OAuth config has no Contacts scope. (Outlook contact deletions therefore aren't surfaced either.)

**Deploy dependency:** Google sign-in (and therefore sync) requires valid HTTPS — `velocity.gabriels.net` is **now confirmed served over HTTPS** (gate cleared). The origin is whitelisted in the Google Console **Authorized JavaScript origins**; the **Contacts write scope** must be granted (a push `403` = scope missing).

**Display nuance:** after import the contact is in the DB (List / Grid / Active Clients), but the **Sync view's status columns** are session-scoped and won't re-show imports after a reload — small follow-on (data is not lost).

## Decisions (resolved)
- ☑️ Outbound push is **automatic**; inbound is **review-then-import** (Direction principle).
- ☑️ Conflict rule = **most-recent-change-wins** (§6).
- ☑️ CRM-only fields never pushed = **status / score / tags** (§6).
- ☑️ Merged sub-people **stay linked** for sync (§7).
- ☑️ Provider-side delete → **flag, not delete** the CRM contact (§9).
