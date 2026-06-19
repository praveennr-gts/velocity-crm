# URL State Convention (Project Standard)

**Status:** adopted — applies to all list/index screens in `velocity-nextjs/`.

## Principle

**The URL is the source of truth for list-screen state.** This matches how the
leading CRMs (Salesforce, HubSpot, Pipedrive, Zoho) and modern apps (Linear,
Notion) work, and it's the production-ready bar — not polish:

- **Refresh-safe** — reloading keeps the exact view (the original bug: Grid
  reverted to List on refresh).
- **Shareable / bookmarkable** — "the Hot buyers pipeline" is a paste-able link.
- **Deep links** from emails, dashboards, and notifications land in the right state.
- **Back/forward correct**, and support/analytics see meaningful URLs.

## The rule

| Concern | Where it lives | Example |
|---|---|---|
| Page / section | **Path segment** (route) | `/contacts`, `/marketing/social` |
| Record identity | **Path segment** | `/contacts/:id` |
| List state (view, filters, search, sort, page) | **Query params** | `/contacts?view=grid&status=Hot&sort=name&page=2` |

Do **not** use a path segment for the view (e.g. `/contacts/grid`) — the slot is
taken by `/contacts/:id`, so `grid` would be read as a contact id.

## Param naming (Contacts — the reference implementation)

| Param | Meaning | Default (omitted from URL) |
|---|---|---|
| `view` | list / grid / pipeline / sync | `list` |
| `q` | search text | empty |
| `status`, `type`, `tags`, `source` | multi-select filters, comma-joined (`status=Hot,Warm`) | empty |
| `sort` | sort column | `name` |
| `dir` | `asc` / `desc` | `asc` |
| `page` | 1-based page | `1` |

**Defaults are dropped from the URL** so links stay clean (a bare `/contacts`
is List, name-asc, page 1, no filters).

## How to implement it

Use the shared hook **`velocity-nextjs/lib/useUrlState.ts`**:

```ts
const { sp, update } = useUrlState();
// read (derive — the URL is the source of truth, no useState mirror):
const view = (sp.get('view') as ViewKey) || 'list';
const statusFilter = sp.get('status')?.split(',').filter(Boolean) ?? [];
// write (one merged, history-safe call; pass a default to drop the param):
const setView = (v) => update({ view: v === 'list' ? null : v });
const setStatusFilter = (v) => update({ status: v, page: null }); // also reset page
```

Guidelines:
- **Derive from the URL; don't keep a `useState` mirror** (avoids sync loops).
- **One `update()` per user action.** Fold coupled changes (e.g. "filter change
  resets page") into the *same* call — sequential `update()` calls race because
  each reads the pre-update params.
- **`replace` by default** (the hook does this) so typing in search or toggling a
  filter doesn't flood the history stack. Pass `{ replace: false }` for a change
  you genuinely want as its own back-button entry.
- **Memoize multi-value arrays on the raw string** (`useMemo(... , [statusStr])`)
  so derived arrays keep a stable identity and downstream `useMemo`s don't
  recompute every render.
- Multi-value filters are **comma-joined**; values with literal commas aren't
  supported (switch to repeated params if that ever becomes a real case).

## Ephemeral state stays in React

Selection (checkboxes), open modals, dropdown open/close, and other transient UI
state are **not** URL state — keep them in `useState`. Only persist what a user
would expect to survive a refresh or want in a shared link.

## Applying to other screens

New list screens (Marketing, future Listings, etc.) follow the same pattern:
routes for pages/records, `useUrlState` for view/filters/search/sort/page, same
param names where they apply.
