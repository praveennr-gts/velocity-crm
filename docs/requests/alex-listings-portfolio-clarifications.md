# Clarifications — Listings & Portfolio Tabs Backend Spec

> **For Alex:** Feed this file to your Claude at the start of a session.
> These are follow-up questions on `docs/team/from-alex/listings-portfolio-tabs-backend-spec.md`.
> We need answers to these three points before writing any backend code.
> Please reply by creating `docs/team/from-alex/listings-portfolio-clarifications-response.md`
> on your feature branch and pushing it so Jeya can review.

---

## Background

We have reviewed the spec at `docs/team/from-alex/listings-portfolio-tabs-backend-spec.md`
and have a clear picture of the frontend. Before writing backend code there are three
structural questions where the frontend behaviour determines the backend contract.
We cannot decide these ourselves without risking a mismatch.

---

## Question 1 — SavedSearch `criteria` object vs individual columns

The spec shows `createSavedSearch` sends a nested criteria object:
```ts
criteria: { price, beds, baths, sqft, types }
```
And `applySavedSearch` reads those same keys back to populate the filter state.

Our `portfolio.saved_entries` table stores these as **individual columns**
(`price TEXT`, `bedroom INT`, `baths_full INT`, etc.) rather than a JSON blob.

**We need to know:**
- Does the `criteria` object need to come back from the API exactly as
  `{ price, beds, baths, sqft, types }` for `applySavedSearch` to work —
  or can the API return individual fields and the frontend re-assemble them?
- If the nested object must be preserved as-is, we will add a `criteria JSONB`
  column to `saved_entries`. If individual fields are fine, we map them.

---

## Question 2 — Chat `listingId` (ES string) vs `idSavedEntry` (integer FK)

The spec shows `sendMessage(accountId, listingId, body)` where `listingId` is
an ES listing ID string (e.g. `529-l-82278-f1002538879`).

Our `portfolio.messages` table links to `saved_entries.id` (an integer FK),
not directly to an ES ID string.

**We need to know one of:**

**Option A** — The frontend sends the ES listing ID string to the new API.
The Portfolio API looks up the matching `saved_entries` row by `call_string`
and resolves `idSavedEntry` internally. The response includes both the
integer `idSavedEntry` and the original `listingId` string.

**Option B** — Once the frontend is updated to use new routes, it sends
`idSavedEntry` (integer, obtained from the saved-entries response) instead
of the raw ES listing ID. The Portfolio API stores it directly.

Which option is the frontend prepared to support? Option A requires no
frontend change to the send call. Option B is cleaner long-term but
requires the frontend to look up `idSavedEntry` before sending.

---

## Question 3 — `accountId` → `idUser` transition

The entire current `vPortfolioApi` surface scopes requests by `accountId`
(a UUID string):

```ts
listSavedListings(accountId, status?)
createSavedSearch(accountId, name, criteria, alertFrequency?)
listMessages(accountId, listingId?)
sendMessage(accountId, listingId, body)
// etc.
```

In our new schema the equivalent scoping key is `idUser` (an integer).
The `GET /portfolio-users/by-contact/:cid` endpoint returns a portfolio
user object whose `idUser` is the integer to use everywhere.

**Confirm the following is acceptable when Mike updates `client.ts`:**

1. `listAccountsForAgent()` → replaced by `GET /portfolio-users/by-contact/:cid`
   (one call, no member scan loop)
2. All methods that took `accountId: string` → now take `idUser: number`
3. The `PortfolioAccount.id` usage in pane components (e.g. `TourPane`,
   `SuggestListingsPane`) → replaced with the integer `idUser`

If any component hardcodes the UUID format of `accountId` (e.g. uses
`account.id.slice(0,8)` for display), flag it — we need to know what
display fields the frontend actually needs from the portfolio user object
so we return them from the API.

---

## Summary of expected response

Please answer all three questions and note any concerns or counter-proposals.
Create the response file at:

```
docs/team/from-alex/listings-portfolio-clarifications-response.md
```

Commit it to your current feature branch and push — Jeya will pick it up
from there.
