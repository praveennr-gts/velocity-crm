# Contact-detail tabs — backend changes needed to fully match the new design

> Companion to `docs/api/BACKEND_BRIEF.md`. Written during the
> Tasks/Tags/Notes parity work (branch `alex/tasks-tags-notes`). That PR is mostly
> frontend, plus **one backend change** — task `message` (§1, now implemented). This
> doc lists the remaining backend work to fully realize the design's deferred items
> so the backend team can pick them up later.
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

> **Task add/edit modal:** the Tasks tab (and the ⚡ Task quick-action on the
> contacts list / contact-detail hero) open the **shared Actions → Task modal**
> (`crm/app/src/components/modals/ActivityModal.tsx`, `action="task"`) — the same
> modal Call/Tour/Meeting/Text use, for consistency. Its Task fields map to the
> tasks API: Subject → `title`, Date+Time → `dueAt`, New/Completed → `completedAt`
> (all already supported), Message → `message` (now persisted — see §1, implemented
> in this PR).

## 1. Task `message` — ✅ IMPLEMENTED (this PR)

- **Why:** the Task modal has a Message field; the Tasks tab sent it but it wasn't
  persisted, so the Tasks table's "Message" column always rendered blank.
- **Owning service:** **.NET** (Tasks are .NET-owned — see BACKEND_BRIEF §4; routed
  `/dotnet-api/api/tasks`).
- **DB:** `dotnet-api/src/VelocityCRM.Data/Migrations/0028_tasks_message.sql` —
  `ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS message text;` (idempotent,
  `BEGIN/COMMIT`, self-registers in `schema_migrations`).
- **API:** `message` added to `CrmTask` model, `CreateTaskRequest`/`UpdateTaskRequest`
  DTOs, `TaskRepository` INSERT/UPDATE (List/Get use `SELECT *`; Dapper
  `MatchNamesWithUnderscores` maps `message`→`Message`), and `TasksController`
  Create/Update. Response is camelCase `message`.
- **Frontend touch-point:** already wired — `ApiTask.message` + `createTask`/`updateTask`
  send it; the table's "Message" column reads it. No further frontend change.
- **Deploy note:** the column lands when migration `0028` runs on each environment's
  Postgres and the updated .NET API is deployed. Until staging is redeployed, the
  Message column there stays blank.

## 2. Note `subject` (title separate from body)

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
