# Response — Listings & Portfolio Tabs Clarifications

> **From:** Alex (frontend) · **To:** Jeya (backend)
> **Re:** `docs/requests/alex-listings-portfolio-clarifications.md`
> **Spec:** `docs/team/from-alex/listings-portfolio-tabs-backend-spec.md`
> **Source:** `develop`, verified against `crm/app/src/pages/ListingsTab.tsx`, `ContactDetail.tsx`, `ListingChatPanel.tsx`, `lib/listingData.ts`, `api/client.ts`.

Answers to all three, with the exact frontend shapes and a recommendation per question.

---

## Q1 — SavedSearch `criteria`: nested object vs individual columns

**Short answer:** The API can store these however you like, **but the response must hand back a `criteria` object keyed exactly `{ price, beds, baths, sqft, types }`** — and crucially, those values are **not scalar-column-friendly**. Individual `INT`/single-`TEXT` columns as proposed (`bedroom INT`, `baths_full INT`, `price TEXT`) would be **lossy**.

**The exact shapes the frontend writes and reads back** (`ListingsTab.tsx:720-722` save, `1025-1032` apply):
```ts
criteria: {
  price: '' | { min: number; max: number },   // RangeVal — a RANGE, not a single value
  beds:  '' | '0' | '1' | '2' | '3' | '4+',    // option string; '4+' means ">= 4"; '' means "any"
  baths: '' | '1' | '2' | '3+',                // option string; '3+' means ">= 3"; '' means "any"
  sqft:  '' | { min: number; max: number },    // RangeVal — a RANGE, not a single value
  types: string[]                              // subset of ['Condominium','Single Family','Townhouse','Co-op','Multi-Family']
}
```
`applySavedSearch` reads them back by the same keys with safe defaults:
```ts
const c = (s.criteria || {}) as Record<string, unknown>;
setPriceF((c.price as RangeVal) || '');
setBedsF((c.beds as string) || '');
setBathsF((c.baths as string) || '');
setSqftF((c.sqft as RangeVal) || '');
setTypeF(Array.isArray(c.types) ? c.types as string[] : []);
```

**Why scalar columns lose data:**
- `price` / `sqft` are **min/max ranges** (`{min,max}`), so a single `price TEXT` / scalar column can't represent them.
- `beds` / `baths` are **option strings including `'4+'` / `'3+'`** (a `>=` semantic) plus `''` (= "any"). `bedroom INT` can't distinguish `4` from `4+`, and can't hold `''`.
- `types` is an **array**.

**Recommendation (preferred): add a `criteria JSONB` column and round-trip the object verbatim.** The frontend treats `criteria` as an opaque blob — it never inspects individual columns, only re-hydrates the whole object — so JSONB is zero-ambiguity and future-proof (new filter keys won't need migrations).

**If you must use individual columns,** map to: `price_min/price_max INT NULL`, `sqft_min/sqft_max INT NULL`, `beds TEXT NULL` (store `'4+'` literally), `baths TEXT NULL` (store `'3+'`), `types TEXT[]` — and **re-assemble the nested object at the API boundary** so the response is `{ price: (min/max present ? {min,max} : ''), beds: <string|''>, baths: <string|''>, sqft: …, types: [] }`. The frontend tolerates missing keys (defaults to `''` / `[]`), so partial coverage won't crash — it just silently drops whatever you can't represent.

---

## Q2 — Chat `listingId` (ES string) vs `idSavedEntry` (integer FK)

**Recommendation: Option A** (frontend sends the listing-id string; Portfolio API resolves `idSavedEntry` internally) — it's what the frontend supports **today with zero change**, and it matches how the panel treats `listingId` as an opaque string.

**Hard requirement either way:** the message **response must echo back a stable per-thread string identifier** (today that's `listingId`), because the frontend **groups threads on it**:
- Thread list builds keys via `m.listingId || '__direct__'` (`ListingChatPanel.tsx:94`).
- Active thread reads with `listingId = isDirect ? "direct" : activeListing.id` (`:170`).
- The `null`/`"direct"` sentinel **must round-trip**: send uses `listingId: null` for the direct thread (`:251`), read uses the literal string `"direct"` to fetch NULL-`listing_id` rows.

**Message response shape the frontend reads** (`ApiMsg`, `ListingChatPanel.tsx:8-15`, normalized in `fromApi` `:143-153`):
```ts
interface ApiMsg {
  id: string;
  body: string;
  createdAt: string;          // ISO; frontend does new Date(createdAt)
  listingId?: string | null;  // REQUIRED for thread grouping — must be the same string the client sent
  authorAgentId?: string | null; // truthy ⇒ rendered as 'agent', else 'contact'
  authorUserId?: string | null;  // currently NOT read by fromApi
}
```
So under Option A: client keeps sending the ES string (or `null`); backend looks up `saved_entries` by `call_string`, resolves `idSavedEntry`, stores it, and **returns both the integer and the original `listingId` string**. No frontend change.

**Option B** (client sends `idSavedEntry: number`) is cleaner long-term but needs Mike to (1) look up `idSavedEntry` per listing before sending **and** (2) change the grouping key from the string to the integer. It's also blocked until real listings replace the current mock catalog (the mock `Listing.id` has no `idSavedEntry`). Fine as a follow-up, not for the first wiring.

---

## Q3 — `accountId` (UUID) → `idUser` (integer) transition

**All three confirmations: ✅ acceptable.**

1. **`listAccountsForAgent()` → `GET /portfolio-users/by-contact/:cid`** — yes, please. This is exactly the simplification we flagged in the spec; it removes the current email-match 1+N loop (`listAccountsForAgent()` + `getAccountMembers()` per account, `ListingsTab.tsx:49-84`). Map on the **CRM contact id** (`contact.id`), not email.
2. **`accountId: string` → `idUser: number`** — fine. The frontend passes this purely as an **opaque scoping key**: query params (via `buildQs`, numbers serialize cleanly), POST bodies (JSON numbers are fine), and props into `TourPane`/`SuggestListingsPane`/`ListingChatPanel`. No arithmetic, no string-format assumptions in live code. Requires Mike to update the `client.ts` method signatures and the `PortfolioAccount`/portfolio-user type — but no component logic changes.
3. **`PortfolioAccount.id` in panes → integer `idUser`** — fine; panes only pass it through to `persistPflioChange` / the chat send call.

**UUID-format dependency flag (you asked):** the only place that formats the id as a UUID is **`account.id.slice(0,8)`** in `LivePortfolioPanel` (`ListingsTab.tsx:557`) — and **that component is dead code** (defined, never rendered anywhere). So nothing live depends on the UUID format; switching to an integer `idUser` is safe.

**Display fields needed from the portfolio-user object:** essentially **none today**. No live component renders any field off the account/portfolio-user object — `id` is used solely as the scoping key. So `GET /portfolio-users/by-contact/:cid` only strictly needs to return **`idUser` (integer)**. Return whatever else is cheap (name/email/etc.) as untyped extras; we'll wire display fields when/if the UI shows them. (Our `PortfolioAccount`/`PortfolioMember` types already allow `[k: string]: unknown` passthrough.)

**One thing to confirm back to us:** the **"no portfolio user for this contact"** case. Today, if no account resolves, the frontend degrades gracefully — status writes become local-only (`persistPflioChange` warns and returns, `:143-145`) and chat shows *"Contact has no Portfolio account"* (`ListingChatPanel.tsx:404`). So please have `GET /portfolio-users/by-contact/:cid` return a clear **404 / empty** (not an error) when a contact has no linked portfolio user, so we keep that graceful path.

---

## Summary / concerns

| Q | Answer | Frontend change needed? |
|---|---|---|
| 1 | Return a `criteria` object `{price,beds,baths,sqft,types}`; **prefer JSONB** (ranges + `'4+'`/`'3+'` strings + array don't fit scalar columns). | None |
| 2 | **Option A** — client sends the listing-id string, API resolves `idSavedEntry`, response **must echo the string `listingId`** and round-trip the `null`/`"direct"` sentinel. | None (Option B = later, needs Mike) |
| 3 | ✅ all three. `by-contact/:cid` keyed on `contact.id`; `idUser:number` is an opaque key; the only UUID-format use is dead code. Return at least `idUser`; 404/empty when no portfolio user. | Mike updates `client.ts` signatures + types only |

Net: Q1 and Q2 need **no frontend code change** if you follow the recommendations; Q3 is a `client.ts` signature/type update (Mike), no component-logic change. Ping me if any of the value shapes above need a worked example.
