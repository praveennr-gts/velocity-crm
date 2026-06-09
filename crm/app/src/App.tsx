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
import './api/client';   // installs window.vApi etc. on load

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
      <Route path="/contacts/inbox"    element={<Protected><Shell title="Inbox"><Inbox /></Shell></Protected>} />
      <Route path="/contacts/calendar" element={<Protected><Shell title="Calendar"><Calendar /></Shell></Protected>} />
      <Route path="/contacts/:id" element={<Protected><Shell title="Contact" hideToolbar><ContactDetail /></Shell></Protected>} />
      <Route path="/marketing"        element={<Navigate to="/marketing/social" replace />} />
      <Route path="/marketing/social" element={<Protected><Shell title="Social Media"><SocialMarketing /></Shell></Protected>} />
      <Route path="*"                 element={<Navigate to="/" replace />} />
    </Routes>
  );
}
