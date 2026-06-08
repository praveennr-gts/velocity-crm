import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../store/auth';
import { vApi } from '../api/client';

// Top navigation — uses the EXACT class names from the original
// (.top-nav, .tn-logo, .tn-center, .tn-wrap, .tn-item, .tn-dd*, .tn-user)
// defined in global.css. The styling is preserved by construction —
// same classes + same CSS = same pixels.
//
// Routes are React Router routes now; the active state derives from
// the URL instead of internal state. Visual behavior identical.

// Special action keys that don't navigate to a path — they run a
// handler instead. Keeps dropdowns declarative.
const TN_ITEMS = [
  { label: 'Dashboard', path: '/' },
  { label: 'Contacts',  path: '/contacts', dropdown: [
    { label: 'All Contacts',   path: '/contacts' },
    { label: 'Active Clients', path: '/contacts?view=pipeline' },
    { label: 'Sync Contacts',  path: '/contacts?view=sync' },
    { label: 'Inbox',          path: '/contacts/inbox' },
    { label: 'Calendar',       path: '/contacts/calendar' },
  ]},
  { label: 'Marketing', path: '/marketing', dropdown: [
    { label: 'Social Media', path: '/marketing/social' },
    { label: 'Campaigns',    path: '/marketing/campaigns', comingSoon: true },
  ]},
  { label: 'Websites',  path: '/websites' },
  { label: 'Company',   path: '/company', dropdown: [
    { label: 'Listings', path: '/listings' },
  ]},
  { label: 'Account',   path: '/account', dropdown: [
    // 'reset-demo' is a sentinel — the click handler intercepts it
    // before nav() runs. Same UX the original at port 8000 uses
    // (Account → Reset Demo Data) so the menu placement matches.
    { label: 'Reset Demo Data', path: '/account', action: 'reset-demo' as const },
  ]},
  { label: 'Help',      path: '/help' },
];

export default function TopNav() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const queryClient = useQueryClient();
  const [hovered, setHovered] = useState<string | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Reset demo data — same behavior as port 8000's "Reset Demo Data"
  // menu item. window.confirm for the destructive warning keeps the
  // implementation footprint tiny; we can swap to ConfirmModal once
  // there's a parent that can host it. After success: clear local
  // overlay caches + invalidate React Query so every page re-fetches
  // fresh data immediately (no page reload required).
  const handleReset = async () => {
    if (resetting) return;
    const ok = window.confirm(
      'Reset demo data?\n\nThis wipes ALL of your contacts, activities, and leads, and rebuilds them from the canonical seed. Cannot be undone.'
    );
    if (!ok) return;
    setResetting(true);
    try {
      const r = await vApi.resetDemo();
      // Wipe legacy localStorage caches that would otherwise re-push
      // stale state onto the server (same cleanup port 8000 does).
      try { localStorage.removeItem('syncDismissed'); } catch { /* ignore */ }
      try { localStorage.removeItem('velocity:social-posts'); } catch { /* ignore */ }
      try { localStorage.removeItem('velocity:social-posts-seeded'); } catch { /* ignore */ }
      try { localStorage.removeItem('velocity:inbox-last-opened'); } catch { /* ignore */ }
      // Invalidate every query so dashboard / contacts / etc all re-fetch.
      await queryClient.invalidateQueries();
      const c = r.counts;
      window.alert(`Reset complete — ${c.contacts} contacts, ${c.activities} activities, ${c.leads} leads`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Reset failed';
      window.alert(msg);
    } finally {
      setResetting(false);
      setUserOpen(false);
    }
  };

  const isActive = (item: typeof TN_ITEMS[number]) =>
    item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);

  const initials = (user?.name || 'TA').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="top-nav">
      <div className="tn-logo">
        {/* Logo PNG — same asset the original app at port 8000 uses
            (crm/gabriels_logowhite.png copied to crm/app/public/). At
            height 38 the PNG renders atom + GABRIELS + DIGITAL MARKETING
            SUITE identical to the original. */}
        <img src="/gabriels_logowhite.png" alt="Gabriels Digital Marketing Suite" style={{ height: 38 }} />
      </div>

      <div className="tn-center">
        {TN_ITEMS.map((it) => {
          const active = isActive(it);
          const showDd = hovered === it.label && it.dropdown;
          return (
            <div
              key={it.label}
              className="tn-wrap"
              onMouseEnter={() => setHovered(it.label)}
              onMouseLeave={() => setHovered(null)}
            >
              <div
                className="tn-item"
                style={active ? { color: '#fff' } : undefined}
                onClick={() => { nav(it.path); }}
              >
                {it.label}
              </div>
              {showDd && (
                <div className="tn-dd">
                  {it.dropdown!.map((sub) => {
                    const hasAction = 'action' in sub && sub.action;
                    const isComingSoon = 'comingSoon' in sub && sub.comingSoon;
                    const isResetBusy = hasAction && sub.action === 'reset-demo' && resetting;
                    return (
                      <div
                        key={sub.label}
                        className={'tn-dd-item' + (!hasAction && pathname === sub.path ? ' active' : '')}
                        onClick={() => {
                          if (isComingSoon) return;
                          setHovered(null);
                          if (hasAction && sub.action === 'reset-demo') {
                            handleReset();
                            return;
                          }
                          nav(sub.path);
                        }}
                        style={
                          isComingSoon ? { opacity: 0.5, cursor: 'default' }
                          : isResetBusy ? { opacity: 0.5, cursor: 'wait' }
                          : undefined
                        }
                      >
                        {isResetBusy ? 'Resetting…' : sub.label}
                        {isComingSoon && <span style={{ marginLeft: 'auto', fontSize: 9, color: '#94a3b8' }}>soon</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="tn-user-wrap" style={{ position: 'absolute', right: 38, top: '50%', transform: 'translateY(-50%)' }} onMouseEnter={() => setUserOpen(true)} onMouseLeave={() => setUserOpen(false)}>
        <button className="tn-user" style={{ position: 'relative', right: 0, top: 0, transform: 'none' }}>
          {/* Avatar ring — same SVG circle the original at port 8000 draws
              around the initials (.tn-user div sizes to the text; the visible
              48x48 ring is this absolutely-positioned SVG). Without it the
              avatar was just bare initials with no circle. */}
          <svg width="48" height="48" viewBox="0 0 48 48" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <circle cx="24" cy="24" r="23" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {initials}
        </button>
        {userOpen && (
          <div className="tn-dd" style={{ right: 0, left: 'auto' }}>
            <div className="tn-dd-item" style={{ cursor: 'default', opacity: 0.7 }}>{user?.email || 'Signed in'}</div>
            <div className="tn-dd-item" onClick={() => { logout(); nav('/login'); }}>Sign out</div>
          </div>
        )}
      </div>
    </div>
  );
}
