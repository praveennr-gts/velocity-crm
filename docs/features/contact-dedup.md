# Contact Deduplication

**Status:** Deployed — staging 2026-06-30 (commit 4894b17)
**PR:** #52 (`mike/contact-dedup → develop`)
**Scope:** Frontend detection + merge UI (PR #52) + backend fixes (same deploy)

---

## Overview

`Contacts → Duplicates` (`/contacts?dup=1`) surfaces candidate duplicate groups using
**client-side detection** in `velocity-nextjs/lib/crm/dedup.ts`. The agent reviews each
group in a field-by-field comparison modal (`DuplicateCompare.tsx`), picks winners per
column, then calls the existing .NET merge endpoint. No new endpoints or migrations.

**Detection rules:**
| Signal | Rule | Confidence |
|--------|------|------------|
| Email | same email, normalized (trim + lowercase) | HIGH — "Duplicate" |
| Phone | same last-10 digits; phone1 and phone2 are pooled across contacts | HIGH — "Duplicate" |
| Name + Company | both fields match (both required) | LOW — "Possible duplicate" |

Transitive grouping: if A matches B and B matches C, all three are in one group.
Contact Groups: each group contact's members' emails/phones are pooled into detection.

---

## Merge flow

1. Agent opens Duplicates page — groups detected client-side from the contact list already in cache.
2. Agent picks a survivor (or accepts `suggestSurvivor`'s recommendation) and resolves field winners per column.
3. `POST /api/contacts/:survivorId/merge` with `{ mergeIds: string[], fields: MergeFieldsRequest }`.
4. .NET applies resolved fields to the survivor, reassigns all linked sub-resources (people, notes, activities) to the survivor, and soft-deletes the duplicates with `deleted_source = 'merge'`.
5. A `type='merge'` activity is written on the survivor (the "Merged" timeline marker Fastify renders).

---

## Backend contract

**Endpoint:** `POST /api/contacts/:id/merge` (existing, .NET)
**Auth:** JWT required (org + agent scoped)

**Request body:**
```json
{
  "mergeIds": ["<uuid>", "<uuid>"],
  "fields": {
    "name": "string | null",
    "firstName": "string | null",
    "lastName": "string | null",
    "email": "string | null",
    "phone1": "string | null",
    "phone1Type": "string | null",
    "phone2": "string | null",
    "phone2Type": "string | null",
    "company": "string | null",
    "title": "string | null",
    "address": "string | null",
    "city": "string | null",
    "state": "string | null",
    "zip": "string | null",
    "country": "string | null",
    "status": "string | null",
    "source": "string | null",
    "score": "int | null",
    "notes": "string | null",
    "birthday": "DateOnly | null",
    "social": "string | null",
    "socialType": "string | null",
    "types": "string[] | null",
    "tag_labels": "string[] | null",
    "people": "object | null"
  }
}
```

**Field name mapping (frontend → backend):**
- `tags` (frontend UI key) → serialized as `tag_labels` → bound to `MergeFieldsRequest.TagLabels` ✅
- `social` is sent by the frontend but there is no `social` column on `contacts` — it is silently accepted and dropped by the endpoint (no error). The frontend explicitly omits it from the merge body per `DuplicateCompare.tsx:45`.
- `fields.people` is accepted but not yet applied (see §People richness below).

**Response:** `ContactDetail` (the updated survivor), or `404` if survivor not found.

---

## Backend fixes (commits 4894b17, 7d76f35)

**TagLabels deserialization:** `MergeFieldsRequest` had `string[]? Tags` — `System.Text.Json`
camelCase gives `tagLabels`, which does not match the frontend's `tag_labels` even
case-insensitively (the underscore differs). Fixed by adding
`[property: JsonPropertyName("tag_labels")]` to `TagLabels` in `ContactMerge.cs`.
Verified end-to-end on staging: tags in the merge body now appear on the survivor. ✅

**Merge activity:** `MergeAsync` already writes a `type='merge'` activity inside the
transaction at `ContactRepository.cs:887` (`Sql.MergeLogActivity`). Writes
`status='completed'`, `subject='Merged N duplicate contact(s)'`. The Fastify feed
renders it via the `'merge'` enum added in PR #52. No additional work needed. ✅

Files changed:
- `dotnet-api/src/VelocityCRM.Core/Contacts/ContactMerge.cs` — `[JsonPropertyName("tag_labels")]` + `TagLabels` rename
- `dotnet-api/src/VelocityCRM.Core/Contacts/ContactService.cs` — reference `fields.TagLabels`

---

## People/Contact Group merge behaviour

When a duplicate is a **Contact Group** (has `people` rows), the merge does:

1. `MergeReassignPeople`: `UPDATE people SET contact_id = @SurvivorId WHERE contact_id = ANY(@DupeIds)` — all member rows are reassigned to the survivor. **All existing member data is preserved** (name, email, phone, company, title, birthday, address — nothing is dropped).
2. The survivor's own `people` rows are kept as-is.
3. Duplicate detection on the Duplicates page already handles Group ↔ standalone and Group ↔ Group matching via member contact-point pooling.

**`fields.people` richness — current state:**
- The merge endpoint accepts `fields.people` in the request body (it won't 400).
- It does NOT yet apply those values. Member rows are reassigned wholesale; the agent's chosen field winners for member rows are not written.
- Consequence: if a standalone contact has richer `company/title/birthday` than the matched Group member, the merge reassigns the member row but does not update those fields from the frontend's choice.
- This is a known open item — see `docs/process/backend-punchlist.md §5`.

---

## Merge ↔ Recycle Bin semantics

Merged duplicates are soft-deleted with `deleted_source = 'merge'`.

| Question | Answer |
|----------|--------|
| Do merged contacts appear in Recycle Bin? | **Yes.** `trash.ts` filters on `isNotNull(deletedAt)` only — no `deleted_source` filter. |
| Are they individually restorable? | **Yes.** Each merged contact is a separate Recycle Bin entry; restore works per-contact. |
| Does restore re-fold back into the survivor? | **No.** Restore clears `deleted_at` and `deleted_source`; the contact re-surfaces as a standalone. |
| Can the same pair be re-merged after restore? | **Yes.** They will re-appear as a duplicate group and can be merged again. |

The survivor itself is never soft-deleted during merge.

---

## Test seed

Seeded under `testdmorrow@anneerwin.com` (Anne Erwin org, staging).
Seed spec: `docs/features/dedup-test-seed.md`

Groups in staging:
| Group | Match type | Members |
|-------|-----------|---------|
| A — Jonathan/Jon Carter | email (`jcarter@gmail.com`) | 2 |
| B — Maria Lopez | phone (`(212) 555-0144`) | 2 |
| C — Robert/Bob Chen | phone cross-field (`(305) 555-8800`) | 2 |
| D — Sarah Kim | name + company (Pinnacle Realty) | 2 |
| E — Thomas/Tom/T. Becker | email + phone transitive | 3 |
| F — Priya Nair | email (`priya@nairhomes.com`) | 2 |
| G — Greg/Gregory Olsen | phone (`(720) 555-4040`) | 2 |
| H — Linda Park | name + company (Bay Realty) | 2 |
| I — Robert Hayes household | Contact Group member ↔ standalones | 5 |
| J — Dana Cole / Greg Pratt | Contact Group ↔ Contact Group | 2 |

Sample activities are on groups A and E (Carter, Becker) for testing timeline consolidation.

Login: `testdmorrow@anneerwin.com` / `Velocity@2026`
