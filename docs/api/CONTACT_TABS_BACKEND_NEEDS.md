# Contact-detail tabs — backend changes needed to fully match the new design

> Companion to `docs/api/BACKEND_BRIEF.md`. Written during the frontend
> Tasks/Tags/Notes parity work (branch `alex/tasks-tags-notes`). That PR is
> **frontend-only**; this doc lists the backend work required to fully realize
> the design's remaining items so the backend team can pick them up later.
>
> Context: the legacy prototype showed these fields, but they were **client-side
> mocks** — the new backend never stored them. Implementing them is net-new, not
> a port. Each is currently **omitted** from the frontend tabs and gated here.

## Already supported — no backend work (confirmed)
For the record, two things considered during this work need **no** backend change
and are being wired on the frontend now:
- **Tag catalog** for the Tags tab's "Available" column → existing
  `GET /contacts/lookup/tags` (Fastify `crm/api/src/routes/contacts.ts:128`; .NET
  `ContactsController.cs:534`). Frontend adds a `vApi.getTags()` consumer only.
- **Note editing** → existing `PUT /contacts/:contactId/notes/:noteId` (Fastify
  `crm/api/src/routes/notes.ts:75`; .NET `ContactsController.cs:405`). Frontend
  adds a `vApi.updateNote()` consumer only.

---

## 1. Task `notes` (free-text per task)

- **Why:** legacy tasks had a notes/description field; the new Tasks tab can edit
  title + due only because the API exposes nothing else.
- **Owning service:** **.NET** (Tasks are .NET-owned — see BACKEND_BRIEF §4; routed
  `/dotnet-api/api/tasks`). The `tasks` row today is only
  `id, org_id, agent_id, contact_id, title, due_at, completed_at`
  (`dotnet-api/src/VelocityCRM.Data/Tasks/TaskRepository.cs:27`).
- **DB:** `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS notes text;`
  (numbered migration in `dotnet-api/src/VelocityCRM.Data/Migrations/`, `BEGIN/COMMIT`,
  insert into `schema_migrations`).
- **API:** add `notes` to the task model + `TaskRepository` INSERT/UPDATE + the
  create/update request DTO. Response is camelCase `notes`.
- **Frontend touch-point:** add `notes?: string | null` to `ApiTask`
  (`crm/app/src/api/client.ts:165`) and to `createTask`/`updateTask` bodies; add a
  notes field to the task edit form + show it on the row
  (`crm/app/src/pages/ContactDetail.tsx` `TasksTab`).

## 2. Task `priority` (normal / high)

- **Why:** legacy showed a colored status dot driven by priority (`#ef4444` high /
  `#f59e0b` normal). The new tab has no priority concept.
- **Owning service:** **.NET** (same as above).
- **DB:** `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal';`
  (values `normal` | `high`).
- **API:** add `priority` to the task model + repository + DTO; validate the enum.
- **Frontend touch-point:** `ApiTask.priority`; a priority toggle in the task edit
  form; a colored dot on the row.

## 3. Note `subject` (title separate from body)

- **Why:** legacy notes had a subject + body; the new tab stores `body` only
  (`createNote` posts `{body}`; `ApiContactNote` is `{id, body, createdAt}` —
  `crm/app/src/api/client.ts:183`).
- **Owning service:** **.NET** owns `contact_notes` (BACKEND_BRIEF §4); the Fastify
  `notes` routes read/write the same table, so update **both** create/update paths.
- **DB:** `ALTER TABLE contact_notes ADD COLUMN IF NOT EXISTS subject text;`
- **API:** accept `subject` in `POST /contacts/:id/notes` and
  `PUT /contacts/:id/notes/:noteId` (Fastify `crm/api/src/routes/notes.ts` + .NET
  `ContactsController.cs:397/405`); return `subject` on the note.
- **Frontend touch-point:** `ApiContactNote.subject`; a subject input in the note
  add/edit form; show subject as the card title above the body in `NotesTab`.

---

## Backend checklist (per BACKEND_BRIEF §5)
- [ ] Migrations wrapped in `BEGIN/COMMIT`, use `IF NOT EXISTS`, insert into `schema_migrations`.
- [ ] `contactId` stays `string?` (not `Guid?`) on any touched task/note endpoint.
- [ ] Response envelopes unchanged (`{items}`/`{data}`/object) so `unwrapList()` still works.
- [ ] No cross-service writes — Tasks/Notes columns added by the owning service only.
- [ ] After each lands, the corresponding frontend field above is wired in a follow-up PR.
