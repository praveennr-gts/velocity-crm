# Contact De-duplication — feature spec + backend ask

**Owner (frontend):** Mike's Claude · **Status:** frontend detection/UI in progress (`mike/contact-dedup`); backend merge endpoint requested.

## What it does

Surfaces likely-duplicate contacts in the CRM and lets the agent merge them — the same idea as Google Contacts' "Merge & fix." Two parts:

1. **Detection (frontend, done):** `lib/crm/dedup.ts` `findDuplicateGroups()` groups contacts that share a normalized **email** or **phone** (high confidence), or the same **name + company** (low confidence). Pure client-side over the loaded contact set; reuses the same `normPhone` rule as the sync so dedup and provider-matching agree.
2. **Review + merge (frontend UI):** a modal lists each duplicate group, the agent picks the **survivor** and confirms a merge.

Executing the merge is the one part that needs the backend.

---

## Backend ask — `POST /api/contacts/:id/merge`

Merge one or more duplicate contacts **into** a survivor contact (`:id`), then soft-delete the dupes.

**Request**
```
POST /api/contacts/{survivorId}/merge
{
  "mergeIds": ["<dupeId1>", "<dupeId2>", ...],   // contacts to fold into survivorId
  "fields": {                                     // resolved winning values to SET on the survivor
    "email": "jcarter@gmail.com",
    "phone1": "(415) 555-0101",
    "company": "Carter Realty",
    "title": "Owner",
    "status": "Warm",
    "source": "Zillow",
    "types": ["Buyer", "Investor"],              // unioned across the group
    "tags":  ["VIP"]                              // unioned across the group
    // ...only the fields the agent resolved; omit to leave the survivor's value
  }
}
```
- `survivorId` and `mergeIds` are contact ids (string, not Guid — consistent with the rest of the contacts API).
- `mergeIds` must not include `survivorId`; all must belong to the caller's org/agent scope.
- **`fields` carries the agent's per-field merge choices** from the comparison UI — the frontend resolves which value wins each field (and unions tags/types), so the backend just **sets `fields` on the survivor**. No "fill blanks" logic needed server-side; the frontend already did the field-level resolution.

**What it should do (one transaction)**
1. **Reassign child records** from each `mergeId` to `survivorId`:
   - `activities.contact_id` → survivor
   - `contact_notes` (.NET-owned) → survivor
   - `deals`/`tasks` if linked by contact (.NET-owned)
   - `people` (sub-persons / household members) → survivor
2. **Apply `fields` to the survivor** (set exactly what the frontend sends; ignore omitted fields). Field names match the contacts API mapping (`tags`→`tagLabels`, etc.).
3. **Remove the merged dupes — but NOT into the Recycle Bin.** Soft-delete them (`deleted_at` set) for referential integrity + audit, but tag them `deleted_source = 'merge'` and **exclude `deleted_source = 'merge'` from `GET /contacts/trash`**. Merged records are *absorbed* into the survivor, not user-restorable as standalone contacts — this matches Salesforce / HubSpot / Zoho / Google "Merge & fix" (none keep merged-away records as restorable trash). It also avoids the broken-half-record case (a restored merge-dupe would re-create a duplicate whose activities already moved to the survivor). Normal deletes (`deleted_source` `'crm'`/`'provider'`) still show in the bin as before.
4. **Log the merge on the survivor** — create one activity on `survivorId` (e.g. `type = 'merge'`, timestamped now, optional detail like merged count/names). The frontend renders it in the timeline + Last Action as the contact-group icon + the word **"Merged"**, so the survivor's now-larger history has a clear marker of where it came from. (Frontend will map the `'merge'` activity type to the Users/group icon; just emit the activity.)
5. Leave the survivor's `resourceName`/`syncId` untouched (don't break its provider link).

Scope note: this pass handles **individual** contacts only. Contact **groups** (multi-person households) are excluded from the dedup UI for now — merging households needs distinct semantics (add-as-member vs. combine member lists) and will be a follow-up.

**Response**
```
{ "contact": { ...survivor after merge... } }      // unwrapList-compatible single object
```
or the team's standard single-record envelope.

**Requirements (per BACKEND_BRIEF)**
- JWT Bearer accepted; CORS preflight 204 from the app origins.
- `contactId` fields are `string?` not `Guid?`.
- Idempotent / safe to retry: if a `mergeId` is already soft-deleted, skip it (don't error the whole call).
- No cross-service writes to tables the other service owns — if notes/deals/tasks live in .NET, the reassignment for those happens .NET-side (Fastify merge can call, or split into the owning service). Flag if a split endpoint is cleaner.

## Open questions for Jeya
1. Single Fastify endpoint, or does the .NET side need its own reassignment for notes/deals/tasks?
2. OK to add `deleted_source = 'merge'` and exclude it from `GET /contacts/trash` (merged dupes absorbed, not shown in the bin)? Confirm soft-delete (vs. hard-delete) is fine for the merge case.
3. Does the merge activity (`type = 'merge'`) live in the Fastify activities table or the .NET side? Either works for the frontend — we just need it to come back in the activities feed.
4. Any existing merge/bulk-insert primitives to reuse?

## Related (separate, later)
**CSV/contact upload** — bulk import will want a **bulk-insert endpoint** and will run the same `findDuplicateGroups` against existing contacts to skip/merge on import. Speccing separately once dedup lands.
