import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import './global.css';

// ── Window-global compatibility shim for legacy ports ────────────────
// crm/js/social-marketing.jsx (and other legacy .jsx files copied into
// src/legacy/) reach for window.vSocialApi / window.vApi etc. instead
// of taking them as imports. We bridge those names from the new ES-
// module api-client to window so the verbatim ports keep working.
import * as ReactDOMLegacy from 'react-dom';
import * as ApiClient from './api/client';
// Modal components the legacy ports reach for via window.X. The inbox
// port (src/legacy/inbox-page.tsx) renders window.ConfirmModal /
// window.EmailComposer / window.ActivityModalShared. They're prop-
// compatible with what the legacy code passes (ActivityModal accepts
// defaultTab/prefillSubject/prefillMessage; EmailComposer accepts
// replyTo/replySubject). EmailReader is not ported yet — left undefined;
// the legacy code guards it with typeof.
import ErrorBoundary from './components/ErrorBoundary';
import ConfirmModal from './components/modals/ConfirmModal';
import EmailComposer from './components/modals/EmailComposer';
import ActivityModal from './components/modals/ActivityModal';
(window as unknown as Record<string, unknown>).React = React;
(window as unknown as Record<string, unknown>).ReactDOM = ReactDOMLegacy;
(window as unknown as Record<string, unknown>).vApi = ApiClient.vApi;
(window as unknown as Record<string, unknown>).vSocialApi = ApiClient.vSocialApi;
(window as unknown as Record<string, unknown>).vPortfolioApi = ApiClient.vPortfolioApi;
(window as unknown as Record<string, unknown>).vListingsApi = ApiClient.vListingsApi;
(window as unknown as Record<string, unknown>).ConfirmModal = ConfirmModal;
(window as unknown as Record<string, unknown>).EmailComposer = EmailComposer;
(window as unknown as Record<string, unknown>).ActivityModalShared = ActivityModal;
// Default API base — legacy code reads `window.VELOCITY_API_BASE`
// directly in places (e.g. resolving audio file URLs). Falls through
// to the same /api proxy the imported client uses.
if (!(window as unknown as { VELOCITY_API_BASE?: string }).VELOCITY_API_BASE) {
  (window as unknown as { VELOCITY_API_BASE: string }).VELOCITY_API_BASE = '/api';
}

// TanStack Query — server-state layer. Wired through the api-client
// (see src/api/client.ts); components keep calling the same vApi-style
// methods so the seam from the original codebase is preserved.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
