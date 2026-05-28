/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Velocity CRM — modern build. Port of the existing vanilla app.
// Port 5174 keeps it side-by-side with the original (8000) so testers
// can A/B during the migration. CSS Modules support is built into Vite
// — any *.module.css file is auto-scoped.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    host: true,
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
