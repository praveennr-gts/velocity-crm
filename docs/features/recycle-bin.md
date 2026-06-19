# Recycle Bin (soft-deleted contacts) — Design & Backend Handoff (for Jeya)

**Status (2026-06-19): ✅ Backend complete — deployed to staging.**
All five endpoints are live (`GET /contacts/trash`, `POST /contacts/:id/restore`,
`DELETE /contacts/:id/permanent`, `POST /people/:id/restore`,
`DELETE /people/:id/permanent`). The 30-day auto-purge cron is running.
`contacts.deleted_source` column added (migration 0031). Soft-delete now logs a
server-side `Task/Deleted` activity; restore logs `Task/Restored`.

Frontend was already wired to this contract — the bin is fully operational on staging.
The 7 previously-deleted test contacts (including "DDDD") are now restorable via the UI.

---

## Behavior (product decisions, locked with Mike 2026-06-18)

- **Everything CRM-deleted goes to the bin.** Row delete, multiselect delete, and
  the "Deleted in Google → Delete" action all soft-delete → recoverable.
  (A contact you *Keep* from the Deleted-in-Google filter was never deleted, so it
  does NOT enter the bin — see `docs/SYNC_HELP_NOTES.md`.)
- **Retention: 30 days, then auto-purge** (matches Google Contacts / Outlook /
  Pipedrive). Needs a backend scheduled job (below) — until it exists, items stay
  until manually purged.
- **Binned = frozen, out of sync.** Because `getContacts` filters
  `isNull(deleted_at)`, the sync's CRM set (`fetchAllCrmContacts`) already excludes
  binned contacts — they're never pushed, pulled, re-linked, re-created, or
  §9 delete-flagged. A synced contact that's deleted is also added to the
  **Dismissed** blocklist so Google can't re-import it.
- **Restore re-joins sync.** Restoring clears `deleted_at` AND removes the contact
  from the Dismissed blocklist (by `resourceName`, if it has one) so it syncs
  cleanly again instead of being filtered back out.
- **Bin contacts are inert in the UI** — only Restore / Delete-forever. Not
  editable, not clickable into the editable detail, no quick actions.

---

## Backend work (Jeya)

### 1. `GET /contacts/trash`
List the agent's soft-deleted contacts (`deleted_at IS NOT NULL`), multi-tenant
scoped exactly like `GET /contacts`. Return the same contact shape as the list
endpoint **plus `deletedAt`** (so the UI can show "Deleted 3 days ago" and sort by
it). Newest-deleted first. Include `people` sub-records as usual.

- Suggested query params mirror `/contacts`: `from` / `to` for paging.
- Response: `{ items: Contact[], total: number }`.

### 2. `POST /contacts/:id/restore`
Clear `deleted_at` (and the row's `people.deleted_at` / `contact_notes.deleted_at`
that were set in the same soft-delete, so the contact comes back whole). Then
**remove it from the dismissed blocklist** by its `resourceName` (if present) so a
previously-synced contact re-enters sync instead of being re-filtered. Returns the
restored contact. 404 if the id isn't a soft-deleted row for this agent.

### 3. `DELETE /contacts/:id/permanent`
**Hard delete** — remove the contact row (and its `people` / `contact_notes`)
permanently. Only valid on an already-soft-deleted row (guard: require
`deleted_at IS NOT NULL`) so a live contact can't be hard-deleted by mistake.
Multi-tenant scoped. Idempotent (already-gone → 200/204).

### 4. Auto-purge cron (30 days)
A scheduled job (daily is fine) that hard-deletes contacts whose `deleted_at` is
older than **30 days**. Same cascade as #3. Make the window a config constant so
it's easy to change. Log how many were purged.

---

## Frontend (built — consumes the above)

- `vApi.getTrash()` / `vApi.restoreContact(id)` / `vApi.permanentDeleteContact(id)`
  in `lib/crm/client.ts` (to this contract). `retry:false` on the trash query so a
  missing endpoint reads as "empty bin" rather than an error.
- A **Recycle Bin** lens on the Contacts page (same mechanism as the
  "Deleted in Google" filter): a bin-icon toolbar button (provider-neutral) that
  shows binned contacts in the List/Grid layout with **Restore** (undo-arrow icon)
  and **Delete forever** (trash-X, behind a confirm) — per-row and bulk. Rows show
  avatar / name / email / "Deleted N days ago" and are NOT clickable into edit.
- Excludes nothing new from sync (already excluded via `isNull(deleted_at)`).

### Delete-modal copy (recycle-bin aware)
All delete confirmations were reworded away from "Permanently Delete …" since a
delete now goes to the bin (recoverable 30 days):
- `DeleteContactModal` (single / group-member / whole-group / transfer-primary)
  → "Move … to the Recycle Bin?" + "restore for 30 days, then permanently deleted".
- `DeleteContactsModal` (**bulk** select-and-delete) → same treatment.
- The "Also Delete in {provider}" tip clarifies the contact always goes to the
  CRM bin; the checkbox governs the **provider** side only (checked = delete in
  the provider too; unchecked = kept in the provider, only Dismissed).
- NOT changed — `SyncBoard`'s "Delete from {provider}" is a real provider-side
  hard delete from the Synced rail ("This Cannot Be Undone"), not a CRM bin move.

### Related fix — "Created" date in Last Action
Binned/synced contacts were showing "— Created" with no date. `contactFromApi`
mapped `created` from `addedDate` only (null for synced/imported contacts); it now
falls back to the row's `createdAt` (always set, sliced to `YYYY-MM-DD`). The bin's
**Auto Delete** column likewise derives from `deletedAt + 30 days`, so once
`GET /contacts/trash` returns real `deletedAt`/`deletedSource`, both columns
populate from server truth.

## UNIFIED model (decided 2026-06-18) — provider-deletes go to the bin too

Product decision: there is **one** "deleted contacts" place — the Recycle Bin. A
contact deleted **in the provider** (Google) is treated like any other delete:

- When sync detects a provider-side delete (via the **explicit syncToken delta** —
  Google returns the contact with `metadata.deleted === true`; see
  `docs/features/sync-backend.md` §3b), **soft-delete that CRM contact** (set `deleted_at`)
  with **`deleted_source = 'provider'`** and add it to the **dismissed** blocklist
  (so it can't immediately re-import). It then appears in the bin like any delete.
- This replaces the old "keep it live with a `providerRemovedAt` badge + a separate
  'Deleted in Google' view" model — that whole surface is retired in the frontend.
- The frontend shows a **modal on sync** — "N contacts were deleted in Google —
  View in Recycle Bin" — driven by the count of provider-deletes the sync reports.

### What this means for the endpoints
- **`GET /contacts/trash`** must return, per row: the column data the table shows
  (`name, email, phone1, status, types, source`), **`deletedAt`**, and
  **`deletedSource`** (`'crm' | 'provider'`). The UI shows the **Google glyph on
  Restore** when `deletedSource === 'provider'`, and computes the **Auto Delete**
  date as `deletedAt + 30 days`.
- **`POST /contacts/:id/restore`** — for a `provider`-sourced row, also remove it
  from the **dismissed** blocklist (by `resourceName`) so it rejoins sync. (For a
  `crm` row, same as before.)
- **Schema:** add `contacts.deleted_source text` (null/'crm'/'provider'); set it on
  the soft-delete. Sub-people inherit via their parent.
- **Detection ownership:** the provider-delete signal is the incremental syncToken
  delta (§3b). Whoever runs that (client passing the stored token to People API, or
  a server job) flips the soft-delete + `deleted_source='provider'`.

## Sub-people (group members) in the bin

Deleting one member of a multi-person/group contact soft-deletes a `people` row
(the parent contact and other members stay). Those deleted members are recoverable
too, in the same bin:
- `GET /contacts/trash` returns soft-deleted **people** alongside contacts, each
  carrying `parentId` + parent name. The UI shows them as a normal row labelled
  "from <Group>" and a `kind: 'person'` marker.
- `POST /people/:id/restore` — clears `people.deleted_at`, re-attaching to the
  (still-present) parent contact. Fails gracefully if the parent was purged.
- `DELETE /people/:id/permanent` — hard-delete the person.
- Frontend already routes Restore/Delete by kind (person → person endpoints,
  contact → contact endpoints) and records sub-person deletes into the local
  preview so the flow is testable now.

## Open / future
- Optional **read-only detail preview** for a binned contact (banner "Restore to
  edit", actions disabled) — deferred; row info is enough to decide for v1.
- Per-agent vs org-wide bin — currently per-agent (matches the rest of the scoping).

> Cross-ref: `docs/features/sync-backend.md` (dismissed blocklist, sync model) and
> `docs/product/sync-help.md` (canonical delete semantics).
