# Velocity CRM — Backend API Requirements
## Contact Results (List View): bulk actions, delete, filters

> Derived directly from the app's API client (`crm/app/src/api/client.ts`, `window.vApi`),
> so the paths and field names below are exactly what the frontend sends/expects.
> All requests go to the **CRM API** (the `VITE_API_TARGET` service). List endpoints
> return the Fastify shape **`{ data: [...], total }`**.

---

## 1) Reads

### `GET /contacts?from&to&search&status` → `{ data: ApiContact[], total }`

`ApiContact` fields the Contact Results UI uses:

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `name` | string | |
| `displayAs` | `'person' \| 'company'` | |
| `status` | string | `''` = no status |
| `source` | string \| null | |
| `types` | string[] | |
| `tagLabels` | string[] | UI reads this as `tags` |
| `groupLabels` | string[] | UI reads this as `groups` |
| `email`, `phone1`, `phone1Type`, `phone2`, `company`, `title`, `address`, `city`, `state`, `zip`, `country`, `addedDate`, `lastContact`, `birthday` | | standard contact fields |
| `syncId`, `resourceName` | string \| null | provider linkage (synced contacts) |

### `GET /people` → `{ data: ApiPerson[] }`

Sub-records of multi-person ("group") contacts. The UI stitches them to contacts by
`contactId`, sorted by `sortOrder` (Primary first). A contact with more than one person
is a "group".

| Field | Type | Notes |
|---|---|---|
| `id`, `contactId` | string | |
| `name` | string | |
| `role` | string | `'Primary'` for the head of the group |
| `sortOrder` | int | Primary = lowest |
| `email`, `phone1`, `phone1Type` | | |
| `syncId`, `resourceName` | string \| null | |

### `GET /contacts/:id` → single `ApiContact`
(People still come from `GET /people`.)

### `GET /contacts/lookup/sources` → `Array<{ key: string, name: string }>`
Options for the **Source** filter dropdown.

---

## 2) Mutations (what the bulk toolbar + delete flows call)

### `PATCH /contacts/:id` — partial update
The bulk actions each send **one field at a time**:

| Action | Request body | Notes |
|---|---|---|
| Status (bulk + inline) | `{ status: string }` | `''` clears the status |
| Type (Append / Replace) | `{ types: string[] }` | the full new array |
| Tags (Append / Replace) | `{ tagLabels: string[] }` | **tags go over the wire as `tagLabels`** |
| Source (inline) | `{ source: string }` | |

> Append vs. Replace is computed **client-side** — the backend just persists the final
> `types` / `tagLabels` array it receives. Returns the updated contact.

### `DELETE /contacts/:id`
Soft-delete the whole contact. Used by single-row delete, group "Delete Group," and bulk
delete (called once per selected id).

### `PATCH /people/:id` — partial person update
Transfer-Primary sends `{ role: 'Primary', sortOrder: 0 }` (promote the new primary).

### `DELETE /people/:id`
Remove a sub-person from a group (a secondary delete, or the demoted old primary after a
transfer).

### `POST /contacts/bulk/status` `{ contactIds: string[], status: string }` — *optional*
A bulk-status endpoint exists in the client (`bulkUpdateStatus`), but the current toolbar
uses per-contact `PATCH /contacts/:id`. Implement only as an optimization if desired.

---

## 3) Data-model implications

- **contacts:** `status` (text), `source` (text), `types` (text[] or join table),
  `tagLabels` / `groupLabels` (arrays or join tables), `displayAs` (`person` | `company`),
  the standard contact fields, `syncId` / `resourceName`, and a soft-delete column
  (`deletedAt`).
- **people:** `contactId` (FK), `role` (text, incl. `Primary`), `sortOrder` (int),
  `name` / `email` / `phone1` / `phone1Type`, `syncId` / `resourceName`.

---

## 4) Conventions

- **List responses:** `{ data: [...], total }` (the client also tolerates `{ items }`).
- **Empty → null:** empty strings for `email`, `phone1`, `phone2`, `addedDate`,
  `lastContact`, `birthday` are sent as `null`.
- **Status sentinel:** the frontend `'None'` is sent as `''` (empty string).
- **Auth:** dev = headers; prod = JWT (existing setup).

---

*If any of these already exist on `develop`, no action is needed — this is the full set of
calls the Contact Results UI makes.*
