import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight, FileText, HandCoins, Home, LayoutGrid, LogOut, Moon, PlusCircle, Send, ShieldCheck, Sun, User, Users,
} from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { useTheme } from '../lib/theme.jsx'
import { DEMO } from '../lib/api.js'
import { Avatar, Dialog } from './ui.jsx'

export function Logo() {
  return (
    <span className="logo" aria-label="PayLite">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 4h7.5a5.5 5.5 0 0 1 0 11H10v5H6z" fill="currentColor" /><circle cx="13.3" cy="9.5" r="2.2" fill="var(--logo-hole)" /></svg>
      </span>
      <span aria-hidden="true">Pay<b>Lite</b></span>
    </span>
  )
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      {theme === 'dark' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  )
}

export function navItems(user) {
  const items = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/send', label: 'Send', icon: Send },
    { to: '/add-money', label: 'Add money', icon: PlusCircle },
    { to: '/requests', label: 'Requests', icon: HandCoins },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
    { to: '/statements', label: 'Statements', icon: FileText },
    { to: '/contacts', label: 'Contacts', icon: Users },
    { to: '/profile', label: 'Profile', icon: User },
  ]
  if (user?.role === 'ADMIN') items.push({ to: '/admin', label: 'Admin', icon: ShieldCheck })
  return items
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const items = navItems(user)
  const tabs = ['/', '/send', '/requests', '/transactions']
  const tabItems = items.filter((i) => tabs.includes(i.to))
  const moreItems = items.filter((i) => !tabs.includes(i.to))
  const moreActive = moreItems.some((i) => location.pathname.startsWith(i.to))
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])

  const doLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="shell">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a>
      <aside className="sidebar" aria-label="Main">
        <div className="sidebar-top"><Logo /></div>
        <nav className="side-nav" aria-label="Main navigation">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <Icon size={20} aria-hidden="true" /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="side-link" onClick={doLogout}><LogOut size={20} aria-hidden="true" /> <span>Log out</span></button>
          {DEMO && <p className="demo-note">Demo data · resets on reload of a new browser</p>}
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <span className="topbar-logo"><Logo /></span>
          <div className="topbar-right">
            <ThemeToggle />
            <NavLink to="/profile" className="me-chip" aria-label={`Profile: ${user?.fullName}`}>
              <Avatar name={user?.fullName} size={34} tone="mint" />
              <span className="me-name">{user?.fullName?.split(' ')[0]}</span>
            </NavLink>
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
          {DEMO && <p className="demo-note demo-note-mobile">Demo data · resets on reload of a new browser</p>}
        </main>
      </div>

      <nav className="tabbar" aria-label="Quick navigation">
        {tabItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab-link ${isActive ? 'active' : ''}`}>
            <Icon size={22} aria-hidden="true" /><span>{label === 'Transactions' ? 'History' : label}</span>
          </NavLink>
        ))}
        <button type="button" className={`tab-link ${moreActive ? 'active' : ''}`} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
          <LayoutGrid size={22} aria-hidden="true" /><span>More</span>
        </button>
      </nav>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="More" variant="sheet" size="sm">
        <div className="more-grid">
          {moreItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className="more-item" onClick={() => setMoreOpen(false)}>
              <span className="qa-icon"><Icon size={22} aria-hidden="true" /></span>{label}
            </NavLink>
          ))}
          <button type="button" className="more-item" onClick={() => { setMoreOpen(false); doLogout() }}>
            <span className="qa-icon"><LogOut size={22} aria-hidden="true" /></span>Log out
          </button>
        </div>
      </Dialog>
    </div>
  )
}
