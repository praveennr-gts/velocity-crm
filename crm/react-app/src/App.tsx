import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import AppShell from '@/components/layout/AppShell'
import LoginPage from '@/pages/auth/LoginPage'

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/',
    element: <ProtectedRoute><AppShell /></ProtectedRoute>,
    children: [
      { index: true, lazy: () => import('@/pages/dashboard/DashboardPage').then(m => ({ Component: m.default })) },
      { path: 'contacts', lazy: () => import('@/pages/contacts/ContactsPage').then(m => ({ Component: m.default })) },
      { path: 'contacts/new', lazy: () => import('@/pages/contacts/ContactFormPage').then(m => ({ Component: m.default })) },
      { path: 'contacts/:id', lazy: () => import('@/pages/contacts/ContactDetailPage').then(m => ({ Component: m.default })) },
      { path: 'leads', lazy: () => import('@/pages/leads/LeadsPage').then(m => ({ Component: m.default })) },
      { path: 'leads/new', lazy: () => import('@/pages/leads/LeadFormPage').then(m => ({ Component: m.default })) },
      { path: 'leads/:id', lazy: () => import('@/pages/leads/LeadDetailPage').then(m => ({ Component: m.default })) },
      { path: 'social',    lazy: () => import('@/pages/social/SocialPage').then(m => ({ Component: m.default })) },
      { path: 'listings',  lazy: () => import('@/pages/listings/ListingsPage').then(m => ({ Component: m.default })) },
      { path: 'calendar',  lazy: () => import('@/pages/calendar/CalendarPage').then(m => ({ Component: m.default })) },
      { path: 'inbox',     lazy: () => import('@/pages/inbox/InboxPage').then(m => ({ Component: m.default })) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user)
  return user ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return <RouterProvider router={router} />
}
