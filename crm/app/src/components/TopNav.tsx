import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../store/auth';

// Top navigation — uses the EXACT class names from the original
// (.top-nav, .tn-logo, .tn-center, .tn-wrap, .tn-item, .tn-dd*, .tn-user)
// defined in global.css. The styling is preserved by construction —
// same classes + same CSS = same pixels.
//
// Routes are React Router routes now; the active state derives from
// the URL instead of internal state. Visual behavior identical.

const TN_ITEMS = [
  { label: 'Dashboard', path: '/' },
  { label: 'Contacts',  path: '/contacts', dropdown: [
    { label: 'Active Clients', path: '/contacts' },
    { label: 'Inbox',          path: '/contacts/inbox' },
    { label: 'Calendar',       path: '/contacts/calendar', comingSoon: true },
  ]},
  { label: 'Marketing', path: '/marketing', dropdown: [
    { label: 'Social Media', path: '/marketing/social' },
    { label: 'Campaigns',    path: '/marketing/campaigns', comingSoon: true },
  ]},
  { label: 'Websites',  path: '/websites' },
  { label: 'Company',   path: '/company' },
  { label: 'Account',   path: '/account' },
  { label: 'Help',      path: '/help' },
];

export default function TopNav() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const [hovered, setHovered] = useState<string | null>(null);
  const [userOpen, setUserOpen] = useState(false);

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
                style={active ? { color: '#fff', borderBottom: '2px solid #5a52e0' } : undefined}
                onClick={() => { nav(it.path); }}
              >
                {it.label}
              </div>
              {showDd && (
                <div className="tn-dd">
                  {it.dropdown!.map((sub) => (
                    <div
                      key={sub.label}
                      className={'tn-dd-item' + (pathname === sub.path ? ' active' : '')}
                      onClick={() => { if (!('comingSoon' in sub) || !sub.comingSoon) nav(sub.path); }}
                      style={'comingSoon' in sub && sub.comingSoon ? { opacity: 0.5, cursor: 'default' } : undefined}
                    >
                      {sub.label}{'comingSoon' in sub && sub.comingSoon && <span style={{ marginLeft: 'auto', fontSize: 9, color: '#94a3b8' }}>soon</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="tn-user-wrap" style={{ position: 'absolute', right: 38, top: '50%', transform: 'translateY(-50%)' }} onMouseEnter={() => setUserOpen(true)} onMouseLeave={() => setUserOpen(false)}>
        <button className="tn-user">{initials}</button>
        {userOpen && (
          <div className="tn-dd" style={{ right: 0, left: 'auto' }}>
            <div className="tn-dd-item">{user?.email || 'Signed in'}</div>
            <div className="tn-dd-item" onClick={() => { logout(); nav('/login'); }}>Sign out</div>
          </div>
        )}
      </div>
    </div>
  );
}
