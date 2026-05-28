// @ts-nocheck
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './global.css';

// Side-effect imports — each module runs Object.assign(window, {...})
// so all components/constants are available as window globals before App renders.
import './data.js';
import './icons.jsx';
import './ui.jsx';
import './filters.jsx';
import './cells.jsx';
import './activity.jsx';
import './tabs/notes-tab.jsx';
import './tabs/tags-tab.jsx';
import './tabs/tasks-tab.jsx';
import './tabs/events-tab.jsx';
import './tabs/campaigns-tab.jsx';
import './tabs/deals-tab.jsx';
import './listing-detail-overlay.jsx';
import './api-test-panel.jsx';
import './calendar-page.jsx';
import './inbox-page.jsx';
import './invite-gate.jsx';
import './users-modal.jsx';
import './email-provider.js';
import './gmail.js';
import './outlook.js';
import './google-calendar.js';
import './outlook-calendar.js';
import './listings.jsx';
import './detail-page.jsx';
import './sync-board.jsx';
import './client-board.jsx';
import './contact-form.jsx';
import './connect-modal.jsx';
import './contacts-page.jsx';
import './dashboard-page.jsx';
import './social-marketing.jsx';

import App from './app.jsx';
import LoginPage from './login.jsx';

function Root() {
  const [token, setToken] = useState(() => localStorage.getItem('vel_token'));

  if (!token) {
    return <LoginPage onLogin={t => setToken(t)} />;
  }
  return <App />;
}

// Wait for LISTINGS_READY (set by data.js) before mounting so the first
// render already has live listing data — falls through to seed after 5s.
async function mount() {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:\'Open Sans\',sans-serif;color:#94a3b8;font-size:13px"><div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div style="width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#5a52e0;border-radius:50%;animation:vel-spin .8s linear infinite"></div><div>Loading…</div></div><style>@keyframes vel-spin{to{transform:rotate(360deg)}}</style></div>';
  }
  try {
    await Promise.race([
      window.LISTINGS_READY || Promise.resolve(),
      new Promise(res => setTimeout(res, 5000)),
    ]);
  } catch (e) {
    console.warn('[main.jsx] LISTINGS_READY rejected — proceeding with seed:', e);
  }
  createRoot(document.getElementById('root')).render(<Root />);
}

mount();
