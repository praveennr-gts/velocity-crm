import { Routes, Route, Navigate } from 'react-router-dom';
import TopNav from './components/TopNav';
import PageToolbar from './components/PageToolbar';
import Dashboard from './pages/Dashboard';
import Contacts from './pages/Contacts';
import ContactDetail from './pages/ContactDetail';
import SocialMarketing from './pages/SocialMarketing';
import Inbox from './pages/Inbox';
import Calendar from './pages/Calendar';
import Login from './pages/Login';
import { useAuth } from './store/auth';
import { ProviderProvider } from './store/provider';
import './api/client';   // installs window.vApi etc. on load

// Internal routing. The original app handled this with state (top-nav
// active item picks the page); we use React Router so URLs work
// (back button, deep-link, etc.) without changing any of the ported
// components — they just live behind routes.
function Protected({ children }: { children: React.ReactNode }) {
  const token = useAuth((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function Shell({ children, title, hideToolbar }: { children: React.ReactNode; title: string; hideToolbar?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TopNav />
      {!hideToolbar && <PageToolbar title={title} />}
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <ProviderProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/"          element={<Protected><Shell title="Dashboard"><Dashboard /></Shell></Protected>} />
      <Route path="/contacts"  element={<Protected><Shell title="Contacts"><Contacts /></Shell></Protected>} />
      {/* Static /contacts/inbox is declared before /contacts/:id; React
          Router v6 ranks the static segment above the dynamic one anyway. */}
      <Route path="/contacts/inbox" element={<Protected><Shell title="Inbox"><Inbox /></Shell></Protected>} />
      <Route path="/contacts/calendar" element={<Protected><Shell title="Calendar"><Calendar /></Shell></Protected>} />
      <Route path="/contacts/:id" element={<Protected><Shell title="Contact" hideToolbar><ContactDetail /></Shell></Protected>} />
      <Route path="/marketing"        element={<Navigate to="/marketing/social" replace />} />
      <Route path="/marketing/social" element={<Protected><Shell title="Social Media"><SocialMarketing /></Shell></Protected>} />
      <Route path="/marketing/video" element={<Protected><Shell title="Video Production"><Placeholder name="Video Production" description="Produce listing videos and publish them to YouTube, with automatic embedding on the website listing detail pages." noLegacy /></Shell></Protected>} />
      <Route path="/marketing/automation" element={<Protected><Shell title="Automation"><Placeholder name="Automation" description="Automate follow-up activities — trigger tasks, reminders, and outreach based on contact status, timelines, and key events." noLegacy /></Shell></Protected>} />
      <Route path="/websites"         element={<Protected><Shell title="Websites"><Placeholder name="Websites" description="Agent website + property websites. Templates, domains, and live previews." /></Shell></Protected>} />
      <Route path="/company"                element={<Navigate to="/company/listings" replace />} />
      <Route path="/company/listings"       element={<Protected><Shell title="My Listings"><Placeholder name="My Listings" description="Manage your active and inactive listings — enter new listings, track status, showings, and marketing." /></Shell></Protected>} />
      <Route path="/company/agents"         element={<Protected><Shell title="Agents"><Placeholder name="Agents" description="Manage agents in your brokerage — profiles, websites, and permissions." /></Shell></Protected>} />
      <Route path="/company/teams"          element={<Protected><Shell title="Teams"><Placeholder name="Teams" description="Create and manage agent teams within your office." /></Shell></Protected>} />
      <Route path="/company/offices"        element={<Protected><Shell title="Offices"><Placeholder name="Offices" description="Manage your brokerage office locations and assignments." /></Shell></Protected>} />
      <Route path="/company/mls"            element={<Protected><Shell title="MLS Integration"><Placeholder name="MLS Integration" description="Connect and configure your MLS feeds for automatic listing syndication." /></Shell></Protected>} />
      <Route path="/account"          element={<Protected><Shell title="Account"><Placeholder name="Account" description="Profile, billing, integrations, and notification preferences." /></Shell></Protected>} />
      <Route path="/help"             element={<Protected><Shell title="Help"><Placeholder name="Help" description="Documentation, support, and the in-app tour." /></Shell></Protected>} />
      <Route path="*"                 element={<Navigate to="/" replace />} />
    </Routes>
    </ProviderProvider>
  );
}

// Placeholder rendered for pages we haven't ported yet — keeps routes
// alive without bringing in stub UI that could be confused for finished.
// Shows a clear "ported next" notice + a pointer to the original at
// port 8000 so the agent can still get work done.
function Placeholder({ name, description, noLegacy }: { name: string; description?: string; noLegacy?: boolean }) {
  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 40,
    }}>
      <div style={{
        maxWidth: 520, textAlign: 'center',
        background: '#fff', border: '1px solid #e2e8f0',
        borderRadius: 12, padding: 40,
        boxShadow: '0 1px 3px rgba(0,0,0,.04)',
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 48, height: 48, borderRadius: '50%',
          background: '#eef0ff', marginBottom: 16,
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--primary)' }}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600, color: '#334155' }}>{name}</h2>
        {description && (
          <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 13, lineHeight: 1.5 }}>{description}</p>
        )}
        {noLegacy ? (
          <div style={{
            fontSize: 11, color: '#94a3b8', textTransform: 'uppercase',
            letterSpacing: '.5px', fontWeight: 600,
          }}>On the roadmap</div>
        ) : (
          <>
            <div style={{
              fontSize: 11, color: '#94a3b8', textTransform: 'uppercase',
              letterSpacing: '.5px', fontWeight: 600,
            }}>Ports next</div>
            <div style={{ marginTop: 4, fontSize: 11, color: '#94a3b8' }}>
              For full functionality, use the original app at <span style={{ color: 'var(--primary)', fontWeight: 600 }}>localhost:8000</span>.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
