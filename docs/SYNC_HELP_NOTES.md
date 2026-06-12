# Contact Sync — How It Should Work (canonical spec)

Plain-language outline of the **intended** contact-sync behavior. Use it as the
testing checklist: if the app doesn't match an item, that's a bug or a
to-build. Once it's solid we'll distill a user-facing version into the Connect
Provider modal ("How Sync Works").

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
- ☑️ **Decided:** a contact **deleted in the provider** (externally) does **not** delete the CRM contact — the CRM contact stays and is **flagged** "removed at provider" on next sync. 🔨 *(flagging to build)*

## 10. Multi-person contacts (households)
- ✅ A CRM contact can hold **multiple people** (`people[]`, e.g. spouses); each carries its own provider link (resource id), preserved on merge.
- ✅ Sub-people now **persist** to the DB (`/people`) on import and merge, with their `resourceName`; sub-person **edits** push to the provider, and sub-person **deletes** (with "also delete from provider") remove the provider record. (CRM persistence verified against Postgres; the provider round-trips await live-Gmail verification.)

---

## Build status
**Done (ready to test, Gmail):**
1. ✅ **Velocity → Provider create** — auto-push new CRM contacts; link saved back (§5).
2. ✅ **CRM → Provider edit push** — name/phone/email/company; never status/score/tags (§6).
3. ✅ **Provider → CRM edit pull for imported contacts** — most-recent-wins on sync (§6).
4. ✅ **Match on secondary phone + sub-people phones** (§3).
5. ✅ **Merge keeps the provider link** on the merged sub-person (§7).

6. ✅ **Import persistence + per-sub-person sync** (§5/§10) — imports + merges now persist to the CRM DB (fixing the disappear-on-reload bug), carrying the provider link; sub-people persist with their own `resourceName`, edits push, deletes remove the provider record. (CRM persistence verified; provider calls await live Gmail.)

**Still blocked on infrastructure (NOT done):**
7. 🔨 **"Removed at provider" flag** (§9) — reliable detection of an externally-deleted provider record needs **incremental sync (People API `syncToken`)**, which reports deletions; a single 100-contact page can't tell "deleted" from "not on this page," so building it now would false-flag contacts. This belongs with the backend sync engine (see `SYNC_BACKEND_HANDOFF.md`).

**Known remaining display nuance:** after import the contact is safely in the DB (shows in List / Grid / Active Clients), but the **Sync view's status columns** still source from the current session's imports, so they don't re-show imported contacts after a reload. Data is no longer lost; only that one view is session-scoped. Re-sourcing those columns from the DB is a small follow-on.

**External dependency:** outbound create/edit (items 1, 2) need the Google OAuth app to have **Contacts write scope**. If a push returns `403`, that's a Google Cloud Console consent change (not a code issue).

## Decisions (resolved)
- ☑️ Outbound push is **automatic**; inbound is **review-then-import** (Direction principle).
- ☑️ Conflict rule = **most-recent-change-wins** (§6).
- ☑️ CRM-only fields never pushed = **status / score / tags** (§6).
- ☑️ Merged sub-people **stay linked** for sync (§7).
- ☑️ Provider-side delete → **flag, not delete** the CRM contact (§9).
