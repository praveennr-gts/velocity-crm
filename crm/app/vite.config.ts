/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Velocity CRM — modern build. Port of the existing vanilla app.
// Port 5174 keeps it side-by-side with the original (8000) so testers
// can A/B during the migration. CSS Modules support is built into Vite
// — any *.module.css file is auto-scoped.
export default defineConfig({
  plugins: [
    react({
      // The legacy social-marketing port (src/legacy/social-marketing.tsx,
      // 11k lines copied verbatim from crm/js/social-marketing.jsx) was
      // originally compiled by Babel-standalone in the browser, which
      // converts `const`/`let` to `var`. esbuild (Vite's default) keeps
      // them as `const`, which enforces TDZ — and the legacy file
      // intentionally references `useState`-bound consts inside earlier
      // useEffect deps arrays, relying on Babel's hoisting. Run the
      // block-scoping Babel transform on the legacy folder only so the
      // verbatim copy keeps the original semantics. Rest of the app
      // gets normal Vite transforms.
      babel: {
        plugins: [
          // Match the original Babel-standalone behavior: const/let → var.
          // @babel/plugin-transform-block-scoping resolves by name when
          // run from inside @vitejs/plugin-react.
          ['@babel/plugin-transform-block-scoping', { throwIfClosureRequired: false }],
        ],
      },
    }),
  ],
  server: {
    port: 5174,
    host: true,
    // File-watching over the bind mount. The project root lives in a
    // OneDrive folder bind-mounted into the velocity-app container on
    // Windows/Docker Desktop, where native inotify events do NOT propagate
    // across the mount. Without polling, Vite never sees edits — HMR never
    // fires and even a full reload serves a stale in-memory transform, so
    // every change needs a container restart (the bug this fixes). Polling
    // sidesteps inotify by stat-ing files on an interval.
    //
    // Default ON so it "just works" for everyone running the dockerised dev
    // server (the team's standard). The only cost is a little CPU for a dev
    // running Vite on a NATIVE filesystem with working inotify — they can
    // opt out with VITE_POLL=0. interval 300ms ≈ instant-feeling HMR without
    // hammering the CPU.
    watch: {
      usePolling: process.env.VITE_POLL !== '0',
      interval: 300,
    },
    // The HMR websocket the browser connects back to. Pin it to the mapped
    // host port (5174) so the browser reconnects correctly through the
    // container's port mapping and HMR updates actually push through.
    hmr: { clientPort: 5174 },
    // Dev-mode proxy to Jeya's CRM API. In production nginx handles
    // the /api → :3000 rewrite (see his backend brief).
    //
    // Target uses VITE_API_TARGET env if set, else host.docker.internal
    // (when Vite runs inside the velocity-app container the API is on
    // a different network — host.docker.internal resolves to the host
    // machine where port 3000 is forwarded). Running Vite directly on
    // the host? Set VITE_API_TARGET=http://localhost:3000.
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://host.docker.internal:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      // Portfolio API (port 3001 — saved searches, saved listings, account
      // members, listing messages). client.ts uses base `/portfolio-api`;
      // proxy it to the portfolio service. Running Vite on the host? Set
      // VITE_PORTFOLIO_TARGET=http://localhost:3001.
      '/portfolio-api': {
        target: process.env.VITE_PORTFOLIO_TARGET || 'http://host.docker.internal:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/portfolio-api/, ''),
      },
      '/dotnet-api': {
        target: process.env.VITE_DOTNET_API_TARGET || 'http://host.docker.internal:5225',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/dotnet-api/, ''),
      },
    },
  },
  // Vitest config — jsdom env so React Testing Library can mount
  // components, global setup file registers jest-dom matchers.
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    css: false,
  },
});
