import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../store/auth';
import { useProvider } from '../store/provider';
import { vApi } from '../api/client';
import { Ic } from './Ic';

// Brand provider marks — reused in both the connected ("Connected" row) and
// disconnected (Google / Microsoft 365 connect rows) states of the avatar menu.
const GMAIL_IC = (
  <svg width="14" height="14" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
);
const M365_IC = (
  <svg width="14" height="14" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><rect fill="#F25022" x="1" y="1" width="21" height="21" /><rect fill="#7FBA00" x="26" y="1" width="21" height="21" /><rect fill="#00A4EF" x="1" y="26" width="21" height="21" /><rect fill="#FFB900" x="26" y="26" width="21" height="21" /></svg>
);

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
  { label: 'Home', path: '/' },
  { label: 'Contacts',  path: '/contacts', dropdown: [
    { label: 'List View',      path: '/contacts',               icon: 'List' },
    { label: 'Grid View',      path: '/contacts?view=grid',     icon: 'Grid' },
    { label: 'Active Clients', path: '/contacts?view=active-clients', icon: 'Signal' },
    { label: 'Sync Contacts',  path: '/contacts?view=sync',     icon: 'Sync', isz: 14 },
    { label: 'Inbox',          path: '/contacts/inbox',         icon: 'Mail' },
    { label: 'Calendar',       path: '/contacts/calendar',      icon: 'Calendar' },
  ]},
  { label: 'Marketing', path: '/marketing', dropdown: [
    { label: 'Social Media',     path: '/marketing/social',    icon: 'Share2Solid' },
    { label: 'Video Production', path: '/marketing/video',     icon: 'Video' },
    { label: 'Automation',       path: '/marketing/automation', icon: 'Bolt' },
  ]},
  { label: 'Websites',  path: '/websites' },
  { label: 'Listings',  path: '/listings', dropdown: [
    { label: 'My Listings', path: '/listings',        icon: 'TabHome', isz: 16 },
    { label: 'MLS Search',  path: '/listings/search', icon: 'SearchLine' },
  ]},
  { label: 'Account',   path: '/account', dropdown: [
    // 'reset-demo' is a sentinel — the click handler intercepts it
    // before nav() runs. Same UX the original at port 8000 uses
    // (Account → Reset Demo Data) so the menu placement matches.
    { label: 'Reset Demo Data', path: '/account', action: 'reset-demo' as const, icon: 'RotateCcw' },
  ]},
  { label: 'Help',      path: '/help' },
];

export default function TopNav() {
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const { emailUser, connecting, connect } = useProvider();
  const queryClient = useQueryClient();
  const [hovered, setHovered] = useState<string | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [connHover, setConnHover] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Hover-intent for the avatar menu: a brief close delay so moving the cursor
  // from the avatar down into the menu doesn't drop it if the pointer clips a
  // dead pixel in transit (cancelled the moment the cursor re-enters).
  const userCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openUserMenu = () => { if (userCloseTimer.current) clearTimeout(userCloseTimer.current); setUserOpen(true); };
  const closeUserMenuSoon = () => { if (userCloseTimer.current) clearTimeout(userCloseTimer.current); userCloseTimer.current = setTimeout(() => setUserOpen(false), 160); };

  // Avatar "just connected" spin. The orbit must NOT run merely because a
  // connection is pending (`connecting` flips true the instant you click Google,
  // while the Google sign-in popup is still open and nothing's connected yet).
  // Instead, play it once on a genuine null→connected transition — a brief
  // confirmation after the provider actually returns, then settle to the dot.
  // prevConnectedRef seeds from the current state so a returning syncer who's
  // already connected on mount doesn't spin on every page load.
  const prevConnectedRef = useRef<boolean>(!!emailUser);
  const [justConnected, setJustConnected] = useState(false);
  useEffect(() => {
    const now = !!emailUser;
    if (now && !prevConnectedRef.current) {
      setJustConnected(true);
      const t = setTimeout(() => setJustConnected(false), 3300); // matches the orbit's 2×1.6s
      prevConnectedRef.current = now;
      return () => clearTimeout(t);
    }
    prevConnectedRef.current = now;
  }, [emailUser]);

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

  // Clicking the "Contacts" parent reopens the last-used in-page view
  // (List/Grid/Active Clients/Sync), persisted by the Contacts page. Other
  // parents just go to their own path.
  const resolveParentPath = (item: typeof TN_ITEMS[number]) => {
    if (item.label !== 'Contacts') return item.path;
    let v = '';
    try { v = localStorage.getItem('velocity:contactsLastView') || ''; } catch { /* ignore */ }
    // Only reopen a known browse view; anything else (incl. the legacy
    // 'pipeline' value from before the active-clients rename) → default list.
    return (v === 'grid' || v === 'active-clients') ? '/contacts?view=' + v : '/contacts';
  };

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
                className={'tn-item' + (showDd ? ' dd-open' : '')}
                style={active ? { color: '#fff' } : undefined}
                onClick={() => { nav(resolveParentPath(it)); }}
              >
                {it.label}
              </div>
              {showDd && (
                <div className="tn-dd">
                  {it.dropdown!.map((sub) => {
                    const hasAction = 'action' in sub && sub.action;
                    const isComingSoon = 'comingSoon' in sub && (sub as { comingSoon?: boolean }).comingSoon === true;
                    const isResetBusy = hasAction && sub.action === 'reset-demo' && resetting;
                    return (
                      <div
                        key={sub.label}
                        className={'tn-dd-item' + (!hasAction && (pathname + search) === sub.path ? ' active' : '')}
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
                        {'icon' in sub && sub.icon && <Ic name={(sub as { icon?: string }).icon as string} size={(sub as { isz?: number }).isz ?? 15} />}
                        <span>{isResetBusy ? 'Resetting…' : sub.label}</span>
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

      {/* Full bar-height wrap (top:0/bottom:0) so the menu drops from the BOTTOM
          edge of the nav bar — looks attached to the bar rather than floating
          under the circle — and the avatar→menu hover path stays inside the
          wrap (no dead gap mid-bar). */}
      <div className="tn-user-wrap" style={{ position: 'absolute', right: 38, top: 0, bottom: 0, width: 48, display: 'flex', alignItems: 'center' }} onMouseEnter={openUserMenu} onMouseLeave={closeUserMenuSoon}>
        <button className="tn-user" style={{ position: 'relative', right: 0, top: 0, transform: 'none' }}>
          {/* Avatar ring — same SVG circle the original at port 8000 draws
              around the initials (.tn-user div sizes to the text; the visible
              48x48 ring is this absolutely-positioned SVG). Without it the
              avatar was just bare initials with no circle. */}
          <svg width="48" height="48" viewBox="0 0 48 48" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <circle cx="24" cy="24" r="23" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {initials}
          {/* Connection status on the avatar: a brief orbit spin right AFTER a
              successful connect, then a persistent gold dot when synced (amber if
              the provider returned a mailbox warning). Not driven by the pending
              OAuth, so the avatar stays still while the sign-in popup is open. */}
          {justConnected && <span className="tn-user-orbit" />}
          {emailUser && !justConnected && (
            <span
              className="tn-user-dot"
              style={emailUser.warning ? { background: '#f59e0b', borderColor: '#000', boxShadow: '0 0 6px rgba(245,158,11,.7)' } : undefined}
            />
          )}
        </button>
        {/* Hover-keeper: while the menu is open, this invisible patch widens the
            forgiving hover area up into the bar and out to the left/right of the
            avatar so small cursor detours toward the menu don't drop it. Rendered
            ONLY when open and confined to the header strip (top:0/bottom:0), so it
            never sits over page content or a displayed chat panel. */}
        {userOpen && <div aria-hidden style={{ position: 'absolute', right: -38, top: 0, bottom: 0, width: 210, cursor: 'pointer' }} />}
        {userOpen && (
          /* right:-14 pulls the menu's right edge out to 24px from the viewport
             — the same margin as the page toolbar / date directly below it — so
             the menu lines up with the page's right margin (and overlays the
             date's right side as it drops over the toolbar). The avatar itself
             sits at 38px, hence the -14 offset (38 − 24). width:160 makes the
             connected and disconnected states identical width and wide enough to
             cover the date below. */
          <div className="tn-dd" style={{ right: -14, left: 'auto', minWidth: 0, width: 160 }}>
            {/* Email-provider SYNC status — provider management (disconnect /
                switch) lives on the Sync Contacts page; this menu only surfaces
                connection STATUS plus the CRM Logout. Connected → "Connected"
                (gold, email on hover); disconnected → one-click Google / MS. */}
            {emailUser ? (
              /* Hovering the row reveals the synced address inline — smaller +
                 white so it fits, truncated with an ellipsis if it overflows the
                 menu — instead of popping a tooltip that covered the avatar. No
                 title= : a native tooltip would just repeat the inline address. */
              <div
                className="tn-dd-item"
                onMouseEnter={() => setConnHover(true)}
                onMouseLeave={() => setConnHover(false)}
                style={{ color: emailUser.warning ? '#f59e0b' : '#F4BD58', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                  {emailUser.provider === 'gmail' ? GMAIL_IC : M365_IC}
                </span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, ...(connHover && emailUser.username ? { fontSize: 11, fontWeight: 400, color: emailUser.warning ? '#f59e0b' : '#fff' } : {}) }}>
                  {connHover && emailUser.username ? emailUser.username : 'Connected'}
                </span>
              </div>
            ) : (
              <>
                <div className="tn-dd-item" onClick={() => { if (!connecting) { setUserOpen(false); connect('gmail'); } }} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {GMAIL_IC}<span>{connecting ? 'Connecting…' : 'Google'}</span>
                </div>
                <div className="tn-dd-item" onClick={() => { if (!connecting) { setUserOpen(false); connect('microsoft365'); } }} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {M365_IC}<span>{connecting ? 'Connecting…' : 'Microsoft 365'}</span>
                </div>
              </>
            )}
            {emailUser?.warning && (
              <div className="tn-dd-item" style={{ fontSize: 10, color: '#f59e0b', cursor: 'pointer', lineHeight: 1.4, whiteSpace: 'normal', maxWidth: 220, boxShadow: 'inset 0 -1px 0 0 #4b4f56' }}>
                {emailUser.warning}
              </div>
            )}
            {/* CRM account logout — separated from the sync status above by the
                standard .tn-dd-item divider line (this row is :last-child, so no
                line below it). */}
            <div className="tn-dd-item" onClick={() => { logout(); nav('/login'); }}>
              <Ic name="LogOut" size={15} /><span>Logout</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
