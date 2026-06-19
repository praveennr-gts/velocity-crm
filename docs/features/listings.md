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

## Section 14: User Account Context (agents table — verified)

### Phase 1 columns (migration 0025 — applied)

The `agents` table now has these fields populated from `AppUser_Contexts`:

| PostgreSQL column | Legacy source | Example value |
|---|---|---|
| `id_account_group` | `AppUser_Contexts.IdAccountGroup` | `170` |
| `id_account` | `AppUser_Contexts.IdAccount` | `82278` |
| `id_agent_legacy` | `AppUser_Contexts.IdAgent` | `82278-aux0000003` |
| `id_website` | `Configuration_AccountGroupCRMUrlAssociation.IdWebsite` | `170` |
| `account_hierarchy` | `AppUser_Contexts.AccountHierarchy` | `170/165/2/169/82268/82278` |

The `organizations` table has:

| Column | Example |
|---|---|
| `id_account_group` | `170` |
| `id_website` | `170` |

### How these fields drive ES queries

```
GET /api/listings?view=mine
→ ES filter: agents[].id = agent.id_agent_legacy      ("82278-aux0000003")
→ ES alias:  listings-website-christies-{id_website}-*  ("listings-website-christies-170-*")

GET /api/listings?view=company
→ ES filter: scope by account_hierarchy             ("170/165/2/169/82268/82278")
→ ES alias:  same

GET /api/listings?view=mls
→ ES filter: meta.dataSourceType = "Local MLS Listings"
→ ES alias:  same
```

### Phase 2 gaps (future migrations)

| Missing | Impact | Migration |
|---|---|---|
| `agent_contexts` table (multi-context per agent) | Agents in multiple offices | 0026 |
| Team membership table | `ViewMyListings` team option | 0027 |
| `website_feature_flags` table | Gate listing view tabs per website | 0028 |
| `AppUser_ServiceAreas` data | `ViewAll (type=local)` | 0029 |

---

## Section 15: Implementation Priority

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

---

## Section 16: Elasticsearch Index Configuration (from legacy source review)

### ES Indices (verified from `Configuration_ElasticSearch` table)

| Index | ElasticSearchType enum | Config property | Primary DB source | Document class |
|---|---|---|---|---|
| `listings-website-{idWebsite}-*` | `Listings` | `Uri_Listings` + `Alias_Listings` | MLS + CRM enter-listings | `ListingESInfo` |
| `offline-listings` | `OfflineListings` | `Uri_OfflineListings` + `Alias_OfflineListings` | `Listing_PocketListing` table | `ListingESInfo` (same) |

- **ES Host:** `http://aws-smes-affinity-prod.gabriels.net` (single host, per `Configuration_ElasticSearch`)
- **Alias pattern for listings:** `listings-website-{idWebsite}-*` (e.g. `listings-website-170-*`) — per-website
- **Default/global alias:** `listings-*` (IdWebsite = 0)
- **Offline listings alias:** `offline-listings` (shared across all websites)
- Configuration is stored **per `IdWebsite`** in `Configuration_ElasticSearch` table, NOT hardcoded
- Cached with key: `ElasticSearchConfigurationInfo_{IdWebsite}`
- Library: NEST (Elasticsearch.Net)

### Listing ID Format (verified from real data)

```
Format:  {IdAccountGroup}-l-{IdAccount}-{mlsCode}
Example: 756-l-757-dcdc2243598
         857-l-702-6cz6lk
         510-l-544-72_a11752720

Components:
  IdAccountGroup  → broker/company ID
  l               → literal separator
  IdAccount       → office/account ID
  mlsCode         → MLS-derived code (alphanumeric)
```

This ID is used as the ES document `_id` AND as the FK in all SQL Server listing tables (`Listing_ShowingEvent.IdListing`, `Listing_Note.IdListing`, etc.).

### ES Document Structure (`ListingESInfo` → JSON field mappings)

```
Root document:
  _id              → listing ID (string)
  advertiser       → { name, listingUrl, listingAttribution, listingCourtesyText }
  agents[]         → [{ id, name }]
  backfill         → { wLevel30[] }     ← SIR Network classification
  broker           → { id }
  addresses[]      → [{
    street, streetDisplay, full, zip,
    regions: { country, state, city, county, neighborhood }
  }]
  description      → { details: { full } }  ← EXCLUDE on list views
  features         → {
    bedrooms,
    baths: { full, partial, combined },
    parkingTypes[], petPolicies[], propertyType[],
    popularFeatures[], lifeStyleTypes[]
  }
  flags            → { status[], priceChanged }
  media            → { photos[], virtualTour, videoTour }
  meta             → {
    website, marketStatus, type (channel),
    date: { added, lastUpdated },
    idMLS[], idAgentsShared[], idWeb[], idProperty,
    dataSourceType
  }
  price            → { value }          ← double, for range queries
  size             → {
    interior: { imperial: { value } },  ← sq ft
    lot:      { imperial: { value } }   ← acreage
  }
  openHouses[]     → [{ from, to }]
  rental           → { ... }            ← rental-specific fields
  deletionMark     → bool               ← soft delete
  status           → bool               ← active flag
```

### ES Query Fields (used in filters)

| CRM filter | ES field path |
|---|---|
| Agent listings | `agents[].id` |
| Shared with agent | `meta.idAgentsShared` |
| MLS ID | `meta.idMLS[]` |
| Market status | `meta.marketStatus` (Under Contract, Sold, Temporarily Off Market, etc.) |
| Channel | `meta.type` (Active, Expired, Pocket, etc.) |
| Data source | `meta.dataSourceType` (Broker Listings, Local MLS Listings) |
| SIR Network | `backfill.wLevel30[]` |
| Shared listing | `meta.idAgentsShared` (contains agentId) |
| Price range | `price.value` (double) |
| Beds | `features.bedrooms` (int range) |
| Baths | `features.baths.combined` (int range) |
| Sq ft | `size.interior.imperial.value` (double range) |
| Lot size | `size.lot.imperial.value` (double range) |
| Property type | `features.propertyType[]` |
| Lifestyle | `features.lifeStyleTypes[]` |
| Zip code | `addresses[0].zip` |
| City/State | `addresses[0].regions.city/state` |
| Address keyword | `addresses[0].full` (wildcard) |
| Open house | `openHouses[0].from/to` (nested date range) |

### CRM vs BWS ES Filter Difference

```
CRM:  filters by account hierarchy + agent IDs (scoped per agent/office)
BWS:  filters by idWeb[] (website ID array, public-facing)
```

---

## Section 17: Legacy SQL Server Tables (CRM_Staging → migrate to PostgreSQL)

### Listings-related tables

| SQL Server table | Purpose | PostgreSQL equivalent (Velocity) |
|---|---|---|
| `Listing_PocketListing` | Manually entered offline listings | `pocket_listings` (new) |
| `Listing_ShowingEvent` | Showing appointments | `listing_showings` (new) |
| `Listing_Note` | Listing notes | `listing_notes` (new) |
| `Listing_Expense` | Listing expense tracking | `listing_expenses` (new) |
| `Listing_Instruction` | Showing/entry instructions | `listing_instructions` (new) |
| `Listing_PropertyWebsite` | Property websites (BWS) | ❌ Not in Velocity scope |
| `Listing_EnterListing` | CRM-entered MLS data | Read from ES only in Velocity |

### `Listing_PocketListing` key columns

```sql
IdPocketListing    INT           PK
IdAccountGroup     INT
IdAccount          INT
IdAgent            VARCHAR
Address            NVARCHAR(600)
AddrCity           NVARCHAR(400)
AddrState          NVARCHAR(400)
AddrZip            NVARCHAR(50)
AddrCountry        NVARCHAR(400)
Title              NVARCHAR(200)
Channel            VARCHAR(20)
PropertyType       NVARCHAR(200)
Bedroom            INT
BathsFull          INT
BathsPartial       INT
SqFeetInterior     NVARCHAR(100)
CommentsLong       NVARCHAR(MAX)
Price              VARCHAR(100)
ExpirationDate     NVARCHAR(300)
PropertyThumbnail  NVARCHAR(600)
DataSourceType     VARCHAR(200)
LifeStyle          NVARCHAR(4000)
DateCreated        DATETIME
DateLastUpdated    DATETIME
```

### Key stored procedures (with verified parameter signatures)

**Showings:**
```sql
usp_Listing_CreateShowingEvent
  @IdListing varchar(50), @StartDate datetime, @EndDate datetime,
  @IdContactShowingAgent int, @IdShowingStatusOption int,
  @Note varchar(MAX), @IdListingAgent varchar(200), @Buyer varchar(200)

usp_Listing_UpdateShowingEvent
  @IdShowingEvent int, @StartDate datetime, @EndDate datetime,
  @IdContactShowingAgent int, @IdShowingStatusOption int,
  @Note varchar(MAX), @Buyer varchar(200)

usp_Listing_GetShowingEvent       @IdAccountGroup int, @IdAccount int, @IdAgent varchar(50)
usp_Listing_GetShowingEventById   @IdShowingEvent int
usp_Listing_DeleteShowingEvent    @IdShowingEvent int

usp_Listing_UpdateShowingInstruction
  @IdListing varchar(50), @ActivelyShown char(1), @Vacant char(1),
  @IdShowingInstructionOption int, @IdEntryInstructionOption int,
  @InstructionDetail varchar(MAX), @SpecialNotes varchar(MAX)

usp_Listing_GetShowingInstruction @IdListing varchar(50)
usp_Listing_GetShowingAgents      (no params — returns contacts with ShowingAgent type)
```

**Notes:**
```sql
usp_CRM_CreateListingNote
  @IdListing varchar(50), @Note varchar(MAX),
  @DateCreated datetime, @IdAgent varchar(50)

usp_CRM_UpdateListingNote   @IdNote int, @Note varchar(MAX), @IdAppUserContext int, @IdAgents [table type]
usp_CRM_DeleteListingNote   @IdNote int, @IdAppUserContext int, @IdAgents [table type]
usp_CRM_GetListingNoteById  @IdNote int
```

**Expenses:**
```sql
usp_Listing_CreateExpense
  @IdListing varchar(50), @Category varchar(200), @Amount money,
  @DateCreated datetime, @Comments varchar(MAX), @Attachments varchar(MAX)

usp_Listing_GetExpense    @IdListing varchar(50)
usp_Listing_DeleteExpense @IdListingExpense int
usp_CRM_GetListingExpenseCategories  (no params — returns categories for IdWebsite)
```

**Pocket Listings (key fields from real SP params):**
```sql
usp_Listing_CreatePocketListing
  @IdAppUserContext int, @Address nvarchar(600), @AddrCity nvarchar(400),
  @AddrState nvarchar(400), @AddrStateAbbr nvarchar(100), @AddrZip nvarchar(50),
  @AddrCountry nvarchar(400), @AddrCounty nvarchar(400), @AddrDisplay nvarchar(600),
  @AddrNeighborhood nvarchar(4000), @AddrNeighborhoodPrimary nvarchar(4000),
  @Title nvarchar(200), @Channel varchar(20), @PropertyType nvarchar(200),
  @Bedroom int, @BathsFull int, @BathsPartial int,
  @SqFeetInterior nvarchar(100), @LotSize nvarchar(100),
  @Price varchar(100), @PricePer varchar(100),
  @CommentsLong nvarchar(MAX), @CommentsAlternative varchar(MAX),
  @Category nvarchar(MAX), @LifeStyle nvarchar(4000),
  @DataSourceType varchar(200), @ExpirationDate nvarchar(300),
  @IdWeb nvarchar(200), @PropertyThumbnail nvarchar(600),
  @ContactName varchar(100), @ContactEmail varchar(150), @ContactPhone varchar(100),
  @AdvertiserName nvarchar(200), @OpenHouseDate nvarchar(300),
  @OpenHouseDate2 nvarchar(300), @UnitAptId nvarchar(300), @BuiltYear int

usp_Listing_GetPocketListingById  @IdListing int
usp_Listing_GetPocketListings     (paginated — full list)
usp_Listing_DeletePocketListing   @IdListing int
```

**Other:**
```sql
usp_CRM_GetListingForCrossMarketing           @IdListing varchar(50)
usp_CRM_AddRemoveListingForCrossMarketing     @IdListing varchar(50), @IdAppUsers [table], @IsSharedGlobally int
usp_CRM_GetCrossMarketingListings             @IdAppUserContext int
usp_CRM_AddRemoveListingForDailyQuickLook     @IdListing varchar(50), @IdAppUserContext int
usp_CRM_GetListingsDailyQuickLookConfig       @IdListings [table type]
usp_Listing_CreateListingMarketingRequest     @IdListing varchar(50), @MarketingRequestData varchar(MAX), @Designer int, @Comments varchar(MAX)
usp_Listing_GetListingMarketingRequest        @IdListing varchar(50)
```

---

## Section 18: ES Sync Mechanism

Listings are **NOT written to ES by the Velocity CRM API directly**. The legacy sync mechanism is:

```
SQL Server (Listing_* tables)
    → CLR procedure: usp_CRM_CLR_SyncContactToElasticSearch
    → NEST bulk indexing: IndexManyAsync<ListingESInfo>()
    → Elasticsearch
```

For the **Velocity CRM**, the read-only ES approach means:
- CRM reads listing data from ES (search, detail, media)
- CRM writes CRM-specific data to PostgreSQL only (notes, showings, expenses)
- Pocket listings (user-created) are written to PostgreSQL AND synced to ES offline index
- MLS listings come from the same external sync that feeds the legacy system

---

*Document owner: Jeya (backend)*
*Sources:*
- *`H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.LeadManagement\ajax\ListingsHandler.ashx.cs`*
- *`H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.DataAccessLayer.Entities\RecordES\Listing\ListingESInfo.cs`*
- *`H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.DataAccessLayer\Listings\Metas\ListingSearchFilterProvider.cs`*
- *`H:\CRM\Legacy\crm.leadmanagement\Gabriels.CRM.DataAccessLayer.Entities\Configuration\ElasticSearchConfigurationInfo.cs`*
*Last updated: 2026-06-04*
