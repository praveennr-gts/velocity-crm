# Request: Repoint `vPortfolioApi` to new Portfolio API routes

> **For Mike:** Feed this file to your Claude at the start of a session.
> This is a `client.ts` signatures-and-types update only — no component logic changes.
> The Portfolio API backend has been refactored to an "affinity" schema.
> All old routes have been replaced. `vPortfolioApi` in `client.ts` needs to
> be repointed to the new endpoints before the Listings and Portfolio tabs
> can be wired to live data.

---

## Context

The Portfolio API (port 3001, prefix `/portfolio-api/`) was refactored.
The old routes no longer exist. The new routes are live on staging now.

The backend change that matters most for you:
- The old "account" concept is gone — visitors are now scoped by `idUser: number`
- Contact → portfolio user lookup is now a single call by CRM contact ID
- Saved listings and saved searches are unified into one `/saved-entries` endpoint
- Messages are at `/messages` instead of `/listing-messages`

**Scope of this task:** update `crm/app/src/api/client.ts` — specifically the
`vPortfolioApi` object (lines ~792–840) and the types it references (~787–790).
No changes to `ListingsTab.tsx`, `ContactDetail.tsx`, `ListingChatPanel.tsx`,
or `ListingMarketingPanes.tsx` — component logic is unchanged.

---

## Route mapping — old → new

| Old route | New route | Notes |
|---|---|---|
| `GET /accounts/by-agent` | `GET /portfolio-users/by-contact/:cid` | See §1 — completely different flow |
| `GET /accounts/:id/members` | *(gone)* | Replaced by the above single call |
| `GET /saved-listings?accountId=` | `GET /saved-entries?idUser=N&entryType=Listing` | `accountId` → `idUser` (integer) |
| `POST /saved-listings` | `POST /saved-entries` | body `accountId` → `idUser` |
| `PATCH /saved-listings/:id` | `PATCH /saved-entries/:id` | id is now an integer |
| `DELETE /saved-listings/:id` | `DELETE /saved-entries/:id` | id is now an integer |
| `GET /saved-searches?accountId=` | `GET /saved-entries?idUser=N&entryType=Search` | unified table |
| `POST /saved-searches` | `POST /saved-entries` | `entryType: 'Search'` in body |
| `PATCH /saved-searches/:id` | `PATCH /saved-entries/:id` | |
| `DELETE /saved-searches/:id` | `DELETE /saved-entries/:id` | |
| `GET /listing-messages?accountId=` | `GET /messages?idUser=N&listingId=X` | `accountId` → `idUser`; `listingId` string |
| `POST /listing-messages` | `POST /messages` | body: `{idUser, listingId, body}` |
| `PATCH /listing-messages/:id/read` | `PATCH /messages/:id/read` | |

---

## Section 1 — Contact → portfolio user lookup (replaces `listAccountsForAgent` + `getAccountMembers`)

The current 1+N email-scan loop in `ListingsTab.tsx:49-84` should be replaced
with a single call:

```
GET /portfolio-users/by-contact/:cid
```

Where `:cid` is the CRM `contact.id` (UUID string from the contact object).

**Response:**
```ts
{
  idUser: number,   // the integer key used for all subsequent calls
  idClient: number,
  idWebsite: number,
  // ...other fields (not needed by live components today)
}
```

**404 when contact has no portfolio user** — the API returns 404 cleanly.
The frontend should degrade gracefully (local-only status writes, chat shows
"Contact has no Portfolio account") — same as the current behaviour when no
account resolves.

Add this as a new method:
```ts
getPortfolioUserByContact(contactId: string) → GET /portfolio-users/by-contact/:contactId
```

The old `listAccountsForAgent()` and `getAccountMembers()` methods can be
removed or marked as deprecated stubs — they are not called by any live
component once the hook in `ListingsTab` is updated to use the new method.

---

## Section 2 — `idUser: number` replaces `accountId: string`

Every method that previously took `accountId: string` now takes `idUser: number`.

The frontend currently passes this as an opaque scoping key — it does no
string formatting on it (the only `account.id.slice(0,8)` usage is in dead
code `LivePortfolioPanel`). Numbers serialise cleanly into query params and
JSON bodies, so no special handling is needed.

Update the method signatures:
- `listSavedListings(accountId, status?)` → `listSavedListings(idUser: number, status?)`
- `suggestListing(accountId, listingId, notes?)` → `suggestListing(idUser: number, listingId, notes?)`
- `listSavedSearches(accountId, opts?)` → `listSavedSearches(idUser: number, opts?)`
- `createSavedSearch(accountId, name, criteria, freq?)` → `createSavedSearch(idUser: number, name, criteria, freq?)`
- `listMessages(accountId, listingId?)` → `listMessages(idUser: number, listingId?)`
- `sendMessage(accountId, listingId, body)` → `sendMessage(idUser: number, listingId, body)`

---

## Section 3 — Saved entries (unified listings + searches)

`GET /saved-entries` returns both listings and searches in the same array.
Discriminate by `entryType: 'Listing' | 'Search'`.

**New `SavedEntry` type** (replaces separate `SavedListing` + `SavedSearch`):
```ts
interface SavedEntry {
  id: number;
  idUser: number;
  entryType: 'Listing' | 'Search';
  callString: string;        // ES listing ID (listings) or search URL (searches)
  status?: string;           // portfolio status — Interested/Suggested/Not Interested/Viewing/Go Tour/Toured
  title?: string;
  // Search-only:
  criteria?: {
    price: '' | { min: number; max: number };
    beds:  '' | '0' | '1' | '2' | '3' | '4+';
    baths: '' | '1' | '2' | '3+';
    sqft:  '' | { min: number; max: number };
    types: string[];
  };
  // Listing-only:
  suggestedBy?: string;
  suggestedAt?: string;
  // Common:
  isAlert: boolean;
  alertType: number;
  markToDelete: boolean;
  dateCreated: string;
  lastModified: string;
  [k: string]: unknown;
}
```

**`listSavedListings(idUser, status?)`** — update to call:
`GET /saved-entries?idUser=N&entryType=Listing[&status=X]`

**`listSavedSearches(idUser, opts?)`** — update to call:
`GET /saved-entries?idUser=N&entryType=Search`

**`createSavedSearch(idUser, name, criteria, alertFrequency?)`** — update body:
```ts
{ idUser, entryType: 'Search', callString: name, criteria, isAlert: alertFrequency !== 'off', alertType: 0 }
```

**`suggestListing(idUser, listingId, notes?)`** — update body:
```ts
{ idUser, entryType: 'Listing', callString: listingId, status: 'Suggested' }
```

**`setListingStatus(savedEntryId, status)`** — keep the same shape, just the endpoint changes:
`PATCH /saved-entries/:id` body `{ status }`

**`deleteSavedListing(id)` / `deleteSavedSearch(id)`** — both become:
`DELETE /saved-entries/:id`

Note: saved listing `id` and saved search `id` are now **integers** (not UUIDs).
The frontend passes them back opaquely, so no formatting change is needed —
just update the TypeScript type from `string` to `number`.

---

## Section 4 — Messages (chat)

**`listMessages(idUser, listingId?)`**
`GET /messages?idUser=N[&listingId=X]`
- `listingId` is the ES listing ID string, or `"direct"` for the direct (no-listing) thread
- Omit `listingId` to get all threads

**`sendMessage(idUser, listingId, body)`**
`POST /messages` body `{ idUser, listingId: string|null, body }`
- `listingId: null` → direct thread
- Response is a single `ApiMsg` (not wrapped in `.data`)

**`markMessageRead(id)`**
`PATCH /messages/:id/read`
- `id` is a string (returned by the API as `String(integer)`)

**`ApiMsg` response shape** (already defined in `ListingChatPanel.tsx:8-15` — no change needed):
```ts
interface ApiMsg {
  id: string;
  body: string;
  createdAt: string;
  listingId?: string | null;
  authorAgentId?: string | null;
  authorUserId?: string | null;
}
```

---

## Section 5 — Types to update in `client.ts`

Replace the old interface block (~lines 787–790):

```ts
// OLD
interface PortfolioAccount { id: string; name?: string; [k: string]: unknown; }
interface PortfolioMember  { id?: string; email: string; [k: string]: unknown; }
interface SavedListing     { id: string; listingId: string; status: string; notes?: string; [k: string]: unknown; }
interface SavedSearch      { id: string; name: string; criteria: Record<string, unknown>; alertFrequency?: string; [k: string]: unknown; }

// NEW
interface PortfolioUser {
  idUser: number;
  idClient: number;
  idWebsite: number;
  [k: string]: unknown;
}
interface SavedEntry {
  id: number;
  idUser: number;
  entryType: 'Listing' | 'Search';
  callString: string;
  status?: string;
  criteria?: Record<string, unknown>;
  [k: string]: unknown;
}
```

---

## Section 6 — `portfolioFetch` auth headers (no change needed)

The existing headers `X-Portfolio-Auth-Type: agent` + `X-Portfolio-Agent-Id: <user.id>`
are still correct. No auth changes needed.

---

## What does NOT need to change

- `ListingsTab.tsx` component logic — the hook `useContactPortfolioAccount` will be updated
  separately once you've shipped the `client.ts` changes (it's a small hook refactor in the tab file)
- `ListingChatPanel.tsx` — no changes needed; it already uses the correct `ApiMsg` shape
- `ListingMarketingPanes.tsx` — no changes needed
- `vApi`, `vDotnetApi`, `vListingsApi`, `vSocialApi` — not touched

---

## Output expected

A single commit on your current feature branch updating `crm/app/src/api/client.ts`:
- Updated `vPortfolioApi` method implementations (URLs + params)
- Updated / replaced type interfaces
- New `getPortfolioUserByContact(contactId)` method

Include `docs/PR/<n>.md` backend notes as usual.
