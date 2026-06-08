# Listings & Portfolio Tabs — Backend Integration Spec

> **Audience:** Jeya (backend).
> **Author:** Alex (frontend), generated from `docs/requests/alex-listings-portfolio-tabs.md`.
> **Source branch/commit:** `develop` @ `79ef6ae`.
> **Source files analysed (all under `crm/app/src/`):**
> - `pages/ContactDetail.tsx` (tab host) — 2,957 lines
> - `pages/ListingsTab.tsx` (exports both `ListingsTab` **and** `PortfolioTab`) — 1,390 lines
> - `pages/ListingChatPanel.tsx` — 430 lines
> - `pages/ListingMarketingPanes.tsx` (Suggest/Email/Tour/Print panes) — 1,422 lines
> - `lib/listingData.ts` (mock MLS data) — 134 lines
> - `api/client.ts` (all API clients) — 856 lines
>
> Every method signature, endpoint, type, mocked spot, and TODO below is quoted verbatim with `file:line`.

---

## ⚠️ Critical integration note — read first

Two structural facts dominate everything else:

**1. Listing inventory is 100% mock.** Both tabs render `LISTING_DATA` (30 hardcoded rows in `lib/listingData.ts:101-132`), filtered/sorted/paginated client-side. **No live listing search is called** anywhere in either tab — even though two real search methods already exist in the client (`vListingsApi.list` → `GET /api/listings`, and `vDotnetApi.getListings` → `GET /dotnet-api/api/listings`). The file says so itself (`lib/listingData.ts:1-3`):
> ```
> // Mock MLS listing data — mirrors data.js LISTING_DATA.
> // When the real ElasticSearch/MLS backend ships, replace LISTING_DATA
> // with a fetch from the listings API; the rest of ListingsTab stays unchanged.
> ```

**2. The frontend Portfolio client targets the PRE-refactor portfolio routes.** `api/client.ts` (`vPortfolioApi`, lines 792-840) calls `/accounts/by-agent`, `/accounts/:id/members`, `/saved-listings`, `/saved-searches`, `/listing-messages`. But on this same `develop` the portfolio-api was refactored to an "affinity" schema and those routes were **removed/renamed**:

| Frontend currently calls (`vPortfolioApi`) | develop portfolio-api now exposes |
|---|---|
| `GET /accounts/by-agent` | `GET /portfolio-users/by-agent` (`routes/portfolio-users.ts:58`) |
| `GET /accounts/:id/members` | *(gone)* — `GET /portfolio-users/by-contact/:cid` (`:80`) and `GET /portfolio-users/:id` (`:92`) |
| `GET/POST /saved-listings` + `GET/POST /saved-searches` | unified `GET/POST/PATCH/DELETE /saved-entries` (`routes/saved-entries.ts:75,95,109,162,182`) + `/saved-entries/:id/notes` |
| `GET/POST /listing-messages`, `PATCH /listing-messages/:id/read` | `GET/POST /messages`, `PATCH /messages/:id/read`, `DELETE /messages/:id` (`routes/messages.ts:46,62,120,143`) |

**Implication for backend work:** either (a) the frontend `vPortfolioApi` methods get repointed to the new `/portfolio-users` + `/saved-entries` + `/messages` routes, or (b) the backend keeps compatibility aliases. This doc documents the **current frontend expectations** (what the client sends/expects today); the reconciliation decision is called out in §3.

> **Bonus:** develop already added `GET /portfolio-users/by-contact/:cid` — a direct contact-id → portfolio-user lookup. The frontend currently does NOT use it; it matches by **email** via a 1+N loop (see §2.3 and §3.3). Wiring the by-contact endpoint would replace that loop.

---

## Section 1: Listings Tab

`ListingsTab` component: `ListingsTab.tsx:968-1216`. Mounted in `ContactDetail.tsx:752-764`.

> **Scope note:** the request describes the Listings tab as "CRM annotation data (showings, notes, expenses, instructions) on top of ES listing data." **The current implementation does not do this yet.** What ships today is a **listings browser** over mock data with portfolio-status annotation. The CRM-annotation methods (`vDotnetApi.getListingShowings / getListingNotes / getListingExpenses / getListingInstruction`, see Appendix A) **exist in the client but are never called by the tab.** Closing that gap is the core backend-wiring task — see §1.2/§1.4.

### 1.1 What the tab displays

**Filter toolbar** (rendered *above* the tab body, Listings tab only) — `<ListingsToolbar>`, `ContactDetail.tsx:570-581`. Controls: Location chips + "Add Location", Price, Bedrooms, Bathrooms, Type, Sq Ft, Amenities, Acres. (Amenities/Acres are collected but **ignored** by the result filter — see §1.4.)

**Header bar** — `ListingsTab.tsx:1084-1100`:
- View toggle buttons (`.vbtn`): **List** (`vm='list'`), **Map** (`vm='map'`), **Save Search** (star → opens Save modal).
- Center count: `{filtered.length} Sales Listings in {listingLocations?.[0] || 'New York City'}` (`:1095`).
- Right: `<SavedSearchSelect>` dropdown (`:1097-1099`).

**List view — table** (`FullListingsTable`, headers `ListingsTab.tsx:936-951`), columns in order:

| # | Column | Sortable? | key |
|---|---|---|---|
| 1 | select-all checkbox | — | — |
| 2 | thumbnail | — | — |
| 3 | **Address** (+ city subline) | ✓ | `addr` |
| 4 | **Price** (right) | ✓ | `price` |
| 5 | **Beds** (center) | ✓ | `beds` |
| 6 | **Baths** (center) | ✗ static | — |
| 7 | **Sq Ft** (center) | ✓ | `sqft` |
| 8 | **Type** (center) | ✓ | `type` |
| 9 | **Status** (center) | ✗ static | — |
| 10 | **Portfolio** | ✓ | `pflio` |
| 11 | **Last Action** | ✓ | `laAct` |
| 12 | row actions | — | — |

**Per-row cells** (`ListingRow`, `ListingsTab.tsx:781-826`): checkbox; `<ListingThumbHover>`; `{listing.addr}` / `{listing.city}`; `${listing.price.toLocaleString()}`; `{listing.beds}`; `{listing.baths}`; `{listing.sqft.toLocaleString()}`; `{listing.type}`; `{listing.status}` (plain text); `<PflioCell value={effPflio} onUpdate={onPflioChange}/>`; Last Action = `<ActIc type={LAIC_TO_TYPE[listing.laIc]}/> {listing.laDt} {listing.laAct}` (only if `laIc && laDt`); row actions = `<QuickActions>`, a Message bubble icon (red unread dot when unread), and a "view on public site" eye icon.

**Map view** — `MapView` (`:831-897`): compact left table (`Address`, `Price`, `Bd`, `Ba`) + Leaflet map with tabs `Location / Map / Draw / Radius`.

**Pagination** — `:1154-1162`, page size `LD_PP = 15` (`lib/listingData.ts:134`), shown only when `totalPgs > 1`.

**Overlays / bars:** `ListingDetailOverlay` (`:565-618`); `ListingsBulkBar` (`:668-703`, shown when ≥1 row selected) with **Suggest / Email / Tour / Print** + clear.

### 1.2 Current API calls

**The `ListingsTab` component makes ZERO `vDotnetApi` / `vApi` / `vListingsApi` calls.** All listing rows are mock. The only network calls are to `vPortfolioApi`:

| # | Call site | Method | Endpoint | Response consumed as |
|---|---|---|---|---|
| a | `ListingsTab.tsx:63` (`useContactPortfolioAccount`) | `vPortfolioApi.listAccountsForAgent()` | `GET /accounts/by-agent` | `{ data?: PortfolioAccount[] }` |
| b | `ListingsTab.tsx:66` | `vPortfolioApi.getAccountMembers(acct.id)` | `GET /accounts/:id/members` | `{ data?: PortfolioMember[] }` |
| c | `ListingsTab.tsx:1018` | `vPortfolioApi.listSavedSearches(portfolioAccount.id)` | `GET /saved-searches?accountId=…` | `{ data?: SavedSearch[] }` |
| d | `ListingsTab.tsx:136` | `vPortfolioApi.setListingStatus(apiRow.id, status)` | `PATCH /saved-listings/:id` body `{status}` | — |
| e | `ListingsTab.tsx:138` | `vPortfolioApi.post('/saved-listings', {...})` | `POST /saved-listings` body `{accountId,listingId,status}` | — |
| f | `ListingsTab.tsx:720` | `vPortfolioApi.createSavedSearch(account.id, title, criteria, freq)` | `POST /saved-searches` | — |
| g | `ListingsTab.tsx:1034` | `vPortfolioApi.deleteSavedSearch(s.id)` | `DELETE /saved-searches/:id` | — |

(Chat calls are in §2.5; they fire from `ListingChatPanel`, mounted by the tab.)

### 1.3 Actions available

| Action | Handler (`ListingsTab.tsx`) | API method | Body/params | Status |
|---|---|---|---|---|
| Set portfolio status (PflioCell) | `handlePflioChange` (`:1047`) → `persistPflioChange` (`:121-154`) | `setListingStatus` **or** `post('/saved-listings')` | `{status}` or `{accountId,listingId,status}` | **Wired** (Portfolio). Local-only optimistic if contact has no portfolio account. |
| Save current search (star) | `SaveSearchModal.save` (`:716`) | `createSavedSearch` | `{accountId, name, criteria:{price,beds,baths,sqft,types}, alertFrequency}` | **Wired** |
| Apply saved search | `applySavedSearch` (`:1025`) | — | reads `s.criteria` into filter setters | **Local-only** |
| Delete saved search | `deleteSavedSearch` (`:1033`) | `deleteSavedSearch` | id | **Wired** |
| Bulk → **Tour** | `TourPane.handleSave` (`ListingMarketingPanes.tsx:1206`) | `persistPflioChange` per stop (status→`Go Tour`) + `onLogActivity(rec)` | activity `{t:'Tour',sub:'Scheduled',status:'planned',…}` | **Wired** (status bump + activity). PDF export client-side. **No email/notification sent.** |
| Bulk → **Suggest** | `SuggestListingsPane` | **none** | — | **NOT wired** — "Send" button has no `onClick` (`ListingMarketingPanes.tsx:252-256`). NB `vPortfolioApi.suggestListing` exists (`client.ts:819`) but is never called. |
| Bulk → **Email** | `EmailMarketingPane` | **none** | — | **NOT wired** — "Send" button has no `onClick` (`:577-580`). No SendGrid/fetch reference anywhere. |
| Bulk → **Print** | `PrintMarketingPane.handleDownloadPdf` (`:693`) | **none** | — | **Local-only** — client-side `html2canvas` + `jsPDF`. |
| Message a listing (row icon) | `messageListing` (`:1040`) → `ListingChatPanel` | `listMessages` / `sendMessage` | see §2.5 | **Wired** (chat) |
| View on public site (eye) | `openListingPublic` (`:1036`) | — | opens `../website/affinity_listing.html?id=…` | **External/local** |
| Quick actions (row) | `onQuickAction` (`ContactDetail.tsx:310`) | `email`→modal, else `setActModal` | — | UI-local |

`onLogActivity` = `handleActivitySaved` (`ContactDetail.tsx:324-332`): optimistic push then `vApi.createActivity(rec)` (`POST /api/activities`).

### 1.4 Currently mocked / hardcoded data

| What | Where | Real source should be |
|---|---|---|
| All 30 listing rows | `LISTING_DATA` (`lib/listingData.ts:101-132`), filtered in `filtered` (`ListingsTab.tsx:1053-1063`) | `vListingsApi.list(filters)` (`GET /api/listings`) or `vDotnetApi.getListings(...)` (`GET /dotnet-api/api/listings`) |
| Count-label location | `{listingLocations?.[0] \|\| 'New York City'}` (`:1095`); seeded `['New York City']` (`ContactDetail.tsx:159`) | search location param |
| Per-row photos | `LISTING_IMGS` (15 Pexels URLs, `lib/listingData.ts:57-90`), indexed by row position not listing | per-listing photo URLs from listing record |
| Map lat/lng | pseudo-random from index (`MapView`, `:847-848`); NYC borough geojson from a hardcoded GitHub URL (`:864`) | per-listing lat/lng |
| Last Action (`laIc`/`laDt`/`laAct`) | part of mock `LISTING_DATA` (e.g. `laDt:'05-15-24'`) | **the real CRM-annotation data** (last showing/note/touch) from `vDotnetApi.listing-crm/*` |
| Amenities & Acres filters | passed only to `<ListingsToolbar>`, **not** to `ListingsTab`; `filtered` applies only price/beds/baths/sqft/type | wire into the listing search query |
| Marketing-pane agent/branding | hardcoded names/addresses/phones (`ListingMarketingPanes.tsx:269-280, 317-322`) | agent profile data |

**Unwired CRM-annotation endpoints (the request's "showings/notes/expenses/instructions"):** present in `vDotnetApi` (`client.ts:256-283`) but **not called anywhere in the tab** — `getListingShowings`, `createListingShowing`, `updateListingShowing`, `deleteListingShowing`, `getListingInstruction`, `upsertListingInstruction`, `getListingNotes`, `createListingNote`, `updateListingNote`, `deleteListingNote`, `getListingExpenses`, `createListingExpense`, `deleteListingExpense`, `getListingExpenseCategories`. See Appendix A for full signatures.

### 1.5 Verbatim TODO / SCAFFOLD / stub comments

`ListingsTab.tsx:620-624`:
```
// ── BulkPane stubs (Suggest, Email, Print) ────────────────────────────────
// Full pane implementations mirror TourPane but target different workflows.
// They're included as working shells (contact + listing selection in the header,
// close button, action placeholder) so agents can see which listings they've
// multi-selected without losing context.
```
`ListingsTab.tsx:1010-1012`:
```
// Saved searches for the header dropdown (mirrors crm/js/listings.jsx:1688).
// Errors (e.g. Portfolio API down → HTML response) degrade to an empty list
// rather than surfacing a banner — matches the legacy header behavior.
```
`ContactDetail.tsx:1-5` (file header — **stale**, the listings/portfolio tabs DO render):
```
// ContactDetail — shape-correct port of crm/js/detail-page.jsx
// (~832 lines in the original; ~350 here). Same hero header, same
// tab strip, same dark-navy theme. Only the Contact and Activity
// tabs render full content this commit; the other 8 tabs show a
// polished placeholder so they're navigable and don't 404.
```
(No literal `TODO`/`FIXME`/`SCAFFOLD` tokens exist in `ListingsTab.tsx`.)

### 1.6 How `ListingsTab` is mounted

`ContactDetail.tsx:752-764`:
```tsx
{tab === 'listings' && (
  <ListingsTab
    contact={c as ContactRow}
    onLogActivity={handleActivitySaved}
    onQuickAction={onQuickAction}
    priceF={priceF} setPriceF={setPriceF}
    bedsF={bedsF} setBedsF={setBedsF}
    bathsF={bathsF} setBathsF={setBathsF}
    sqftF={sqftF} setSqftF={setSqftF}
    typeF={typeF} setTypeF={setTypeF}
    listingLocations={listingLocations}
  />
)}
```
Fields consumed from `contact`: `email` (portfolio-account match + unread set), `id`, `name`, `city`. Filter state (`priceF/sqftF` typed `RangeVal = '' | {min:number;max:number}`) is owned by `ContactDetail` and shared with `<ListingsToolbar>`.

---

## Section 2: Portfolio Tab

`PortfolioTab` component: `ListingsTab.tsx:1218-1390` (exported from the same file). Mounted at `ContactDetail.tsx:765`:
```tsx
{tab === 'portfolio' && <PortfolioTab contact={c as ContactRow} onLogActivity={handleActivitySaved} onQuickAction={onQuickAction} />}
```
(No filter-state props — `PortfolioTab` owns its own `pflioFilter`.)

### 2.1 What the tab displays

**Toolbar** (`:1293-1306`): List/Map toggle; center count `{filtered.length} Listings` (`:1301`); right `<PortfolioFilter value={pflioFilter} counts={pflioCounts} onChange={setPflioFilter}/>` (`:1304`).

**Table:** same `FullListingsTable` as Listings tab (columns identical — see §1.1), rendering only listings that have an effective portfolio status (see §2.2). `PflioCell` badge per row shows the colored status swatch.

**`PortfolioFilter`** (`:350-394`): trigger `{value || 'All Listings'} ({count})`; dropdown lists "All Listings (total)" then each status with its color swatch + count.

**Map view** (`vm==='map'`, `:1309-1323`): compact list + `<MapView>`.

**Delegated UI:** `ListingChatPanel` / `ChatBubble` (chat, §2.5) imported from `./ListingChatPanel`; the Suggest/Email/Print/Tour panes from `./ListingMarketingPanes` (§2.6). Per-row unread dot fed by `useListingUnreadSet(contact.email || '')` (`:1242`).

> **PortfolioTab does NOT render a saved-searches control.** `SavedSearchSelect` (`:398`) and `LiveSavedSearchesPanel` (`:443-528`) exist in the file but are only used by `ListingsTab`. (`LivePortfolioPanel` `:531-562` and `LiveSavedSearchesPanel` are **dead components** — defined, never rendered.)

### 2.2 Current workaround — `effPflio` + `LISTING_DATA`

`effPflio` — `ListingsTab.tsx:1249-1254`:
```js
const effPflio = (l: Listing) => {
  const apiRow = apiByListingId[l.id];
  if (apiRow) return fromApiStatus(apiRow.status);   // LIVE: Portfolio API saved-listing status
  if (pflioMap[l.id] !== undefined) return pflioMap[l.id]; // local optimistic override (write in flight)
  return l.pflio;                                    // MOCK fallback from LISTING_DATA
};
```
Precedence comment (`:1258-1260`):
```
// The Portfolio tab shows the same catalog as the Listings tab (LISTING_DATA),
// narrowed to listings that have a portfolio status assigned (effPflio non-empty).
// effPflio precedence: live API row → local optimistic override → mock l.pflio.
```

PortfolioTab filters the **mock** array (`:1268-1277`):
```js
const ui = effPflio(l);
if (!ui) return false;                       // only listings WITH a portfolio status
if (pflioFilter && ui !== pflioFilter) return false;
```

`LISTING_DATA` row shape — `interface Listing` (`lib/listingData.ts:5-19`):
```ts
id: string; addr: string; city: string; price: number; beds: number; baths: number;
sqft: number; type: string; status: string; pflio: string;
laIc: string; laDt: string; laAct: string;
```
Fields the tab reads: `id` (row key + API match + public-site URL), `addr`, `city`, `price`, `beds`, `baths`, `sqft`, `type`, `status`, `pflio` (only as `effPflio` fallback), `laIc`/`laDt`/`laAct`.

**Mocked vs live:**
- **Fully mocked:** the entire catalog (`LISTING_DATA`) — addresses, prices, specs, photos (Pexels), map markers, the displayed count, and the *set* of listings shown (it filters mock data by status, not a list from the API).
- **Partially live (via `vPortfolioApi`):** per-listing saved-listing **status** (read via `useContactSavedListings`→`listSavedListings`, overlaid by `effPflio` through `apiByListingId`); status **writes** (`persistPflioChange`); the contact→account match.

Linkage between mock listing and live row is purely `LISTING_DATA.id === SavedListing.listingId` (`useContactSavedListings` keys `byListingId` on `r.listingId`, `:107-111`).

### 2.3 Intended `vPortfolioApi` calls (current contract)

**Contact → portfolio account mapping — by EMAIL** (`useContactPortfolioAccount`, `ListingsTab.tsx:49-84`):
```js
const email = (contact?.email || '').trim().toLowerCase();
if (!email) { setLoading(false); return; }
const res = await vPortfolioApi.listAccountsForAgent() as { data?: PortfolioAccount[] };
for (const acct of (res.data || [])) {
  const members = await vPortfolioApi.getAccountMembers(acct.id) as { data?: PortfolioMember[] };
  if ((members.data || []).some((m) => (m.email || '').trim().toLowerCase() === email)) {
    setAccount(acct); break;
  }
}
```
→ `GET /accounts/by-agent`, then `GET /accounts/:id/members` per account (1+N). **Recommended replacement:** `GET /portfolio-users/by-contact/:cid` (already on develop) to map directly by contact id.

| Section | Method | Endpoint | Params | Response |
|---|---|---|---|---|
| Account match | `listAccountsForAgent()` | `GET /accounts/by-agent` | — | `{data?: PortfolioAccount[]}` |
| Account members | `getAccountMembers(accountId)` | `GET /accounts/:id/members` | accountId | `{data?: PortfolioMember[]}` |
| Saved listings | `listSavedListings(accountId, status?)` | `GET /saved-listings?accountId=&status=` | accountId, optional status | `{data?: SavedListing[]}` |
| Set status (existing) | `setListingStatus(savedListingId, status)` | `PATCH /saved-listings/:id` | body `{status}` | — |
| Create status (new) | `post('/saved-listings', body)` | `POST /saved-listings` | body `{accountId, listingId, status}` | — |
| Saved searches | `listSavedSearches(accountId)` | `GET /saved-searches?accountId=` | accountId | `{data?: SavedSearch[]}` |
| Create search | `createSavedSearch(accountId, name, criteria, freq)` | `POST /saved-searches` | body `{accountId,name,criteria,alertFrequency}` | — |
| Delete search | `deleteSavedSearch(id)` | `DELETE /saved-searches/:id` | id | — |

Response types (`client.ts:787-790`):
```ts
interface PortfolioAccount { id: string; name?: string; [k: string]: unknown; }
interface PortfolioMember  { id?: string; email: string; [k: string]: unknown; }
interface SavedListing     { id: string; listingId: string; status: string; notes?: string; [k: string]: unknown; }
interface SavedSearch      { id: string; name: string; criteria: Record<string, unknown>; alertFrequency?: string; [k: string]: unknown; }
```
All list endpoints are read as `{ data?: T[] }`.

### 2.4 Portfolio status values

Selectable options — `PFLIO_OPTIONS` (`lib/listingData.ts:31`):
```js
export const PFLIO_OPTIONS = ['Suggested', 'Interested', 'Go Tour', 'Toured', 'Uninterested'];
```
`PflioCell` appends `'None'` (clears → sends `''`): `const allOpts = [...PFLIO_OPTIONS, 'None'];` (`:171`).

Colorable statuses (`PFLIO_CFG`, `lib/listingData.ts:21-29`) include two **not** in the selectable list: `Contracted` and `Not Interested`.

**API translation** (`ListingsTab.tsx:44-45`) — UI says "Uninterested", API stores "Not Interested":
```js
function toApiStatus(s)   { return s === 'Uninterested' ? 'Not Interested' : s; }
function fromApiStatus(s) { return s === 'Not Interested' ? 'Uninterested' : s; }
```

**Changing a status:** `PflioCell` → pick option → `onUpdate(v)` → `handlePflioChange(listing, v)` (`:1255`) → `persistPflioChange` (`:121-154`):
```js
if (apiRow && uiStatus) {
  await vPortfolioApi.setListingStatus(apiRow.id, toApiStatus(uiStatus));
} else if (!apiRow && uiStatus && portfolioAccount) {
  await vPortfolioApi.post('/saved-listings', { accountId: portfolioAccount.id, listingId: listing.id, status: toApiStatus(uiStatus) });
}
// else: console.warn('… no Portfolio account — change is local-only'); return;  (:143-145)
```

### 2.5 Chat panel — `ListingChatPanel.tsx`

Message wire type `ApiMsg` (`ListingChatPanel.tsx:8-15`):
```ts
interface ApiMsg {
  id: string; body: string; createdAt: string;
  listingId?: string | null;
  authorAgentId?: string | null;
  authorUserId?: string | null;
}
```
Normalizer reads `id`, `authorAgentId` (truthy ⇒ `from:'agent'` else `'contact'`), `body`, `createdAt` (`fromApi`, `:143-153`). Thread grouping also reads `listingId`.

- **Load (thread list):** `vPortfolioApi.listMessages(account.id, undefined)` (`:90`) → `GET /listing-messages?accountId=…`, grouped by `listingId || '__direct__'`.
- **Load (active thread):** `vPortfolioApi.listMessages(account.id, isDirect ? "direct" : activeListing!.id)` (`:170`) → `GET /listing-messages?accountId=…&listingId=…`. `"direct"` is the API sentinel for NULL `listing_id`. Response cast `{data?: ApiMsg[]}`.
- **Send:** `vPortfolioApi.sendMessage(account.id, isDirect ? null : activeListing!.id, t)` (`:251`) → `POST /listing-messages` body `{accountId, listingId, body}`. Returns a single `ApiMsg` (not wrapped in `.data`). `listingId:null` ⇒ direct-thread message.
- **Listing-specific OR direct:** both. `isDirect = !activeListing` (`:64`); a thread dropdown flips between the direct thread (`'__direct__'`) and one option per listing.
- **Read receipts:** **NOT wired to backend.** `markMessageRead` exists in the client (`PATCH /listing-messages/:id/read`, `client.ts:831`) but is **never called**. Unread state uses an in-memory `window.vRealtime` tracker that is explicitly guarded as absent in the new app:
  - `:226-227` `// GUARDED: window.vPortfolioApi.onEvent does not exist in the new app. // Access it defensively and no-op when absent.`
  - `:261` `// GUARDED: window.vRealtime does not exist in the new app.`
  - `:417-418` `// GUARDED: window.vRealtime does not exist in the new app. When absent, the hook returns an empty Set and never subscribes.`
  - `:162` `// (Push-style updates are a future Phase 6 concern.)`
  - No polling (`:160-162`).

**Backend gap:** real unread/read-receipt + live updates need a server source. Today there is no unread persistence the frontend reads — `useListingUnreadSet` returns an empty Set without `window.vRealtime`.

### 2.6 Bulk action buttons (Suggest / Email / Tour / Print)

A whole-file grep of `ListingMarketingPanes.tsx` for `vPortfolioApi|vDotnetApi|vApi|fetch(|SendGrid` returns **no matches**. Only Tour reaches the backend, indirectly via the injected `persistPflioChange` prop.

| Button | Component | Backend? | Detail |
|---|---|---|---|
| **Suggest** | `SuggestListingsPane` (`:136-330`) | **No** | "Send" button has no `onClick` (`:252-256`). Renders an HTML email preview only. `vPortfolioApi.suggestListing` (`client.ts:819`, `POST /saved-listings` status `'Suggested'`) exists but is **never called** — intended-but-unwired. |
| **Email** | `EmailMarketingPane` (`:350-631`) | **No** | "Send" button has no `onClick` (`:577-580`). Live HTML email preview; footer says "Sent from Real Estate CRM" but nothing sends. No SendGrid/fetch. Intended send would presumably POST to an email service. |
| **Tour** | `TourPane` (`:1120-1422`) | **Yes (indirect)** | `handleSave` (`:1206-1244`): (1) `onLogActivity(rec)` with a Tour activity (`{t:'Tour',sub:'Scheduled',status:'planned',l,subject,m}`) → `vApi.createActivity`; (2) per stop, `persistPflioChange({uiStatus:'Go Tour', …})` (skips `/toured\|contracted/i`) → `PATCH`/`POST /saved-listings`. Own client-side PDF export. |
| **Print** | `PrintMarketingPane` (`:661-1118`) | **No** | Client-side `html2canvas`+`jsPDF` → `doc.save()`. Caps: complete=10, other=30 listings. No server. |

### 2.7 Saved searches section

Not rendered in PortfolioTab (see §2.1). In `ListingsTab`: loaded `listSavedSearches(accountId)` (`:1018`, errors degrade to empty), applied locally from `s.criteria` (keys `price/beds/baths/sqft/types`), deleted `deleteSavedSearch` (`:1034`), created via `SaveSearchModal` → `createSavedSearch(account.id, title, {price,beds,baths,sqft,types}, alert?'daily':'off')` (`:720`).

### 2.8 Filter / sort options

- **Filter:** one — `PortfolioFilter` on portfolio **status** (`pflioFilter`). Applied client-side (`:1268-1277`). **Maps directly to a backend param:** `listSavedListings(accountId, status?)` already accepts `status` (`client.ts:817` → `/saved-listings?accountId=&status=`), so `toApiStatus(pflioFilter)` is the query value once wired.
- **Sort:** `togSort` sets `sk`/`sd`; comparator `sortListings` (`:902-912`) supports `price, beds, sqft, type, laAct`, default → address. (`pflio` header is clickable but falls through to address order — no `pflio` case.) Purely client-side; no API sort param today.

### 2.9 Verbatim comments (PortfolioTab region)

No literal `TODO`/`FIXME`/`SCAFFOLD` tokens. Notable intent comments:
- `:1218-1220` section banner "PortfolioTab — shows only this contact's saved listings (Portfolio API)".
- `:1258-1260` the `effPflio` precedence comment (quoted in §2.2).
- `:1291-1292`:
```
{/* Toolbar — toggle left · centered count · filter right (mirrors crm/js/listings.jsx PortfolioTab).
    Legacy renders no "Live Portfolio" banner here (LivePortfolioPanel is a dead component there). */}
```

---

## Section 3: General

### 3.1 Everything currently stubbed / non-functional / awaiting backend

1. **Listing inventory** — entirely mock `LISTING_DATA`; no live search call (both tabs). Wire to `vListingsApi.list` or `vDotnetApi.getListings`.
2. **CRM annotations on the Listings tab** (showings / notes / expenses / instructions) — the request's premise; **not displayed and not called.** `vDotnetApi` methods exist (Appendix A) but are unwired; the tab has no UI for them yet.
3. **Bulk Suggest** — "Send" button inert (`ListingMarketingPanes.tsx:252-256`); should call `vPortfolioApi.suggestListing` / `POST /saved-listings`.
4. **Bulk Email** — "Send" button inert (`:577-580`); no email backend wired.
5. **Chat read receipts / unread badges / live updates** — guarded out (`window.vRealtime` / `vPortfolioApi.onEvent` absent); `markMessageRead` never called.
6. **Portfolio account match by email (1+N)** — works but inefficient; `/portfolio-users/by-contact/:cid` is the intended replacement.
7. **Dead components** in `ListingsTab.tsx`: `LivePortfolioPanel` (`:531-562`), `LiveSavedSearchesPanel` (`:443-528`), `BulkPaneShell` (`:625-661`) — defined, never rendered.
8. **Amenities / Acres filters** — collected by `<ListingsToolbar>` but ignored by the result filter.
9. **Frontend↔backend portfolio route mismatch** — see top note; the entire `vPortfolioApi` surface targets pre-affinity-refactor routes.

### 3.2 Shape of the "portfolio user"/account object expected

The frontend expects `PortfolioAccount` / `PortfolioMember` (`client.ts:787-788`):
```ts
interface PortfolioAccount { id: string; name?: string; [k: string]: unknown; }
interface PortfolioMember  { id?: string; email: string; [k: string]: unknown; }
```
Fields actually accessed in templates/logic:
- account: `acct.id` / `account.id` / `portfolioAccount.id` (passed to `listSavedListings`, `createSavedSearch`, the `POST /saved-listings` body, chat, panes); `account.id.slice(0,8)` for display in the dead `LivePortfolioPanel`.
- member: `m.email` (lowercased/trimmed for the contact match).
- `SavedListing`: `r.listingId` (key), `apiRow.status`, `apiRow.id`.
- `SavedSearch`: `s.id`, `s.name`, `s.criteria` (keys `price/beds/baths/sqft/types`).

> Only `id` (account), `email` (member), and `{id,listingId,status}` (saved listing) are hard requirements today; everything else is `[k: string]: unknown` (untyped passthrough). Backend can return richer objects safely.

### 3.3 How the tab identifies which portfolio user belongs to the contact

**By email** (not contact id): `listAccountsForAgent()` → for each account, `getAccountMembers(acct.id)` → first member whose `email` (lowercased/trimmed) equals the contact's `email` wins (`ListingsTab.tsx:49-84`, quoted §2.3). If `contact.email` is empty, no account is resolved and all writes go local-only.

**Recommended:** switch to develop's `GET /portfolio-users/by-contact/:cid` (`routes/portfolio-users.ts:80`) keyed on `contact.id`, eliminating the 1+N member scan and the email-collision risk.

### 3.4 SCAFFOLD / pending-backend comments (verbatim)

All quoted inline above. Roundup: `ListingsTab.tsx:620-624` (BulkPane stubs), `:1010-1012` (saved-search degrade), `:1258-1260` (effPflio precedence), `:1291-1292` (PortfolioTab toolbar); `ContactDetail.tsx:1-5` (stale "8 tabs are placeholders" header), `:1012` ("no-op stub"); `ListingChatPanel.tsx:162,226-227,261,417-418` (GUARDED realtime / Phase 6); `lib/listingData.ts:1-3` (mock-MLS replace-with-fetch). No literal `TODO`/`FIXME`/`SCAFFOLD` string tokens exist in any of these files.

---

## Appendix A — API client method reference (verbatim)

> Source: `crm/app/src/api/client.ts`. There are **five** client objects: `vApi`, `vSocialApi`, `vListingsApi`, `vPortfolioApi`, `vDotnetApi` (installed on `window.*`, `:846-856`).

### Base URLs & headers
```ts
const CRM_BASE      = () => window.VELOCITY_API_BASE          ?? '/api';            // :45
const PORTFOLIO_BASE= () => window.VELOCITY_PORTFOLIO_API_BASE?? '/portfolio-api';  // :46
const DOTNET_BASE   = () => window.VELOCITY_DOTNET_API_BASE   ?? '/dotnet-api';     // :112
```
- `crmFetch` (vApi/vSocialApi/vListingsApi) — `Authorization: Bearer <token>` when present; in dev adds `X-Dev-Org-Id`/`X-Dev-Agent-Id`; 401 → logout+`/login`. (`:62-80`)
- `dotnetFetch` (vDotnetApi) — same headers; **path strings start with `/api/...`, so effective URL is `/dotnet-api/api/...`**. (`:119-130`)
- `portfolioFetch` (vPortfolioApi) — requires an authenticated user; headers `X-Portfolio-Auth-Type: agent` + `X-Portfolio-Agent-Id: <user.id>` (NO Bearer, NO dev headers); non-ok throws `Portfolio HTTP <status>` (no 401 redirect). (`:91-101`)

### `vDotnetApi` (prefix `/dotnet-api`, paths begin `/api/`) — **the Listings-tab CRM-annotation surface (unwired)**
```
getContacts({from?,to?,search?,status?}) → GET /api/contacts            // :203
getContact(id) → GET /api/contacts/:id                                   // :212
updateContact(id, patch) → PATCH /api/contacts/:id                       // :218
createContact(data) → POST /api/contacts                                 // :220
deleteContact(id) → DELETE /api/contacts/:id                             // :222
getListings({view?,from?,to?,keyword?,status?,priceMin?,priceMax?,beds?,baths?,sqftMin?,sqftMax?,propertyType?}) → GET /api/listings   // :226
getListing(id) → GET /api/listings/:id                                   // :250
getListingSearchFilters() → GET /api/listings/search-filters            // :252
getListingShowings(listingId?) → GET /api/listing-crm/showings           // :256
createListingShowing(data) → POST /api/listing-crm/showings              // :258
updateListingShowing(id, data) → PATCH /api/listing-crm/showings/:id     // :260
deleteListingShowing(id) → DELETE /api/listing-crm/showings/:id          // :262
getListingInstruction(listingId) → GET /api/listing-crm/instructions/:listingId   // :264
upsertListingInstruction(listingId, data) → PUT /api/listing-crm/instructions/:listingId  // :266
getListingNotes(listingId) → GET /api/listing-crm/notes?listingId=       // :268
createListingNote(data) → POST /api/listing-crm/notes                    // :270
updateListingNote(id, data) → PATCH /api/listing-crm/notes/:id           // :272
deleteListingNote(id) → DELETE /api/listing-crm/notes/:id                // :274
getListingExpenses(listingId) → GET /api/listing-crm/expenses?listingId= // :276
createListingExpense(data) → POST /api/listing-crm/expenses              // :278
deleteListingExpense(id) → DELETE /api/listing-crm/expenses/:id          // :280
getListingExpenseCategories() → GET /api/listing-crm/expenses/categories // :282
getTasks({contactId?,limit?}) → GET /api/tasks                           // :285
createTask({contactId?,title,dueAt?}) → POST /api/tasks                   // :292
updateTask(id,{title?,dueAt?,completedAt?}) → PATCH /api/tasks/:id        // :294
deleteTask(id) → DELETE /api/tasks/:id                                    // :296
getDeals({contactId?,limit?}) → GET /api/deals                           // :299
createDeal({contactId?,title,value?,stage?,closeDate?,notes?}) → POST /api/deals  // :306
updateDeal(id, patch) → PATCH /api/deals/:id                             // :308
deleteDeal(id) → DELETE /api/deals/:id                                    // :310
getNotes(contactId,{from?,to?}) → GET /api/contacts/:contactId/notes      // :313
createNote(contactId, body) → POST /api/contacts/:contactId/notes         // :321
deleteNote(contactId, noteId) → DELETE /api/contacts/:contactId/notes/:noteId  // :323
getCampaigns(contactId) → GET /api/contacts/:contactId/campaigns          // :326
```

### `vPortfolioApi` (prefix `/portfolio-api`)
```
get(path, params?)  / post(path, body?) / patch(path, body?) / delete(path)   // :795-798 generic escape-hatch
health() → GET /health                                                         // :799
listAccountsForAgent() → GET /accounts/by-agent                                // :802
getAccountsByAgent()   → GET /accounts/by-agent                                // :803
getAccountMembers(accountId) → GET /accounts/:accountId/members                // :804
listSavedSearches(accountId,{includeArchived?}) → GET /saved-searches          // :807
createSavedSearch(accountId,name,criteria,alertFrequency?) → POST /saved-searches  // :809
updateSavedSearch(id,patch) → PATCH /saved-searches/:id                        // :811
deleteSavedSearch(id) → DELETE /saved-searches/:id                             // :813
listSavedListings(accountId,status?) → GET /saved-listings                     // :817
suggestListing(accountId,listingId,notes?) → POST /saved-listings (status 'Suggested')  // :819
setListingStatus(id,status) → PATCH /saved-listings/:id  body {status}         // :821
deleteSavedListing(id) → DELETE /saved-listings/:id                            // :823
listMessages(accountId,listingId?) → GET /listing-messages                     // :827
sendMessage(accountId,listingId,body) → POST /listing-messages                 // :829
markMessageRead(id) → PATCH /listing-messages/:id/read                         // :831
listNotifications(unread?) / notificationsUnreadCount() / markNotificationRead(id) / markAllNotificationsRead()  // :835-839
```

### `vListingsApi` (prefix `/api`) & `vApi` & `vSocialApi`
```
vListingsApi.list(filters) → GET /api/listings ({data,total,page,limit})       // :774
vListingsApi.get(id) → GET /api/listings/:id                                    // :783
vApi.createActivity(a) → POST /api/activities  (used by Tour/onLogActivity)     // :632
vApi.getActivities({contactId?,limit?}) → GET /api/activities                   // :561
// vSocialApi: social-posts/social-marketing surface — not used by these tabs.  // :679-762
```

## Appendix B — Exported types (verbatim, `client.ts`)
```ts
// :787-790
interface PortfolioAccount { id: string; name?: string; [k: string]: unknown; }
interface PortfolioMember  { id?: string; email: string; [k: string]: unknown; }
interface SavedListing     { id: string; listingId: string; status: string; notes?: string; [k: string]: unknown; }
interface SavedSearch      { id: string; name: string; criteria: Record<string, unknown>; alertFrequency?: string; [k: string]: unknown; }
```
```ts
// ListingChatPanel.tsx:8-15
interface ApiMsg { id: string; body: string; createdAt: string; listingId?: string | null; authorAgentId?: string | null; authorUserId?: string | null; }
```
> Note: `ApiTask`, `ApiDeal`, `ApiContactNote`, `ApiContactCampaign`, `ApiContactRecord`, `ContactToApiInput`, `ActivityToApiInput` are also exported (`client.ts:141-199, 404-466`) but belong to the Tasks/Deals/Notes/Campaigns tabs, not Listings/Portfolio. Types named in the request but **not present** in the codebase: `SavedEntry`, `Message`, `ListingDocument` (the new affinity routes define these server-side; the frontend has no matching types yet).

## Appendix C — Mock data (`lib/listingData.ts`)
```ts
interface Listing { id; addr; city; price:number; beds:number; baths:number; sqft:number;
                    type; status; pflio; laIc; laDt; laAct }   // :5-19
LISTING_DATA = [ …30 mkL(...) rows… ]   // :101-132
LD_PP = 15                               // :134  (page size)
PFLIO_OPTIONS = ['Suggested','Interested','Go Tour','Toured','Uninterested']  // :31
PFLIO_CFG  // :21-29  status → {c,bg} colors (incl. 'Contracted','Not Interested')
LST_STAT_CLR // :48-55  listing-status → color
LAIC_TO_TYPE // :43-46  last-action icon → activity type
```
