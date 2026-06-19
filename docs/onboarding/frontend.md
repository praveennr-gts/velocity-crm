# Velocity CRM — Frontend Architecture

**Audience:** Frontend developers  
**Stack:** Next.js 14 · React 18 · TypeScript · Redux Toolkit · Zustand · TanStack Query · NextUI · Tailwind CSS  
**Last updated:** 2026-06-15

---

## 1. Overview

The frontend is a **Next.js 14 App Router** application written in TypeScript. It is the only user-facing interface — there is no separate admin panel or legacy portal for the features being built.

Key characteristics:
- **App Router** (not Pages Router) — all routes live under `app/`
- **Three-layer state management** — TanStack Query for server data, Redux for feature/UI state, Zustand for auth
- **API proxy pattern** — the browser never calls the backend directly; all calls go through Next.js API routes
- **NextUI + Tailwind** for UI components and styling

---

## 2. Project Structure

```
velocity-nextjs/
  app/                     ← Next.js App Router routes
    layout.tsx             ← Root layout (session, providers, nav, notifications)
    page.tsx               ← Home (redirects to /dashboard)
    middleware.ts          ← JWT guard on all protected routes
    providers.tsx          ← Wraps app: NextAuth, Redux, TanStack Query, Zustand
    api/                   ← Next.js API routes (proxy to backends)
      auth/[...nextauth]/  ← NextAuth handler + config
      agentmanager/        ← Agent CRUD proxies
      mlsintegration/      ← MLS integration proxies
      brokerage/           ← Brokerage settings proxies
      helpers/             ← File upload, location data
      ...
    login/                 ← Login page (public)
    dashboard/             ← Dashboard
    contacts/              ← Contact list, inbox, calendar, detail
    marketing/             ← Social media, video, campaigns
    agentmanager/          ← Agent management
    officemanager/         ← Office management
    mlsintegration/        ← MLS integration config
    mylistingmanagernew/   ← Listing management
    ...
  components/              ← React components by feature
    crm/                   ← Core navigation, session sync, pages
    agentmanager/          ← Agent management UI
    brokerage-settings/    ← Brokerage settings modal
    mlsintegration/        ← MLS integration page
    notifications-module/  ← Toast notification renderer
    ui/                    ← Shared UI primitives
    ...
  store/                   ← Redux store + Zustand auth
    store.ts               ← configureStore with all slices
    hooks.ts               ← Typed useAppSelector, useAppDispatch
    crm-auth.ts            ← Zustand auth store
    slices/                ← Redux slices (one per feature domain)
    provider.tsx           ← Email provider connection context
  services/
    UserAuth.ts            ← Calls .NET /api/auth/login and /api/auth/me
  lib/
    crm/
      client.ts            ← API clients (vApi, vDotnetApi, vPortfolioApi)
  interfaces/              ← TypeScript interfaces by feature
  styles/
    globals.css            ← Global styles (500+ lines, ported from legacy)
  config/
    site.ts                ← Navigation menu definitions
  tailwind.config.js       ← Tailwind with CRM design tokens + NextUI plugin
  next.config.js           ← Next.js config (image loader, rewrites)
```

---

## 3. Application Entry Points

### 3.1 Root Layout (`app/layout.tsx`)

This is the outermost shell of every page. It:
1. Calls `getServerSession()` to get the NextAuth session server-side
2. Wraps everything in `<Providers>` (NextAuth, Redux, TanStack Query, Zustand, NextUI)
3. Renders `<TopNav>` inside the `#velocity-app` container
4. Renders `<NotificationsModule>` at z-index 600, above the nav

```tsx
export default async function RootLayout({ children }) {
  const session = await getServerSession(options);
  return (
    <html>
      <body>
        <Providers authSession={session}>
          <div id="velocity-app">
            <TopNav />
            {children}
          </div>
          <NotificationsModule />
        </Providers>
      </body>
    </html>
  );
}
```

### 3.2 Providers (`app/providers.tsx`)

Wraps the entire app with all providers. Also contains `UserProvider` — a client component that watches the NextAuth session and populates Redux on every session change:

```tsx
// On session change → populate Redux slices
store.dispatch(setUser({ id, name, email, token, orgId, role }));
store.dispatch(setUserContext({ IdAppUserContext, Permissions, Roles }));
store.dispatch(setUserDetail({ user: { Name, Email, IdWebsite: u.idWebsite ?? null } }));
store.dispatch(setSiteSettings({ /* branding */ }));
```

### 3.3 Middleware (`middleware.ts`)

Runs on every request. Redirects unauthenticated users to `/login`. Authenticated users hitting `/login` are redirected to `/dashboard`. The middleware reads the NextAuth session from the encrypted JWT cookie — no database call.

---

## 4. Page Routes

All pages under `app/` are protected by middleware unless the route is listed in the public matcher exceptions (`/login`, `/Terms-and-Conditions`).

| Route | Component | Purpose |
|---|---|---|
| `/` | redirect | Sends to `/dashboard` |
| `/login` | Login page | Email/password form |
| `/dashboard` | Dashboard | Stats, schedule, inbox, leads |
| `/contacts` | Contact list | List/Grid/Active Clients views |
| `/contacts/[id]` | Contact detail | Full contact with activities, emails |
| `/contacts/inbox` | Inbox | Synced email from Gmail/Outlook |
| `/contacts/calendar` | Calendar | Activity calendar |
| `/marketing/social` | Social Marketing | Schedule/publish social posts |
| `/marketing/video` | Video Production | Video content |
| `/marketing/campaigns` | Email Campaigns | Campaign management |
| `/agentmanager` | Agent Manager | Agent CRUD for brokers |
| `/officemanager` | Office Manager | Office management |
| `/teamsmanager` | Teams Manager | Team management |
| `/mlsintegration` | MLS Integration | MLS configuration by website |
| `/mylistingmanagernew` | Listing Manager | MLS listings |
| `/enterlisting` | Enter Listing | Manually create a listing |
| `/mlsdashboard` | MLS Dashboard | MLS status overview |
| `/myaccount` | Account Settings | Profile, admin users |
| `/supportservice` | Support | Ticket system |
| `/help` | Help | Documentation |

### Layout Pattern

Each section has its own `layout.tsx` that wraps the page in a flex column with `PageToolbar`:

```tsx
// app/contacts/layout.tsx
export default function Layout({ children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
      {children}
    </div>
  );
}
```

### Adding a New Page

```bash
# 1. Create the route directory
mkdir -p app/newfeature

# 2. Create the page
touch app/newfeature/page.tsx

# 3. Optionally create a layout
touch app/newfeature/layout.tsx
```

```tsx
// app/newfeature/page.tsx
"use client";
import { useQuery } from "@tanstack/react-query";
import { vDotnetApi } from "@/lib/crm/client";

export default function NewFeaturePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["newfeature"],
    queryFn: () => vDotnetApi.getFeatureData(),
  });

  if (isLoading) return <div className="p-6">Loading...</div>;
  return <div className="p-6">{/* render data */}</div>;
}
```

---

## 5. Navigation

Navigation is defined in `components/crm/TopNav.tsx` via the `TN_ITEMS` array. Adding a nav item is a one-line change:

```typescript
const TN_ITEMS = [
  { label: 'Home', path: '/' },
  { label: 'Contacts', path: '/contacts', dropdown: [
    { label: 'List View', path: '/contacts', icon: 'List' },
    { label: 'Grid View', path: '/contacts?view=grid', icon: 'Grid' },
  ]},
  { label: 'Company', path: '/company', dropdown: [
    { label: 'Agents', path: '/agentmanager', icon: 'Users' },
    // Add new items here
    { label: 'Brokerage', path: '/brokerage', icon: 'Building' },
  ]},
];
```

Items with `action` instead of `path` run a local handler instead of navigating. Items with `dropdown` render a nested menu.

The `TopNav` is `position: fixed; z-index: 500` — the notifications module is `z-index: 600` so it always renders on top.

---

## 6. State Management

Three layers of state, each with a distinct responsibility:

```
┌─────────────────────────────────────────────────────┐
│  TanStack Query — Server state                       │
│  • API data (contacts, leads, listings, dashboard)   │
│  • Caching (30s stale time), automatic refetch       │
│  • Lives only while component is mounted             │
├─────────────────────────────────────────────────────┤
│  Redux Toolkit — Feature/UI state                    │
│  • User identity (from JWT), site settings          │
│  • Feature data loaded once (tickets, listings, etc)│
│  • Notifications queue                               │
│  • Persists for the session (until page reload)      │
├─────────────────────────────────────────────────────┤
│  Zustand — Auth state                                │
│  • JWT access token + user                           │
│  • Persisted to localStorage (survives reload)       │
│  • Read by every API call                            │
└─────────────────────────────────────────────────────┘
```

### 6.1 TanStack Query

Use TanStack Query for **all API data fetching**. It handles caching, loading states, error states, and background refetching.

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

// Fetch
const { data, isLoading, error } = useQuery({
  queryKey: ["contacts", page, filters],
  queryFn: () => fetch("/api/contacts/list").then(r => r.json()),
  staleTime: 30_000,  // 30 seconds (global default)
});

// Mutate + invalidate
const queryClient = useQueryClient();
const { mutate } = useMutation({
  mutationFn: (data) => fetch("/api/contacts/update", { method: "POST", body: JSON.stringify(data) }),
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contacts"] }),
});
```

### 6.2 Redux Slices

Redux is for state that needs to be **shared across unrelated components** without prop drilling.

**All slices in `store/slices/`:**

| Slice file | State managed | When populated |
|---|---|---|
| `UserState.ts` | `{ id, name, email, token, orgId, role }` | Login, session sync |
| `UserContextState.ts` | `{ Permissions[], Roles[], IdAppUserContext }` | Login |
| `UserDetailState.ts` | `{ user: { Name, Email, IdWebsite } }` | Login |
| `SiteSettingsState.ts` | `{ LogoUrl, BrandingHeight }` | Login |
| `NotificationsModule.ts` | `INotification[]` | Any component (push on action) |
| `UserConfigState.ts` | User preferences | Loaded on page |
| `GetAllActiveSubscriptionState.ts` | Stripe subscriptions | Loaded on account page |
| `GetTicketsState.ts` | Support tickets | Loaded on support page |
| `ActiveListingsState.ts` | Active listings | Loaded on listings page |
| `InActiveListingsState.ts` | Inactive listings | Loaded on listings page |
| `EnterListingsOptionsState.ts` | Form options | Loaded on enter listing page |
| `AmenitiesListState.ts` | Amenities lookup | Loaded on enter listing page |

**Hooks:**
```typescript
import { useAppSelector, useAppDispatch } from "@/store/hooks";

const dispatch = useAppDispatch();
const user = useAppSelector(state => state.user);
const idWebsite = useAppSelector(state => (state.userDetail as any)?.user?.IdWebsite);
```

**Adding a new slice:**

```typescript
// store/slices/MyFeatureState.ts
import { createSlice, PayloadAction } from "@reduxjs/toolkit";

const myFeatureSlice = createSlice({
  name: "myFeature",
  initialState: { data: null as MyData | null },
  reducers: {
    setMyFeature: (state, action: PayloadAction<MyData>) => { state.data = action.payload; },
    clearMyFeature: () => ({ data: null }),
  },
});

export const { setMyFeature, clearMyFeature } = myFeatureSlice.actions;
export default myFeatureSlice.reducer;
```

Then register in `store/store.ts`:
```typescript
import myFeatureReducer from "./slices/MyFeatureState";
// In configureStore reducer:
myFeature: myFeatureReducer,
```

### 6.3 Zustand Auth Store (`store/crm-auth.ts`)

Holds the raw JWT access token and user identity. Persisted to `localStorage` so it survives page refreshes.

```typescript
import { useAuth } from "@/store/crm-auth";

// Read token in an API client
const token = useAuth.getState().token;

// Read user in a component
const user = useAuth(state => state.user);
// user: { id, orgId, name, email, role, idWebsite?, idAccountGroup? }
```

`SessionSync` (mounted once in root) keeps this in sync with the NextAuth session.

### 6.4 Email Provider Context (`store/provider.tsx`)

Tracks Gmail/Outlook connection state. Read via `useProvider()` hook in TopNav and inbox components.

---

## 7. Authentication Flow

Understanding this flow is critical for knowing how identity reaches every part of the app.

### 7.1 Login

```
User submits /login form
  │
  ▼
signIn("credentials", { username, password })          [NextAuth]
  │
  ▼
CredentialsProvider.authorize()
  │ calls UserAuth() service
  ▼
POST {VELOCITY_API_ENDPOINT}/api/auth/login            [.NET API]
  → { accessToken, refreshToken, accessTokenExpiresAt }
  │
  ▼
GET {VELOCITY_API_ENDPOINT}/api/auth/me                [.NET API]
  → { id, name, email, orgId, role, idWebsite, idAppUser, ... }
  │
  ▼
jwt() callback — stores all fields in encrypted JWT cookie
  │
  ▼
session() callback — copies JWT → session.user
  │
  ▼
Providers.UserProvider useEffect fires
  → dispatch(setUser(...))
  → dispatch(setUserDetail(...))
  → dispatch(setUserContext(...))
  │
  ▼
SessionSync fires
  → useAuth.login(token, user)          [Zustand, persisted to localStorage]
  │
  ▼
All API calls use: Authorization: Bearer {token from Zustand}
```

### 7.2 Silent Token Refresh

The NextAuth `jwt` callback runs on every session access. When the access token is within 5 minutes of expiry:

```
jwt() callback detects expiry approaching
  │
  ▼
POST {VELOCITY_API_ENDPOINT}/api/auth/refresh  { refreshToken }
  │
  ├─ Success:
  │   → Parse new accessToken payload (picks up DB changes, e.g. id_app_user)
  │   → Update all fields in encrypted JWT cookie
  │   → Session updated transparently — user never sees login prompt
  │
  └─ Failure:
      ├─ Transient (5xx, network down):
      │   → Keep current token, retry on next callback
      │   → Never logout on a network blip
      │
      └─ Terminal (401 — refresh token revoked):
          → Set error: "RefreshTokenExpired"
          → Client detects error → redirect to /login
```

### 7.3 Accessing Session in API Routes

```typescript
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
  const session = await getSession();
  const user = session?.user as any;

  if (!user?.idAppUser) {
    return NextResponse.json(
      { success: false, error: "Session expired. Please log out and log back in." },
      { status: 401 }
    );
  }

  // user.idAppUser, user.idWebsite, user.idAppUserContext are available here
}
```

---

## 8. API Routes (Proxy Pattern)

The browser never calls the backend directly. All requests go through Next.js API routes, which:
1. Verify the session
2. Add auth headers
3. Forward to the appropriate backend
4. Return a normalized `{ success, data, error }` response

### 8.1 Standard Pattern

```typescript
// app/api/section/action/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body.requiredField) {
      return NextResponse.json(
        { success: false, error: "requiredField is required" },
        { status: 400 }
      );
    }

    const res = await fetch(`${process.env.VELOCITY_API_ENDPOINT}/api/endpoint`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${(session.user as any).token}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json(
        { success: false, error: err },
        { status: res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("route error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
```

### 8.2 Calling API Routes from Components

```typescript
const res = await fetch("/api/agentmanager/getAgent", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ IdWebsite: 5265, IdAgent: "abc" }),
});

const { success, data, error } = await res.json();
if (!success) {
  dispatch(pushNotification({ type: "danger", title: "Error", message: error }));
  return;
}
// use data
```

### 8.3 Two Backend Targets

| Environment variable | Points to | Used for |
|---|---|---|
| `VELOCITY_API_ENDPOINT` | .NET API (port 5100) | All CRM data endpoints |
| `ADMIN_API_ENDPOINT` | Legacy admin API | Agent/office/brokerage management (proxied, not replaced) |
| `AWS_FILE_SERVICE_URL` | Production file service | Photo/file uploads |

### 8.4 File Upload Route

File uploads use multipart/form-data and require session identity for the legacy file service:

```typescript
// app/api/helpers/uploadPublicMulti/route.ts
const formData = await req.formData();
formData.set("IdAppUser", String(idAppUser));
if (idAppUserContext) formData.set("IdAppUserContext", String(idAppUserContext));

const res = await fetch(`${process.env.AWS_FILE_SERVICE_URL}/uploadpublicmulti`, {
  method: "POST",
  body: formData,   // No Content-Type header — let fetch set multipart boundary
});
```

---

## 9. API Clients (`lib/crm/client.ts`)

Three typed API clients are available throughout the app. They read the auth token from Zustand and set the `Authorization` header automatically.

```typescript
import { vApi, vDotnetApi, vPortfolioApi } from "@/lib/crm/client";

// Fastify API (social media, real-time, events)
const posts = await vApi.getSocialPosts();

// .NET API (contacts, leads, listings, auth)
const contacts = await vDotnetApi.getContacts({ from: 0, to: 50 });

// Portfolio API (saved searches, messaging)
const portfolio = await vPortfolioApi.getSavedEntries();
```

Key types:
```typescript
interface ApiContactRecord {
  id: string; orgId: string; agentId?: string;
  displayAs: string; name: string; email?: string;
  phone1?: string; company?: string; status?: string;
  types: string[]; tagLabels: string[]; score: number;
  createdAt: string; updatedAt: string;
}
```

---

## 10. Notifications System

Notifications are Redux-driven toasts that auto-dismiss after 5 seconds and render at `z-index: 600` (above the nav bar).

### Dispatching a Notification

```typescript
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { pushNotification } from "@/store/slices/NotificationsModule";

// In a React component:
const dispatch = useAppDispatch();
dispatch(pushNotification({
  type: "success",   // "success" | "warning" | "danger" | "info"
  title: "Saved",
  message: "Agent profile updated successfully.",
}));

// Outside React (e.g., in an event handler or service file):
import { store } from "@/store/store";
store.dispatch(pushNotification({ type: "danger", title: "Upload Failed", message: err }));
```

The renderer (`components/notifications-module/render.tsx`) uses Framer Motion for the slide-in/out animation. Notifications stack vertically from the top-right corner.

---

## 11. Component Patterns

### 11.1 Feature Component Structure

Large features follow a consistent three-file pattern:

```
components/featurename/
  render.tsx        ← Container: fetches data, manages modal open state
  templates/
    table.tsx       ← Table or list view
    header.tsx      ← Toolbar/filter bar
  modals/
    addFeature.tsx  ← Create/edit modal
    deleteFeature.tsx ← Delete confirmation modal
```

Example — Agent Manager:
```
components/agentmanager/
  render.tsx
  templates/table.tsx
  templates/profileTab.tsx
  modals/deleteAgent.tsx
  modals/editAgentWebsite.tsx
```

### 11.2 Modal Pattern

Modals are opened by the parent via a `ref`:

```typescript
// In render.tsx
const modalRef = useRef<{ open: () => void }>(null);

// Open from table row click:
<button onClick={() => modalRef.current?.open()}>Edit</button>
<EditModal ref={modalRef} agentData={selectedAgent} />
```

Inside the modal, use NextUI's `useDisclosure`:

```typescript
const { isOpen, onOpen, onOpenChange } = useDisclosure();

useImperativeHandle(ref, () => ({ open: onOpen }));

return (
  <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
    <ModalContent>...</ModalContent>
  </Modal>
);
```

---

## 12. Styling

### 12.1 Tailwind

The primary styling system. Use Tailwind utility classes for layout and spacing.

CRM-specific design tokens (use these, not arbitrary colors):

```
text-crm-text     → #334155  (primary text)
text-crm-sub      → #94a3b8  (secondary/label text)
text-crm-name     → #1e293b  (headings)
bg-crm-header     → #eef1f6  (table header bg)
bg-crm-row        → #f9fafb  (table row bg)
border-crm-border → #d5d9e2  (borders)

bg-crm-primary    → #5a52e0  (buttons, links)
text-crm-gold     → #FFCC33  (accent)
text-crm-danger   → #ef4444  (errors)
text-crm-success  → #22c55e  (success)
```

Custom font sizes (`text-10`, `text-12`, `text-13` etc.) are defined for pixel-perfect spacing.

### 12.2 Global CSS (`styles/globals.css`)

Contains ~500 lines of ported styles. These class names come from the original design and must be preserved:

| Pattern | Classes | Purpose |
|---|---|---|
| Navigation | `.top-nav`, `.tn-*` | Fixed nav bar (z-index: 500) |
| Tables | `.tbl-*`, `.trow`, `.th-*` | Data tables |
| Buttons | `.btn-ghost`, `.vbtn`, `.tbtn` | Icon/action buttons |
| Dropdowns | `.tn-dd`, `.tn-dd-item`, `.fdd`, `.fopt` | Menus |
| Select | `.sb`, `.smenu`, `.sitem` | Searchable select |
| Modals | `.modal-*` | Modal structure |
| Groups/Tags | `.grp-*` | Tag chips |

**Do not use inline styles for layout** — always prefer Tailwind or the established CSS classes. Never change existing global CSS class names without checking all usages.

### 12.3 NextUI Components

NextUI is the component library for interactive UI. Import from `@nextui-org/react`:

```typescript
import { Button, Input, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@nextui-org/react";
```

NextUI is themed to use the CRM color palette (defined in `tailwind.config.js` under the `nextui()` plugin).

### 12.4 CSS Modules

Not used. All styles are global CSS or Tailwind utilities. Scoped styles, if ever needed, go inline.

---

## 13. Environment Variables

### Development (`.env.local` — never commit)

```bash
NEXTAUTH_SECRET=<random 32+ chars>
NEXTAUTH_URL=http://localhost:3000

# .NET API
VELOCITY_API_ENDPOINT=http://localhost:5100

# Legacy admin API (for agent/office/brokerage management)
ADMIN_API_ENDPOINT=https://admin-api-stg.gabriels.net

# File upload service (production — server-to-server HTTP)
AWS_FILE_SERVICE_URL=http://fileservice.crm.gabriels.net

# Image proxy
NEXT_PUBLIC_VELOCITY_IMAGE_PROXY_URL=https://img.gtsstatic.net/reno/imagereader.aspx?imageurl=
NEXT_PUBLIC_USE_VELOCITY_IMAGE_PROXY=true
NEXT_PUBLIC_ENV=staging

# Stripe (optional for payments pages)
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

### Staging (persisted in `/etc/velocity-react.env` and `.env.local` on server)

```bash
NEXTAUTH_URL=http://velocity.gabriels.net
NEXTAUTH_URL_INTERNAL=http://localhost:4000
VELOCITY_API_ENDPOINT=http://localhost:5100
ADMIN_API_ENDPOINT=https://admin-api-stg.gabriels.net
AWS_FILE_SERVICE_URL=http://fileservice.crm.gabriels.net
NEXT_PUBLIC_ENV=staging
```

### Variable Naming Rules

- `NEXT_PUBLIC_` prefix — available in the browser bundle (treat as public, never secrets)
- No prefix — server-only (API routes, `getServerSession`, etc.)

---

## 14. TypeScript Interfaces

Interfaces live in `interfaces/` and are organized by feature:

```
interfaces/
  global/
    IUser.ts              ← User identity
    IUserContext.ts       ← Permissions
    IUserDetail.ts        ← User details (IdWebsite, etc.)
    ISiteSettings.ts      ← Branding
  components/
    AgentManager/         ← IAgentManager, ICreateAgent, IGetAgent, ...
    MlsIntegration/       ← IGetMLSByWebsiteId, IGetMlsStatusList, ...
    BrokerageSettings/    ← IBrokerageSettings
    SupportService/       ← IGetTicket, ICreateTicket, ...
    StripePayments/       ← IGetPaymentTypes, IProductCheckout, ...
    Listings/             ← IMyListings, IEnterListingInfo
    Notifications/        ← INotificationsModule
```

Always define interfaces for:
- API response shapes
- Redux slice state
- Component props (when complex)

---

## 15. Local Development Setup

### Prerequisites

- Node.js 18+ (`node --version`)
- Yarn (`yarn --version`)
- .NET API running at `localhost:5100`

### Steps

```bash
# 1. Install dependencies
cd velocity-nextjs
yarn install

# 2. Create .env.local (never commit this file)
cp .env.example .env.local
# Edit .env.local with your values

# 3. Start dev server (with Turbopack)
yarn dev
# App available at http://localhost:3000

# 4. Build for production
yarn build

# 5. Lint and auto-fix
yarn lint
```

### Dev Rewrites

If you set `DEV_DOTNET_BASE` in `.env.local`, the Next.js dev server will proxy API calls to your local .NET instance:

```bash
DEV_DOTNET_BASE=http://localhost:5100
```

This avoids needing to deploy to staging to test backend changes.

---

## 16. Deployment

The Next.js app is built with `yarn build` and served as a standalone Node.js process.

```bash
# On server
yarn build
# Output: .next/ directory

# Served by systemd service: velocity-react
# Port: 4000
# nginx proxies / → localhost:4000
```

Deployments are automated via `deploy.sh` — just push to the `develop` branch and run the deploy script on the server.

---

## 17. Key Rules for Frontend Developers

### Never call backends directly from the browser

All fetch calls in components and pages must go to `/api/...` (Next.js API routes). The API routes add auth, handle errors, and proxy to backends. This keeps credentials server-side.

### Never touch styles without Mike's approval

Layout, colors, spacing, and visual design are owned by Mike (frontend lead). If you spot a mismatch between the design and implementation, report it — don't fix it unilaterally.

### Always fail loudly — no silent fallbacks

If a feature requires session identity (like `idWebsite` or `idAppUser`) and that value is missing, show a clear error or return a `401`. Never silently fall back to a hardcoded default value or show empty data as if everything is fine.

### Follow the existing patterns

Before writing new code, find an existing feature that does something similar and follow the same structure (same folder layout, same hook usage, same error handling). Consistency across the codebase matters more than small cleverness wins.

### Commit checklist

- [ ] `.env.local` not staged
- [ ] No hardcoded credentials or API keys
- [ ] No `console.log` left in production code
- [ ] TypeScript types defined (no `any` without a comment explaining why)
- [ ] Notification dispatched on both success and error for user actions
