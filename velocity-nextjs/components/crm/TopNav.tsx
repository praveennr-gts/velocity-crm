"use client";
import { useState, useRef, useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useQueryClient } from '@tanstack/react-query';
import { useAuth, useHasPermission } from '@/store/crm-auth';
import { useProvider } from '@/store/provider';
import { vApi } from '@/lib/crm/client';
import { Ic } from './Ic';
import BrokerageSettingsModal, { BrokerageSettingsModalRefHandle } from "@/components/brokerage-settings/modals/brokerage";

const GMAIL_IC = (
  <svg width="14" height="14" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
);
const M365_IC = (
  <svg width="14" height="14" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><rect fill="#F25022" x="1" y="1" width="21" height="21"/><rect fill="#7FBA00" x="26" y="1" width="21" height="21"/><rect fill="#00A4EF" x="1" y="26" width="21" height="21"/><rect fill="#FFB900" x="26" y="26" width="21" height="21"/></svg>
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
    { label: 'Recycle Bin',    path: '/contacts?bin=1',         icon: 'Trash' },
    { label: 'Duplicates',     path: '/contacts?dup=1',         icon: 'Copy' },
  ]},
  { label: 'Marketing', path: '/marketing', dropdown: [
    { label: 'Social Media',     path: '/marketing/social',    icon: 'Share2Solid' },
    { label: 'Video Production', path: '/marketing/video',     icon: 'Video' },
    { label: 'Email Campaigns',  path: '/marketing/campaigns', icon: 'Mail' },
  ]},
  { label: 'Websites',  path: '/websites', dropdown: [
    { label: 'Brokerage Website', path: '/websites/broker', icon: 'Globe' },
    { label: 'Agent Website',     path: '/websites/agent',  icon: 'Globe' },
  ]},
  { label: 'Company',   path: '#', dropdown: [
    { label: 'Brokerage',      path: '#', modal: 'brokerage' as const, icon: 'Settings' },
    { label: 'My Listings',    path: '/mylistingmanagernew',    icon: 'Home' },
    { label: 'Agents',         path: '/agentmanager',      icon: 'Users' },
    { label: 'Teams',          path: '/teamsmanager',       icon: 'Users' },
    { label: 'Offices',        path: '/officemanager',     icon: 'Building' },
    { label: 'MLS Integration',path: '/mlsintegration',         icon: 'Globe' },
  ]},
  { label: 'Account',   path: '/myaccount', dropdown: [
    // 'reset-demo' is a sentinel — the click handler intercepts it
    // before router.push() runs. Same UX the original at port 8000 uses
    // (Account → Reset Demo Data) so the menu placement matches.
    { label: 'Reset Demo Data', path: '/myaccount', action: 'reset-demo' as const, icon: 'RotateCcw' },
  ]},
  { label: 'Help',      path: '/help' },
];

export default function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const _searchParams = useSearchParams();
  const search = _searchParams.toString() ? "?" + _searchParams.toString() : "";
  const storeUser = useAuth((s) => s.user);
  // Fall back to the NextAuth session for identity. The session is seeded
  // server-side (SessionProvider session={authSession}), so it's present during
  // SSR and the first client paint — whereas the persisted Zustand store is
  // empty until localStorage rehydrates after hydration. Gating the header on
  // the store alone briefly hid it on refresh (the flash). With the session
  // fallback the header renders immediately and upgrades to the richer store
  // user once it rehydrates.
  const { data: session } = useSession();
  const su = session?.user as { name?: string; platformRole?: string; role?: string } | undefined;
  const user = storeUser ?? (su ? { name: su.name || '', platformRole: su.platformRole } : null);
  const isAgent = useAuth((s) => s.user?.userType === 'agent');
  const queryClient = useQueryClient();
  const brokerageRef = useRef<BrokerageSettingsModalRefHandle>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [connHover, setConnHover] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Logout transition: a branded overlay cross-dissolves in (logo zoom) and
  // covers the screen while we sign out, so the header never visibly drops
  // before /login appears. We deliberately do NOT clear the auth store eagerly
  // — that nulls `user`, which makes this component return null (line ~80) and
  // unmounts the overlay mid-transition (the flash). signOut() redirects to
  // /login; SessionSync clears the store on the fresh load.
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    if (!signingOut) return;
    // The overlay animates in via CSS (.vel-logout-* classes); after it has
    // played, hand off to signOut() which redirects to /login (covered the
    // whole time). setTimeout — not rAF — so it still fires if the tab blurs.
    const t = setTimeout(() => { signOut({ callbackUrl: '/login' }); }, 1150);
    return () => clearTimeout(t);
  }, [signingOut]);
  const userCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openUserMenu = () => { if (userCloseTimer.current) clearTimeout(userCloseTimer.current); setUserOpen(true); };
  const closeUserMenuSoon = () => { if (userCloseTimer.current) clearTimeout(userCloseTimer.current); userCloseTimer.current = setTimeout(() => setUserOpen(false), 160); };

  // Provider connection state — from the shared ProviderProvider context.
  const { emailUser, justConnected, connecting, connect, openConnect, syncNow } = useProvider();

  const hasMlsPermission = useHasPermission("manage-mls-action-button");

  // Guard: hide nav on the auth pages and before session loads
  if (!user || pathname === "/login" || pathname === "/signup" || pathname === "/verify-email") return null;

  // Declared here (before the coordinator early-return below, which uses it).
  const initials = (user?.name || 'TA').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  // Coordinator view — stripped-down nav with only MLS Integration + user menu
  if (hasMlsPermission || user.platformRole === "mls_coordinator") {
    return (
      <>
      <div className="top-nav">
        <div className="tn-logo">
          <img src="/gabriels_logowhite.png" alt="Gabriels Digital Marketing Suite" style={{ height: 38 }} />
        </div>
        <div className="tn-center">
          <div className="tn-wrap">
            <div
              className={"tn-item" + (pathname === "/mlsintegration" ? " dd-open" : "")}
              style={pathname === "/mlsintegration" ? { color: "#fff" } : undefined}
              onClick={() => router.push("/mlsintegration")}
            >
              MLS Integration
            </div>
          </div>
        </div>
        <div className="tn-user-wrap" style={{ position: "absolute", right: 38, top: 0, bottom: 0, width: 48, display: "flex", alignItems: "center" }} onMouseEnter={openUserMenu} onMouseLeave={closeUserMenuSoon}>
          <button className="tn-user" style={{ position: "relative", right: 0, top: 0, transform: "none" }}>
            <svg width="48" height="48" viewBox="0 0 48 48" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
              <circle cx="24" cy="24" r="23" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {initials}
          </button>
          {userOpen && (
            <div className="tn-dd" style={{ right: -14, left: "auto", minWidth: 0, width: 160 }}>
              <div className="tn-dd-item" onClick={() => { setUserOpen(false); setSigningOut(true); }}>
                <Ic name="LogOut" size={15} /><span>Logout</span>
              </div>
            </div>
          )}
        </div>
      </div>
      {signingOut && (
        <div aria-hidden className="vel-logout-overlay" style={{ position: "fixed", inset: 0, zIndex: 5000, background: "#0f1720", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18 }}>
          <div className="vel-logout-stage">
            <svg className="vel-atom" width="120" height="120" viewBox="0 0 120 120" fill="none">
              <g className="vr vr1"><ellipse cx="60" cy="60" rx="52" ry="20" stroke="#5ad1f0" strokeWidth="5" /></g>
              <g className="vr vr2"><ellipse cx="60" cy="60" rx="52" ry="20" stroke="#2f9fe0" strokeWidth="5" /></g>
              <g className="vr vr3"><ellipse cx="60" cy="60" rx="52" ry="20" stroke="#2767b8" strokeWidth="5" /></g>
              <circle className="vnuc" cx="60" cy="60" r="7" fill="#bfefff" />
            </svg>
            <div style={{ color: "#cbd5e1", fontSize: 17, fontWeight: 600, letterSpacing: ".2em", paddingLeft: ".2em" }}>DIGITAL MARKETING SUITE</div>
          </div>
          <div className="vel-logout-caption" style={{ color: "#94a3b8", fontSize: 13, fontWeight: 500, letterSpacing: ".02em" }}>Signing you out…</div>
        </div>
      )}
      </>
    );
  }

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
    item.path === '/' ? pathname === '/dashboard' : pathname.startsWith(item.path);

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

  return (
    <>
    <div className="top-nav">
      <div className="tn-logo">
        {/* Logo PNG — same asset the original app at port 8000 uses
            (crm/gabriels_logowhite.png copied to crm/app/public/). At
            height 38 the PNG renders atom + GABRIELS + DIGITAL MARKETING
            SUITE identical to the original. */}
        <img src="/gabriels_logowhite.png" alt="Gabriels Digital Marketing Suite" style={{ height: 38 }} />
      </div>

      <div className="tn-center">
        {(isAgent
          ? TN_ITEMS.map(it => {
              if (it.label === 'Company') return {
                label: 'Listings',
                path: '#',
                dropdown: [
                  { label: 'My Listings',  path: '/mylistingmanagernew',          icon: 'Home'  },
                  { label: 'MLS Listings', path: '/mylistingmanagernew?view=mls', icon: 'Globe' },
                ],
              };
              if (it.label === 'Websites') return {
                ...it,
                dropdown: [{ label: 'Agent Website', path: '/websites/agent', icon: 'Globe' }],
              };
              return it;
            })
          : TN_ITEMS.map(it => it.label === 'Websites'
              ? { ...it, dropdown: [{ label: 'Brokerage Website', path: '/websites/broker', icon: 'Globe' }] }
              : it)
        ).map((it) => {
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
                onClick={() => { if (it.path !== '#') router.push(resolveParentPath(it)); }}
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
                          if ('modal' in sub && sub.modal === 'brokerage') {
                            brokerageRef.current?.open('settings');
                            return;
                          }
                          if (hasAction && sub.action === 'reset-demo') {
                            handleReset();
                            return;
                          }
                          router.push(sub.path);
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

      <div className="tn-user-wrap" style={{ position: 'absolute', right: 38, top: 0, bottom: 0, width: 48, display: 'flex', alignItems: 'center' }} onMouseEnter={openUserMenu} onMouseLeave={closeUserMenuSoon}>
        <button className="tn-user" style={{ position: 'relative', right: 0, top: 0, transform: 'none' }}>
          <svg width="48" height="48" viewBox="0 0 48 48" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <circle cx="24" cy="24" r="23" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {initials}
          {justConnected && <span className="tn-user-orbit" />}
          {emailUser && !justConnected && <span className="tn-user-dot" style={emailUser.warning ? { background: 'var(--warning)', borderColor: '#000', boxShadow: '0 0 6px rgba(var(--amber-500-rgb),.7)' } : undefined} />}
        </button>
        {userOpen && <div aria-hidden style={{ position: 'absolute', right: -38, top: 0, bottom: 0, width: 210, cursor: 'pointer' }} />}
        {userOpen && (
          <div className="tn-dd" style={{ right: -14, left: 'auto', minWidth: 0, width: 160 }}>
            {emailUser ? (
              <>
                <div className="tn-dd-item" onMouseEnter={() => setConnHover(true)} onMouseLeave={() => setConnHover(false)}
                  style={{ color: emailUser.warning ? 'var(--warning)' : '#F4BD58', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {emailUser.provider === 'gmail' ? GMAIL_IC : M365_IC}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, ...(connHover && emailUser.username ? { fontSize: 11, fontWeight: 400, color: emailUser.warning ? 'var(--warning)' : '#F4BD58' } : {}) }}>
                    {connHover && emailUser.username ? emailUser.username : 'Connected'}
                  </span>
                </div>
                <div className="tn-dd-item" onClick={() => { setUserOpen(false); syncNow(); }} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Ic name="Sync" size={14} /><span>Sync Now</span>
                </div>
              </>
            ) : (
              <>
                <div className="tn-dd-item" onClick={() => { setUserOpen(false); connect('gmail'); }} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {connecting ? <span style={{ fontSize: 11, color: '#94a3b8' }}>Connecting…</span> : <>{GMAIL_IC}<span>Google</span></>}
                </div>
                <div className="tn-dd-item" onClick={() => { setUserOpen(false); connect('microsoft365'); }} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {M365_IC}<span>Microsoft 365</span>
                </div>
              </>
            )}
            <div className="tn-dd-item" onClick={() => { setUserOpen(false); setSigningOut(true); }}>
              <Ic name="LogOut" size={15} /><span>Logout</span>
            </div>
          </div>
        )}
      </div>
    </div>

      {/* Logout transition — branded cross-dissolve with a gentle logo zoom.
          Covers the screen until signOut() navigates to /login, which starts
          covered in the same #0f1720 and fades away (see components/auth/AuthView.tsx),
          so the two halves read as one continuous dissolve. */}
      <BrokerageSettingsModal ref={brokerageRef} />

      {signingOut && (
        <div
          aria-hidden
          className="vel-logout-overlay"
          style={{
            position: 'fixed', inset: 0, zIndex: 5000, background: '#0f1720',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18,
          }}
        >
          {/* Just the atom mark, no text — it's a quick sign-out. The brand PNG
              bakes in the "DIGITAL MARKETING SUITE" wordmark, so we crop to the
              atom: a pixel scan showed the atom spans the left 1.5–22.7% of the
              image and the wordmark starts at 26.3%, so this 24%-wide
              overflow-hidden window shows the atom alone (no text bleed, no clip).
              Width is ~24% of the rendered image width (height 100 → ~482px wide
              → 116px). Gentle fade/scale/enlarge via .vel-logout-stage. */}
          <div className="vel-logout-stage" style={{ width: 116, height: 100, overflow: 'hidden' }}>
            {/* maxWidth:'none' is required: a global `img{max-width:100%}` reset
                otherwise squishes the whole logo into the 116px box (showing the
                text). With natural width (~482px), overflow:hidden crops to the
                atom. */}
            <img src="/gabriels_logowhite.png" alt="" style={{ height: 100, width: 'auto', maxWidth: 'none', display: 'block' }} />
          </div>
        </div>
      )}
    </>
  );
}
