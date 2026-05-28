import { Routes, Route, Navigate } from 'react-router-dom';
import TopNav from './components/TopNav';
import PageToolbar from './components/PageToolbar';
import Dashboard from './pages/Dashboard';
import Contacts from './pages/Contacts';
import ContactDetail from './pages/ContactDetail';
import Login from './pages/Login';
import { useAuth } from './store/auth';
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
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/"          element={<Protected><Shell title="Dashboard"><Dashboard /></Shell></Protected>} />
      <Route path="/contacts"  element={<Protected><Shell title="Contacts"><Contacts /></Shell></Protected>} />
      <Route path="/contacts/:id" element={<Protected><Shell title="Contact" hideToolbar><ContactDetail /></Shell></Protected>} />
      <Route path="/marketing" element={<Protected><Shell title="Marketing"><Placeholder name="Marketing" /></Shell></Protected>} />
      <Route path="*"          element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// Placeholder rendered for pages we haven't ported yet — keeps routes
// alive without bringing in stub UI that could be confused for finished.
function Placeholder({ name }: { name: string }) {
  return (
    <div style={{ padding: 40, color: '#64748b', fontSize: 13 }}>
      <h2 style={{ marginBottom: 8, color: '#334155' }}>{name}</h2>
      <p>This page hasn't been ported yet. Coming in a follow-on commit — see migration plan.</p>
    </div>
  );
}
