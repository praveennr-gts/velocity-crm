# Listings Module — Backend Specification
## Velocity CRM: Upgraded Port of ListingsHandler.ashx.cs

> This document maps every action from the legacy `ListingsHandler.ashx.cs`
> (59 actions, 2,056 lines) to the new Velocity CRM backend architecture.
> The data source is the **same Elasticsearch cluster** as the legacy system.
> The split between CRM-specific data (notes, showings, expenses) and ES-sourced
> listing data is preserved and made explicit.

---

## Architecture Overview

### Data Source Split

```
┌────────────────────────────────────────────────────────────────┐
│  ELASTICSEARCH (shared with legacy CRM + BWS)                  │
│  Read-only for CRM — MLS data, market data, listing details    │
│                                                                 │
│  Indices:                                                       │
│    listings          → active MLS listings                     │
│    offline_listings  → offline/manual listings                 │
│    (expired, pocket  → derived or separate indices)            │
└────────────────────────────────────────────────────────────────┘
          ↑ ES queries (read)
          │
┌─────────┴──────────────────────────────────────────────────────┐
│  .NET API (Velocity CRM backend)                               │
│  Orchestrates ES reads + PostgreSQL reads/writes               │
│                                                                 │
│  /api/listings/*    → listing searches, details, ES queries    │
│  /api/showings/*    → showing scheduling (PostgreSQL)          │
│  /api/listing-notes/*  → listing notes (PostgreSQL)           │
│  /api/listing-expenses/* → expense tracking (PostgreSQL)      │
│  /api/listing-instructions/* → showing instructions (PG)      │
│  /api/pocket-listings/*  → pocket listings (PostgreSQL)        │
│  /api/cross-marketing/*  → cross-marketing (PostgreSQL)        │
└────────────────────────────────────────────────────────────────┘
          ↑
┌─────────┴──────────────────────────────────────────────────────┐
│  PostgreSQL (velocity DB)                                       │
│  CRM-owned data only — showings, notes, expenses, config       │
│                                                                 │
│  New tables needed: (see Section 5)                            │
│    listing_showings, listing_notes, listing_expenses,          │
│    listing_instructions, pocket_listings,                      │
│    listing_cross_marketing, listing_quick_look                 │
└────────────────────────────────────────────────────────────────┘
```

### CRM vs BWS Separation

| Concern | CRM (Velocity) | BWS (Broker Website) |
|---|---|---|
| Listing search | Agent/company/MLS context | Public portal search |
| Field set | Full CRM fields + analytics | Public-facing fields only |
| Auth | JWT agent auth | Session/anonymous |
| Write path | Notes, showings, expenses in PostgreSQL | Property website config |
| ES read filter | `FilterType.AgentListings` (scoped) | `FilterType.Public` |
| BWS actions | ❌ Not in Velocity scope | Property websites, CSPW |

**Rule:** Do NOT implement BWS-specific actions (property websites, coming soon property websites) in the Velocity CRM API. Those belong to a separate BWS service.

---

## Section 1: Listing Read Actions (ES-backed)

All listing search endpoints query Elasticsearch. The `.NET` service holds the ES query builder logic. The agent's `orgId` and `agentId` scope every query.

### 1.1 Core listing views

| Legacy action | New endpoint | ES index | Filter type | Notes |
|---|---|---|---|---|
| `ViewMyListings` | `GET /api/listings?view=mine&type=active` | `listings` | `AgentListings` | Include team members if feature enabled |
| `ViewMyListings (offline)` | `GET /api/listings?view=mine&type=offline` | `offline_listings` | `AgentListings` | |
| `ViewCompanyListings` | `GET /api/listings?view=company` | `listings` | `CompanyListings` | |
| `ViewSoldListings` | `GET /api/listings?view=sold` | `listings` | `AgentSoldListings` | |
| `ViewMlsListings` | `GET /api/listings?view=mls` | `listings` | `MlsListings` | |
| `ViewAll (active)` | `GET /api/listings?view=all&type=active` | `listings` | `AgentListings` | |
| `ViewAll (expired)` | `GET /api/listings?view=all&type=expired` | `listings` | `AgentListings` | Feature flag: `enableExpiredListings` |
| `ViewAll (local)` | `GET /api/listings?view=local` | `listings` | `AgentListings` | Filter by primary service area |
| `ViewAll (offline)` | `GET /api/listings?view=all&type=offline` | `offline_listings` | `AgentListings` | |
| `ViewSharedListings` | `GET /api/listings?view=shared` | `listings` | `AgentListings` | ES filter: `sharedListings: true` |
| `ViewContractSignedListings` | `GET /api/listings?view=contract` | `listings` | `AgentListings` | ES filter: `marketstatus: Under Contract;Contract Pending` |
| `ViewTemporaryOffMarketListings` | `GET /api/listings?view=temp-off-market` | `offline_listings` | `AgentListings` | ES filter: `marketstatus: Temporarily Off Market` |
| `ViewSirNetworkListings` | `GET /api/listings?view=sir-network` | `listings` | — | ES filter: `sirnetworklistings: true` |

### 1.2 Single listing lookup

| Legacy action | New endpoint | Notes |
|---|---|---|
| `GetListingByMlsId` | `GET /api/listings/by-mls/:mlsId?type=1` | ES single doc lookup by MLS ID |

### 1.3 Common query parameters (all listing views)

```
priceMin, priceMax     → ES range filter
beds, baths            → ES term filter  
propertyType           → ES term filter
location / zipcode     → ES geo or term filter
keyword                → ES full-text search
from, size             → ES pagination
orderBy, asc           → ES sort
searchByAddressTerm    → ES address search
```

### 1.4 Excluded ES fields (list views)
```
description.details.full   ← always exclude — large field, only include in detail view
```

### 1.5 Pocket listings (PostgreSQL)

Pocket listings (private/off-market) are stored in PostgreSQL, NOT in Elasticsearch.

| Legacy action | New endpoint | Storage |
|---|---|---|
| `AddPocketListing` | `POST /api/pocket-listings` | PostgreSQL |
| `UpdatePocketListing` | `PATCH /api/pocket-listings/:id` | PostgreSQL |
| `DeletePocketListing` | `DELETE /api/pocket-listings/:id` | PostgreSQL |
| `PocketListingDetail` | `GET /api/pocket-listings/:id` | PostgreSQL |
| `ViewAll (pocket)` | `GET /api/pocket-listings` | PostgreSQL |

---

## Section 2: Showing Management (PostgreSQL)

All showing data lives in PostgreSQL. When a new showing agent is created, a CRM Contact record is created simultaneously with type `ShowingAgent`.

| Legacy action | New endpoint | Notes |
|---|---|---|
| `AddShowing` | `POST /api/showings` | Can create new Contact if agentId = null |
| `UpdateShowing` | `PATCH /api/showings/:id` | Can create new Contact |
| `DeleteShowing` | `DELETE /api/showings/:id` | Soft delete |
| `GetShowings` | `GET /api/showings?listingId=:id` | For a specific listing |
| `GetAllShowings` | `GET /api/showings` | All agent's showings |
| `GetInstructions` | `GET /api/listing-instructions/:listingId` | Showing access instructions |
| `UpdateInstructions` | `PUT /api/listing-instructions/:listingId` | |
| `GetShowingAgents` | `GET /api/contacts?type=showing-agent` | Contacts with ShowingAgent type |

### Request body: AddShowing
```json
{
  "listingId": "string",
  "startDate": "ISO 8601",
  "endDate": "ISO 8601",
  "contactId": "uuid | null",
  "status": 1,
  "note": "string",
  "listingAgentId": "string",
  "buyer": "string",
  "newAgent": {
    "firstName": "string",
    "lastName": "string",
    "email": "string",
    "phone": "string",
    "company": "string"
  }
}
```

---

## Section 3: Listing Notes (PostgreSQL)

| Legacy action | New endpoint |
|---|---|
| `AddListingNote` | `POST /api/listing-notes` |
| `GetListingNotes` | `GET /api/listing-notes?listingId=:id` |
| `UpdateListingNote` | `PATCH /api/listing-notes/:id` |
| `DeleteListingNote` | `DELETE /api/listing-notes/:id` |

---

## Section 4: Listing Expenses (PostgreSQL)

| Legacy action | New endpoint |
|---|---|
| `AddListingExpense` | `POST /api/listing-expenses` |
| `GetListingExpense` | `GET /api/listing-expenses?listingId=:id` |
| `DeleteListingExpense` | `DELETE /api/listing-expenses/:id` |
| `GetListingExpenseCategories` | `GET /api/listing-expenses/categories` |

---

## Section 5: Listing Multimedia & Enhancement (ES write)

These update listing data in Elasticsearch. The CRM writes back to ES after enhancement.

| Legacy action | New endpoint | ES operation |
|---|---|---|
| `EnhanceListing` | `PATCH /api/listings/:id/enhance` | ES update: multimedia + description |
| `GetListingMultimedia` | `GET /api/listings/:id/multimedia` | ES read: photos, virtual tour, video tour |

### Multimedia types
```
Type 1  → Photos
Type 16 → Virtual Tour URL
Type 32 → Video Tour URL
```

---

## Section 6: Daily QuickLook (PostgreSQL)

| Legacy action | New endpoint |
|---|---|
| `AddRemoveListingForDailyQuickLook` | `POST /api/listings/:id/quick-look` (toggle) |
| `GetListingsDailyQuickLookConfig` | `POST /api/listings/quick-look/config` (batch) |
| `GetDailyQuickLookListingsByRegion` | `GET /api/listings/quick-look?region=:r` |

---

## Section 7: Cross-Marketing (PostgreSQL + Notifications)

When a listing is shared for cross-marketing, a notification is sent to the target agent(s) containing the listing URL.

| Legacy action | New endpoint |
|---|---|
| `AddRemoveListingForCrossMarketing` | `POST /api/cross-marketing` |
| `GetListingForCrossMarketing` | `GET /api/cross-marketing?listingId=:id` |
| `CheckIfCrossMarketingIsAvailableForListing` | `GET /api/cross-marketing/available?listingId=:id` |
| `CheckIfCrossMarketingListingIsShared` | `GET /api/cross-marketing/shared?listingId=:id` |
| `GetCrossMarketingListings` | `GET /api/cross-marketing/listings` |
| `UpdateCrossMarketingEBlastDate` | `PATCH /api/cross-marketing/:id/eblast-date` |

---

## Section 8: Marketing Package (PostgreSQL)

| Legacy action | New endpoint |
|---|---|
| `RequestMarketingPackage` | `POST /api/listing-marketing-requests` |
| `GetListingMarketingRequest` | `GET /api/listing-marketing-requests?listingId=:id` |

---

## Section 9: Analytics & Market Data (ES + external)

| Legacy action | New endpoint | Data source |
|---|---|---|
| `GetListingImpressionsReportData` | `GET /api/listings/:id/impressions` | PostgreSQL (analytics) |
| `GetMarketPulseData` | `GET /api/market-pulse?zipcode=:zip` | External / PostgreSQL |
| `GetSearchFilters` | `GET /api/listings/search-filters?type=active` | PostgreSQL (config) |
| `GetListingCalendarEvents` | `GET /api/listings/:id/calendar-events` | PostgreSQL (drip calendar) |
| `GetRegionalCorporateAddress` | `GET /api/listings/corporate-address` | PostgreSQL (config) |
| `AppendRecordLookup` | `POST /api/listings/:id/record-lookup` | PostgreSQL |

---

## Section 10: PostgreSQL Schema (new tables)

```sql
-- Showings
CREATE TABLE listing_showings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL REFERENCES organizations(id),
  agent_id        UUID NOT NULL REFERENCES agents(id),
  listing_id      TEXT NOT NULL,          -- ES listing ID
  contact_id      UUID REFERENCES contacts(id),  -- showing agent
  listing_agent_id TEXT,
  buyer           TEXT,
  start_date      TIMESTAMPTZ NOT NULL,
  end_date        TIMESTAMPTZ NOT NULL,
  status          INTEGER NOT NULL DEFAULT 1,
  note            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

-- Showing Instructions
CREATE TABLE listing_instructions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL REFERENCES organizations(id),
  agent_id        UUID NOT NULL REFERENCES agents(id),
  listing_id      TEXT NOT NULL UNIQUE,
  if_active       BOOLEAN NOT NULL DEFAULT true,
  if_vacant       BOOLEAN NOT NULL DEFAULT false,
  showing_instruct INTEGER,
  entry_instruct  INTEGER,
  instruct_details TEXT,
  note            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Listing Notes
CREATE TABLE listing_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id),
  agent_id    UUID NOT NULL REFERENCES agents(id),
  listing_id  TEXT NOT NULL,
  note        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);

-- Listing Expenses
CREATE TABLE listing_expenses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id),
  agent_id    UUID NOT NULL REFERENCES agents(id),
  listing_id  TEXT NOT NULL,
  expense_date DATE NOT NULL,
  category    TEXT NOT NULL,
  amount      NUMERIC(12,2) NOT NULL,
  comments    TEXT,
  attachments TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);

-- Pocket Listings
CREATE TABLE pocket_listings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id),
  agent_id    UUID NOT NULL REFERENCES agents(id),
  data        JSONB NOT NULL,   -- flexible schema matching legacy pocket listing fields
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK (status IN ('active','matched','deactivated')),
  matched_listing_id TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);

-- Quick Look
CREATE TABLE listing_quick_look (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id),
  agent_id    UUID NOT NULL REFERENCES agents(id),
  listing_id  TEXT NOT NULL,
  region      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (agent_id, listing_id)
);

-- Cross Marketing
CREATE TABLE listing_cross_marketing (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id),
  owner_agent_id UUID NOT NULL REFERENCES agents(id),
  listing_id  TEXT NOT NULL,
  shared_with JSONB,           -- array of agent IDs or "global"
  is_global   BOOLEAN NOT NULL DEFAULT false,
  eblast_date DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_agent_id, listing_id)
);
```

---

## Section 11: Permission Model

Map legacy `PermissionKey` to Velocity's role-based system:

| Legacy PermissionKey | Velocity role check | Endpoint |
|---|---|---|
| `ViewMylisting` | agent scope (default) | All `/api/listings?view=mine` |
| `ViewCompanyListing` | `broker` or `admin` role | `?view=company` |
| `ViewSoldListings` | agent scope | `?view=sold` |
| `ViewMlsListing` | `mls_enabled` feature flag | `?view=mls` |
| `ViewSharedListings` | `shared_listings` feature flag | `?view=shared` |
| `ViewContractSignedListing` | `contract_listings` feature flag | `?view=contract` |
| `ScheduleShowings` | agent scope (default) | `POST /api/showings` |
| `ViewMarketPulseData` | `market_pulse` feature flag | `GET /api/market-pulse` |

---

## Section 12: Feature Flags

These legacy feature flags must be preserved as agent/org-level configuration:

```
enableViewTeamMembersListings    → include team members' listings in agent views
enableExpiredListings            → show expired listing tab
enableSharedListings             → show shared listings tab
enableContractSignedListings     → show under-contract tab
enableTemporaryOffMarketListings → show temporarily off-market tab
EnableSIRNetworkListings         → show SIR Network listings tab
enableCrossMarketing             → enable cross-marketing feature
```

Store in existing `configuration` or a new `agent_feature_flags` table.

---

## Section 13: ES Field Mapping (Legacy → Velocity)

Key ES fields the CRM reads from the shared listings index:

```
ES field                → CRM display name
id                      → listing ID (string key)
addresses.country       → Country
addresses.city          → City
addresses.state         → State
addresses.zip           → Zip
addresses.street        → Street Address
features.bedrooms       → Beds
features.bathrooms      → Baths
features.squareFeet     → Sq Ft
prices.listPrice        → List Price
prices.soldPrice        → Sold Price
meta.website            → Property Website URL
meta.mlsId              → MLS Number
meta.listDate           → List Date
meta.soldDate           → Sold Date
marketstatus            → Market Status (Active/Sold/Under Contract/etc.)
description.details.full → Full Description (exclude from list views)
multimedia.photos[]     → Photo URLs
multimedia.virtualTour  → Virtual Tour URL
multimedia.videoTour    → Video Tour URL
agent.idAgent           → Agent ID (for agent filtering)
agent.idOffice          → Office ID
sharedListings          → Is shared (bool)
sirnetworklistings      → Is SIR Network (bool)
channel                 → Listing channel (MLS, Manual, etc.)
```

---

## Section 14: Implementation Priority

### Phase 2 (now — core CRM functionality)
1. `GET /api/listings` — listing search (ViewMyListings, ViewAll variants)
2. `GET /api/listings/:id` — single listing detail
3. `GET /api/listings/search-filters` — filter options
4. Showings CRUD
5. Listing notes CRUD

### Phase 3 (next sprint)
6. Listing expenses
7. Pocket listings
8. Showing instructions
9. Daily QuickLook
10. Multimedia / EnhanceListing

### Phase 4 (later)
11. Cross-marketing
12. Marketing package requests
13. Market pulse / analytics
14. Calendar events integration

---

## Section 15: What NOT to build in Velocity CRM

These legacy actions belong to the BWS (Broker Website System) and should not be implemented in the Velocity CRM API:

- `CreatePropertyWebsiteRequest` / `GetPropertyWebsite` / `GetPropertyWebsiteThemes`
- `GetPropertyWebsiteForMainNav` / `ExtendPropertyWebsiteExpirationDate`
- `CreateComingSoonPropertyWebsiteRequest` / `GetComingSoonPropertyWebsite`
- `MatchActiveListing` / `Deactivate` / `GetMatchedActiveListings`

These are BWS responsibilities. The Velocity CRM API should expose a read-only
link to the property website URL if one exists, but not manage the website itself.

---

*Document owner: Jeya (backend)*
*Source: `H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.LeadManagement\ajax\ListingsHandler.ashx.cs`*
*Last updated: 2026-06-04*
