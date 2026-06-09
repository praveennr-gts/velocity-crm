# Next.js Migration Plan — Vite → Next.js
> Prepared: 2026-06-09 | Author: Jeya (via study session)
> Backup branch: `backup/pre-nextjs-migration` (commit 72af914)

---

## Overview

Migrate Dashboard, Contacts, Marketing from `crm/app` (Vite) into
`crm.react.velocity` (Next.js) so all modules live in one codebase.
**Pixel-perfect — zero design changes.** Components copy as-is.

---

## What the Next.js app already has (reuse unchanged)

| Item | Location | Notes |
|---|---|---|
| NextAuth login/session | `app/api/auth/[...nextauth]/` | Already wired to our JWT — just needs NEXTAUTH_URL |
| Middleware auth guard | `middleware.ts` | Redirects unauthenticated users to /Login |
| Redux store + slices | `store/` | 16+ slices, useAppSelector, useAppDispatch |
| Root layout + navbar | `app/layout.tsx` | Renders Navbar, wraps children |
| Providers stack | `app/providers.tsx` | SessionProvider + Redux + NextUI + Theme |
| 40+ API proxy routes | `app/api/` | Dashboard, AgentManager, MLS, Support, etc. |
| Tailwind + NextUI | `tailwind.config.js` | UI library — we keep it alongside our CSS |
| All migrated pages | `app/mylistingmanagernew/`, etc. | Listings, Agents, Support, etc. |

---

## What to copy from `crm/app` (unchanged)

| Item | Source | Destination |
|---|---|---|
| All 30+ components | `src/components/**` | `components/crm/` (new subfolder) |
| Global CSS (278 lines) | `src/global.css` | Append to `styles/globals.css` |
| API clients | `src/api/client.ts` | `lib/velocity-client.ts` |
| Field mappers | inside `client.ts` | same file |
| Utility functions | `src/lib/` | `lib/crm/` |
| listingData.ts, constants | `src/lib/` | `lib/crm/` |
| Pages as components | `src/pages/Dashboard.tsx` etc. | Convert to Next.js pages (see below) |

---

## What changes

### 1. Routing (React Router → Next.js file-based)

| Old route | New file | Notes |
|---|---|---|
| `<Route path="/">` | `app/dashboard/page.tsx` | Already exists in Next.js |
| `<Route path="/contacts">` | `app/contacts/page.tsx` | New — wrap Contacts component |
| `<Route path="/contacts/:id">` | `app/contacts/[id]/page.tsx` | New |
| `<Route path="/contacts/inbox">` | `app/contacts/inbox/page.tsx` | New |
| `<Route path="/contacts/calendar">` | `app/contacts/calendar/page.tsx` | New |
| `<Route path="/marketing/social">` | `app/marketing/social/page.tsx` | New |

Delete `App.tsx` (React Router entry point).

### 2. Auth (Zustand → NextAuth + Redux)

| Vite | Next.js |
|---|---|
| `useAuth(s => s.token)` | `useSession()` from NextAuth |
| `useAuth(s => s.user)` | `useAppSelector(s => s.user)` from Redux |
| `useAuth.getState().logout()` | `signOut()` from NextAuth |
| localStorage `velocity-auth` | httpOnly JWT cookie (NextAuth) |

**Key:** `session.user.token` is the Bearer JWT. Pass it to `vApi` the same way.

### 3. Navigation (useNavigate → useRouter)

```typescript
// Vite
import { useNavigate } from 'react-router-dom';
const nav = useNavigate();
nav('/contacts');

// Next.js
import { useRouter } from 'next/navigation';
const router = useRouter();
router.push('/contacts');
```

### 4. URL params (useParams → Next.js useParams)

```typescript
// Vite
import { useParams } from 'react-router-dom';
const { id } = useParams<{ id: string }>();

// Next.js (same import name, different package)
import { useParams } from 'next/navigation';
const params = useParams();
const id = params.id as string;
```

### 5. API client (minor changes)

- Copy `client.ts` → `lib/velocity-client.ts`
- Remove `VITE_DEV_ORG_ID` / `VITE_DEV_AGENT_ID` env vars
- Keep `vApi`, `vSocialApi`, `vPortfolioApi`, `vDotnetApi` exports unchanged
- Auth token source: `session.user.token` via NextAuth instead of Zustand

### 6. CSS merging

Copy Vite `global.css` verbatim at the BOTTOM of Next.js `styles/globals.css`
(after Tailwind directives). No conflicts — our classes are semantic names,
Tailwind uses utility names.

---

## Page migration pattern

Each Vite page becomes a thin Next.js wrapper:

```typescript
// app/contacts/page.tsx
"use client";                    // All our pages are client-side interactive
import Contacts from '@/components/crm/pages/Contacts';

export default function ContactsPage() {
  return <Contacts />;           // Component is unchanged from Vite
}
```

The `"use client"` directive is needed because our components use React hooks,
event handlers, TanStack Query, and Zustand.

---

## Shell / layout pattern

Current Vite `<Shell>` wrapper becomes a Next.js layout:

```typescript
// app/contacts/layout.tsx
import TopNav from '@/components/crm/TopNav';
import PageToolbar from '@/components/crm/PageToolbar';

export default function ContactsLayout({ children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TopNav />
      <PageToolbar title="Contacts" />
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {children}
      </div>
    </div>
  );
}
```

---

## Environment variables for staging

```env
NEXTAUTH_SECRET=<same as current>
NEXTAUTH_URL=http://velocity.gabriels.net
NEXTAUTH_URL_INTERNAL=http://localhost:4000
VELOCITY_API_ENDPOINT=http://localhost:5100
VELOCITY_API_KEY=velocity-legacy-service-key-2026
PORT=4000
NODE_ENV=production
```

---

## Execution order (tomorrow)

1. **Merge global.css** — append Vite CSS to Next.js globals
2. **Copy components** — `crm/app/src/components/` → `components/crm/`
3. **Copy pages as components** — Dashboard, Contacts, ContactDetail, SocialMarketing, Inbox, Calendar
4. **Copy client.ts** — to `lib/velocity-client.ts`, update auth source
5. **Create page files** — thin wrappers for each route
6. **Create layout files** — TopNav + PageToolbar for contacts/marketing groups
7. **Wire auth** — ensure `session.user.token` flows to API clients
8. **Build + test** — `yarn build` on server, visual check
9. **Restart service** — `systemctl restart velocity-react`
10. **Verify** — all pages load, login works, contacts/dashboard functional

---

## Risks to watch

| Risk | Mitigation |
|---|---|
| `useNavigate` → `useRouter` misses | Grep for `useNavigate` after copy |
| `useParams` typing | Vite uses generic, Next.js returns `ReadonlyURLSearchParams` |
| `window.VELOCITY_API_BASE` injection | nginx already injects this — same as before |
| Zustand `useAuth` leftover calls | Grep for `useAuth` after copy |
| TanStack Query `QueryClientProvider` | Need to add to providers.tsx |
| `import.meta.env.DEV` | Replace with `process.env.NODE_ENV === 'development'` |
