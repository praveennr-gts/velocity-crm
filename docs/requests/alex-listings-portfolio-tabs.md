# Request: Listings & Portfolio Tabs — Backend Integration Doc

> **For Alex:** Feed this entire file to your Claude at the start of a session.
> The output document will be used by Jeya (backend) to implement all required
> API endpoints, database changes, and frontend wiring. Be thorough and precise —
> this is the primary reference for backend work on these two tabs.

---

## Context

- **Frontend:** React 19 + TypeScript + TanStack Query in `crm/app/src/`
- **Contact detail page:** `crm/app/src/pages/ContactDetail.tsx`
- **Tab components:** `crm/app/src/pages/ListingsTab.tsx`
- **Backend services:**
  - `.NET API` (port 5100, prefix `/dotnet-api/`) — all data queries via `vDotnetApi`
  - `Portfolio API` (port 3001, prefix `/portfolio-api/`) — portfolio/chat via `vPortfolioApi`
  - `Fastify API` (port 3000, prefix `/api/`) — activities/social via `vApi`
- **API clients:** `crm/app/src/api/client.ts` — all calls must use `vDotnetApi`, `vPortfolioApi`, or `vApi`

---

## What We Need

Produce a detailed markdown document covering the two sections below.
Do not summarise — include every field name, type, method signature, and
data shape even if it seems minor. The backend developer will implement
against this spec without being able to read your mind.

---

## Section 1: Listings Tab

The Listings tab on a contact's detail page shows CRM annotation data
(showings, notes, expenses, instructions) on top of ES listing data.

Document:

1. **What the tab displays** — every column, field, and UI element visible to the agent
2. **Current API calls** — every `vDotnetApi` method called, with:
   - Method name
   - Request params (especially contact ID, listing ID, pagination)
   - Expected response shape (field names and types)
3. **Actions available** — e.g. add showing, add note, add expense, mark instruction.
   For each action:
   - Which `vDotnetApi` method does it call?
   - What body/params does it send?
   - What does it expect back?
4. **Currently mocked or hardcoded data** — list every place where real API data
   is replaced with static/local data, and what the real call should be
5. **Any `// TODO` comments** related to backend wiring in `ListingsTab.tsx` or
   `ContactDetail.tsx` — quote them verbatim

---

## Section 2: Portfolio Tab

The Portfolio tab shows a contact's activity on the Affinity real estate website —
saved listings, saved searches, and chat messages.

Document:

1. **What the tab displays** — every column, field, and UI element
2. **Current workaround** — the tab currently uses `LISTING_DATA` + `effPflio`
   instead of live API data. Document:
   - Exactly what `effPflio` values are used and what they represent
   - What `LISTING_DATA` fields the tab reads
   - Which parts of the tab are fully mocked vs. partially live
3. **Intended `vPortfolioApi` calls** — for every section of the tab, document
   the method the tab should call once the backend is wired:
   - Method name
   - Request params (especially how the contact maps to a portfolio user)
   - Expected response shape (field names and types)
4. **Portfolio status values** — list every status the UI renders
   (e.g. Interested, Suggested, Not Interested, Viewing) and how the agent
   changes them (which method, which params)
5. **Chat panel** — document:
   - How messages are loaded (method, params, response shape)
   - How a message is sent (method, body)
   - How read receipts work
   - Whether the chat is listing-specific or general (or both)
6. **Bulk action buttons** (Suggest, Email, Tour, Print):
   - Which ones make API calls?
   - What method, params, and expected response for each?
7. **Saved searches section** — how are they loaded and displayed?
8. **Filter/sort options** — how do they affect the API call?
9. **Any `// TODO` comments** related to backend wiring — quote verbatim

---

## Section 3: General

1. List every component or section in both tabs that is currently
   **stubbed, non-functional, or waiting on backend**
2. What is the exact shape of a "portfolio user" object the Portfolio tab
   expects? List every field accessed in the template
3. How does the tab identify which portfolio user belongs to the open contact?
   (by email? by contact ID? by some other field?)
4. Are there any pending backend notes or `SCAFFOLD` comments in these files?
   Quote them verbatim

---

## Output Format

Return a single markdown document with clear `##` sections matching the
structure above. Use code blocks for all data shapes and method signatures.
Include TypeScript interface definitions where the component has them.
