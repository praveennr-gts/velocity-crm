# Real Estate CRM — Project Context

## ⚠ Session continuity
Most recent work is captured in **`SESSION_HANDOFF.md`** at the project root.
Read that first if picking up an in-progress conversation. The canonical sync
semantics live in **`docs/SYNC_HELP_NOTES.md`**.

## Project structure (top-level)
The project root is partitioned into **logical applications** so each can be
deployed independently when the time comes. Per-folder READMEs explain scope.

```
crm/        ← Velocity CRM application (frontend + API + DB) — owned by this project
website/    ← Simulated public website pages (development only)
portfolio/  ← Portfolio service (saved searches, alerts) — scoping
listings/   ← MLS listings read-only consumer — scoping
docs/       ← Out-of-band documentation, project plans, handoff PDFs
```

## Stack — Frontend (browser, no build step)
- React 18.2.0 + ReactDOM via CDN
- Babel standalone 7.23.9 for in-browser JSX transformation
- Google Fonts: Open Sans (300–800)
- Pure inline CSS — no framework, no external stylesheet

## Stack — Backend
- Postgres 16 (multi-tenant org/agent scoping, soft-deletes, audit log)
- Drizzle ORM on Fastify API service, run in Docker
- Schema in `crm/db/migrations/`, mirrored in `crm/api/src/db/schema.ts`
- Routes in `crm/api/src/routes/` — REST CRUD + `/dismissed` for sync blocklist
- Frontend talks to API via `crm/js/api-client.js` (`window.vApi`)
- Dev-mode auth = headers; production path = JWT (stubbed)

## Files (CRM)
| File | Purpose |
|------|---------|
| `crm/velocity_crm.html` | Main app shell — loads React/Babel, mounts `<App/>` from `crm/js/app.jsx` |
| `crm/js/contacts-page.jsx` | Contacts page — list/grid/kanban/sync views, sync orchestration |
| `crm/js/sync-board.jsx` | Two-column sync UI (Synced cards ↔ Contacts) |
| `crm/js/contact-form.jsx` | Add/edit contact modal incl. multi-person (`people[]`) handling |
| `crm/js/email-provider.js` | Provider abstraction (gmail / outlook / dev mock) |
| `crm/js/gmail.js`, `crm/js/outlook.js` | Real provider integrations |
| `crm/js/app.jsx` | Root — global state, routing |
| `crm/agents.html` | Agent management page |

## velocity_crm.html — Component Map
- `Ic` — SVG icon component (feather-style icons)
- `ActIc` — Activity type icon
- `StatusFilter` / `StatusCell` — contact status filter and inline cell editor
- `GroupIconBtn` — group assignment button with dropdown
- `PflioBadge` — portfolio type badge
- `ListingsTab` — listings panel inside contact detail panel
- `FRow` — form row wrapper for the detail panel
- `Toast` — transient success notification (auto-dismisses at 2.5s)
- `ContactsPage` — main page: table, kanban, grid views + filters
- `App` — root, holds global state and routing between pages

## CSS conventions
- All styles are embedded in `<style>` tags, minified on single lines
- Primary brand color: `#5a52e0` (indigo)
- Dark nav background: `#0f1720`
- Page toolbar background: `#2a3444`
- Shared button classes: `.btn-ghost`, `.btn-icon`, `.tbtn`, `.vbtn`, `.pbtn`, `.aicon`
- These button classes are duplicated across `crm_v4.html` and `agents.html` — update both if changing shared styles

## Key design patterns
- Dropdowns use local `useState` open/close + absolute positioning
- Inline cell editing: click to open a positioned dropdown, blur/select to close
- Most app state is in-memory React state. `localStorage` is used for `syncDismissed` (dismissed sync ids), and a few user prefs.
- Icon sizes default to 15px; pass `size` prop to override
- Kanban drag-and-drop is implemented with native HTML5 drag events

## Contact sync — model & gotchas

The sync flow has caused a lot of confusion during debugging. Read this before touching it.

### Data model
- A CRM contact (`contacts[]` entry) can be standalone OR have `people[]` sub-records (multi-person contacts, e.g. spouses sharing a household).
- Provider linkage fields exist BOTH on the top-level contact AND on each sub-person:
  - `syncId` — the provider's contact id (e.g. Gmail `people/c12345`)
  - `resourceName` — Google People API resource name (`people/...`)
  - `syncSource` — original provider record snapshot
- Dedup must check ALL of: `syncId`, `resourceName`, `email`, `phone1`, `phone2`, walking sub-people too.

### Sync states
- **`syncList`** (in-memory) — visible cards in the Synced column. Filtered subset of `allSyncRef.current`.
- **`allSyncRef.current`** — full pulled batch from provider, before display filtering.
- **`syncDismissed`** (localStorage) — set of provider ids the user has imported or explicitly dismissed. Persists across reloads.
- **Auto-pull** — periodic `doSyncContacts()` while tab is visible (~14 min interval). `lastPulledRef` guards the interval.
- **Auto-push** — debounced push of CRM changes back to the provider. Runs `flattenPeopleForPush` so sub-people get their own provider records.

### Debug hooks
`ContactsPage` exposes `window.__contacts` (live React state) and `window.__syncList` (returns `contactsRef.current`) for console inspection. There is also `[doSyncContacts] CALLED` and `[syncList changed]` logging — leave these in until sync is fully stable.

### Auth-failure mode
If you see `withResourceName: 0` after imports, auto-push to the provider is silently failing (look for "Not authenticated with Gmail" errors in console). The contacts persist locally in CRM but never reach the provider. This is a real bug, not a sync-loop bug.
