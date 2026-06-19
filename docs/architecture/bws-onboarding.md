# BWS Onboarding — Architecture & Data Flow

**Status:** Design discussion complete — schema pending  
**Epic:** CLM-19672 (platform root)

---

## What is BWS?

BWS is Gabriels' self-service registration platform allowing any real estate agent or broker to register and use Velocity CRM + Affinity directly — without a business agreement or admin-side onboarding. Contrast with **direct** clients who are onboarded through a business agreement.

---

## Two Client Types

`organizations.client_type` enum:

| Value | Description |
|---|---|
| `direct` | Onboarded through a business agreement. We manage setup, MLS feeds, and dedicated data. |
| `registered` | Self-registered via the BWS registration page. Fully self-serve. |

Direct clients can migrate to the registered model over time (see Migration Path below).

---

## Data Sources

### Direct clients
- Dedicated MLS feed or file provided by the client
- Separate single ES index per client
- Own `IdWebsite` and `IdAccountGroup` (specific to their account, e.g. 42)
- `account_hierarchy` used for data scoping (e.g. `/1/42/`)

### Registered (BWS) clients
- **Single shared global MLS data source** covering most US MLS services
- Common placeholder identifiers: `IdAccountGroup = 815`, `IdWebsite` (shared)
  - `IdAccountGroup 815` is a structural placeholder only — no real affinity website belongs to it
- **`account_hierarchy` does NOT apply to BWS users** — data scoping is done through ES index relationships instead
- ES indices per MLS:
  - `listings-global-mls-{MLSID}`
  - `agents-global-mls-{MLSID}-v1`
  - `offices-global-mls-{MLSID}-v1`

---

## ES Data Relationships (Global MLS)

Reference MLS ID: **88**

Data scoping for BWS users is answered by their list of subscribed MLS IDs + ES relationships:

| Query | How |
|---|---|
| All offices in an MLS | Filter by MLSID in office index |
| Agents in an office | `meta.mlsOfficeId = {MLSID}_{OfficeId}` in agent index |
| Listings for an office | `meta.mlsOfficeId = {MLSID}_{OfficeId}` in listing index |
| Listings for an agent | `agents.id` in listing index |

---

## Registration Flow

### Fields Captured at Registration

| Field | Required | Source |
|---|---|---|
| First name | Yes | User input |
| Last name | Yes | User input |
| Email | Yes | User input — must be verified |
| Phone | Yes | User input |
| Password | Yes | Hashed via `auth.credentials` |
| Role (broker / agent) | Yes | User selection |
| MLS selection | Yes | One or more MLSs |
| MLS Agent ID | Yes | Resolved via ES agent search (see below) |
| Office affiliation | Auto | Extracted from confirmed ES agent record |
| ToS acceptance | Yes | Timestamp recorded |

### MLS Agent ID Resolution (ES Search)

Rather than manually entering an MLS agent ID:

1. User selects an MLS from the list
2. User searches by name or email against `agents-global-mls-{MLSID}-v1`
3. User confirms "that's me" from the search results
4. System stores their `agents.id` from the confirmed ES record
5. Office affiliation is automatically extracted from the same ES record

### Post-Registration Flow

```
Register → Email verification sent → Verify email → Instant access
```

No manual approval step. Account is live immediately after email verification.

---

## Multi-MLS Support

- A user can subscribe to multiple MLSs at registration
- Additional MLSs can be added or removed post-registration via the **MLS Integration page**
- Each MLS subscription independently stores the user's confirmed `agents.id` within that MLS

---

## Tenancy Model (org_id)

BWS uses **per-broker/brokerage tenancy**:

- Each registering broker creates a new `organizations` row (`client_type = 'registered'`)
- Agents they manage fall under the same org
- An individual agent registering without a broker gets their own single-user org
- Full tenant isolation: contacts, activities, sync prefs, all data scoped per org via `org_id`

---

## Direct Client Migration Path

Direct clients can migrate to the registered model:

1. A new BWS org is created for them (`client_type = 'registered'`)
2. Their admin gets a new `app_user` row
3. They select their MLS(s) via the MLS integration page
4. If their MLS is in the global MLS data, they immediately get the new structure
5. They gradually transition away from their dedicated ES index

---

## Key Schema Implications

| Concern | Implication |
|---|---|
| `organizations.client_type` | New enum column: `direct \| registered` |
| `user_mls_subscriptions` | New table: user → MLS ID + confirmed `agents.id` + office ID |
| `account_hierarchy` on `app_user` | Not populated for `registered` users |
| `id_account_group` on `app_user` | `815` for registered users (placeholder) |
| Email verification | New mechanism needed (extend auth pattern) |
| ToS acceptance | Timestamp column on `app_user` or separate table |
| Broker permissions | Broker sees all agents/data under their org; agent sees own data only |
