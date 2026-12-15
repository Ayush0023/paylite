import { Navigate, RouterProvider, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth.jsx'
import { ThemeProvider } from './lib/theme.jsx'
import { ToastProvider } from './lib/toast.jsx'
import Layout from './components/Layout.jsx'
import { Skeleton } from './components/ui.jsx'
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx'
import HomePage from './pages/HomePage.jsx'
import SendPage from './pages/SendPage.jsx'
import AddMoneyPage from './pages/AddMoneyPage.jsx'
import RequestsPage from './pages/RequestsPage.jsx'
import TransactionsPage from './pages/TransactionsPage.jsx'
import StatementsPage from './pages/StatementsPage.jsx'
import ContactsPage from './pages/ContactsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

function Splash() {
  return (
    <div className="splash" aria-busy="true" aria-label="Loading PayLite">
      <Skeleton width={140} height={28} />
      <Skeleton width="min(420px, 90vw)" height={180} radius={22} />
    </div>
  )
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (user) return <Navigate to="/" replace />
  return children
}

function RequireAdmin({ children }) {
  const { user } = useAuth()
  if (user?.role !== 'ADMIN') return <NotFoundPage forbidden />
  return children
}

export const routes = [
  { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
  { path: '/register', element: <GuestOnly><RegisterPage /></GuestOnly> },
  {
    path: '/',
    element: <RequireAuth><Layout /></RequireAuth>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'send', element: <SendPage /> },
      { path: 'add-money', element: <AddMoneyPage mode="add" /> },
      { path: 'withdraw', element: <AddMoneyPage mode="withdraw" /> },
      { path: 'requests', element: <RequestsPage /> },
      { path: 'transactions', element: <TransactionsPage /> },
      { path: 'statements', element: <StatementsPage /> },
      { path: 'contacts', element: <ContactsPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'admin', element: <RequireAdmin><AdminPage /></RequireAdmin> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export default function App({ router }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
