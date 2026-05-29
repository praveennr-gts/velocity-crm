# Velocity CRM — Modern React App (migration in progress)

This is the migration target — the existing pixel-perfect CRM components being ported into a build-step React stack. Once complete, this replaces the in-browser-Babel app at `crm/velocity_crm.html`.

## Stack (locked)

- **Vite** + **React 19** + **TypeScript** (`.tsx`)
- **React Router v6** (URL routing)
- **Zustand** (client state — auth, UI)
- **TanStack Query** (server state — wraps the api-client)
- **CSS Modules** + a single **global stylesheet** (`src/global.css`, ported verbatim from `velocity_crm.html`'s `<style>` block — preserves every pixel and animation)

**Explicitly NOT:** Tailwind, CSS-in-JS, MUI/Chakra/any UI kit.

## Status

| Piece | State |
|---|---|
| Scaffold (Vite, TS, deps) | ✅ done |
| Global CSS (verbatim port) | ✅ done |
| Auth store + login screen | ✅ done |
| API client seam (`window.vApi`, `vSocialApi`, `vPortfolioApi`, `vListingsApi`) | ✅ initial methods wired; more land per page |
| App shell + Top Nav | ✅ done (uses original `.top-nav` / `.tn-*` classes) |
| Page Toolbar (`.ptb`) | ✅ done |
| Dashboard — stat strip | ✅ ported (StatCard component) |
| Dashboard — Active Clients section | ⏳ placeholder; verbatim port next |
| Dashboard — Unread Inbox section | ⏳ placeholder (includes Alex PR #5 redesign) |
| Dashboard — Schedule section | ⏳ placeholder |
| Contacts page | ⏳ next |
| Marketing / Social | ⏳ port social-marketing.jsx (largest file) |
| Listings, Calendar, Detail | ⏳ |

## Run

From this directory (`crm/app/`):

```bash
npm install
npm run dev   # serves on http://localhost:5174
```

Or via Docker (no Node install needed on host):

```bash
docker run --rm -it -p 5174:5174 -v "$(pwd)":/app -w /app node:20-alpine \
  sh -c "npm install && npm run dev -- --host 0.0.0.0"
```

The Vite dev server proxies `/api` → `http://localhost:3000` (the CRM API) in dev. In production nginx handles that rewrite (see Jeya's backend brief).

## Migration principles (locked)

1. **Port, don't rebuild.** Each `.jsx` from `crm/js/` is copied into this project; only `import`/`export` wiring and TS types are added. JSX and inline styles are untouched.
2. **Global CSS is verbatim.** `src/global.css` is the exact `<style>` block from `velocity_crm.html`. The `:root` variables, every `@keyframes`, every shared class (`.btn-ghost`, `.tbtn`, `.kb-*`, `.ptb`, `.top-nav`, etc.) is preserved.
3. **API seam preserved.** Components keep calling `vApi.*` / `vSocialApi.*` / `vPortfolioApi.*` / `vListingsApi.*`. The api-client module (`src/api/client.ts`) re-implements those methods against Jeya's `/api` with Bearer auth.
4. **No Tailwind.** No conversion of inline styles to utility classes. The comparison test confirmed Tailwind drift on a simple page; we avoid that here.
5. **No TypeScript-induced edits to component logic.** Types are added at boundaries; component JSX stays the same.
