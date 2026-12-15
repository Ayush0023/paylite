import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useAuth } from '../lib/auth.jsx'
import { friendlyError } from '../lib/errors.js'
import { Banner, Button, Field } from '../components/ui.jsx'
import { Logo, ThemeToggle } from '../components/Layout.jsx'

export const DEMO_USER = { identifier: 'ayush@paylite.dev', password: 'Demo@1234' }
export const DEMO_ADMIN = { identifier: 'admin@paylite.dev', password: 'Admin@1234' }

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth">
      <div className="auth-top">
        <Logo />
        <ThemeToggle />
      </div>
      <div className="auth-grid">
        <section className="auth-pitch" aria-hidden="true">
          <div className="balance-card pitch-card">
            <span className="bc-label">Wallet balance</span>
            <span className="bc-amount">₹24,860.50</span>
            <div className="bc-row"><span>ayush@paylite</span><span>This month +₹8,200</span></div>
          </div>
          <ul className="pitch-list">
            <li><Zap size={18} /> Send money to anyone on PayLite in seconds</li>
            <li><ShieldCheck size={18} /> Every payment protected by your 4-digit PIN</li>
            <li><Sparkles size={18} /> Requests, statements and spending insights built in</li>
          </ul>
          <p className="muted small">PayLite is a portfolio project. Money is simulated; no real payments are made.</p>
        </section>
        <main className="auth-card" id="main">
          <h1 className="auth-title">{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  )
}

function PasswordInput({ value, onChange, autoComplete, ...rest }) {
  const [show, setShow] = useState(false)
  return (
    <div className="input-wrap">
      <input {...rest} className="input" type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} />
      <button type="button" className="icon-btn in-input" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ identifier: '', password: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (creds = form) => {
    const fe = {}
    if (!creds.identifier.trim()) fe.identifier = 'Enter your email or phone number'
    if (!creds.password) fe.password = 'Enter your password'
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      await login(creds.identifier.trim(), creds.password)
      navigate(location.state?.from && location.state.from !== '/login' ? location.state.from : '/', { replace: true })
    } catch (e) {
      setError(e)
      setErrors(e.fieldErrors || {})
      setBusy(false)
    }
  }
  const fillDemo = (creds) => {
    setForm(creds)
    submit(creds)
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to your PayLite wallet.">
      <div className="demo-hint">
        <div>
          <strong>Demo account</strong>
          <p className="small">ayush@paylite.dev / Demo@1234 · PIN 1234</p>
        </div>
        <button type="button" className="btn btn-accent btn-sm" onClick={() => fillDemo(DEMO_USER)} disabled={busy}>Use demo account</button>
      </div>
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit() }} noValidate>
        <Banner>{error && friendlyError(error)}</Banner>
        <Field label="Email or phone" error={errors.identifier}>
          {(p) => <input {...p} className="input" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} autoComplete="username" inputMode="email" />}
        </Field>
        <Field label="Password" error={errors.password}>
          {(p) => <PasswordInput {...p} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" />}
        </Field>
        <Button type="submit" busy={busy} className="btn-primary btn-block">Log in</Button>
      </form>
      <p className="center small">New to PayLite? <Link to="/register">Create an account</Link></p>
      <p className="center small muted">
        Looking around as admin? <button type="button" className="link-btn" onClick={() => fillDemo(DEMO_ADMIN)} disabled={busy}>Use the admin account</button>
      </p>
    </AuthShell>
  )
}

export function passwordStrength(p) {
  if (!p) return { score: 0, label: '' }
  let score = 0
  if (p.length >= 8) score++
  if (p.length >= 12) score++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++
  if (/\d/.test(p)) score++
  if (/[^A-Za-z0-9]/.test(p)) score++
  const ok = p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p)
  if (!ok) return { score: Math.min(score, 1), label: 'Too weak: use 8+ characters with a letter and a digit' }
  if (score <= 2) return { score: 2, label: 'Okay' }
  if (score <= 3) return { score: 3, label: 'Good' }
  return { score: 4, label: 'Strong' }
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', pin: '', pin2: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => {
    const v = k === 'phone' || k === 'pin' || k === 'pin2' ? e.target.value.replace(/\D/g, '') : e.target.value
    setForm((f) => ({ ...f, [k]: v }))
  }
  const strength = passwordStrength(form.password)

  const validate = () => {
    const fe = {}
    if (form.fullName.trim().length < 2) fe.fullName = 'Enter your full name'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) fe.email = 'Enter a valid email'
    if (!/^\d{10}$/.test(form.phone)) fe.phone = 'Enter a 10-digit mobile number'
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) fe.password = 'Use 8+ characters with a letter and a digit'
    if (!/^\d{4}$/.test(form.pin)) fe.pin = 'PIN must be 4 digits'
    else if (form.pin !== form.pin2) fe.pin2 = "PINs don't match"
    return fe
  }

  const submit = async (e) => {
    e.preventDefault()
    const fe = validate()
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      await register({ fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone, password: form.password, pin: form.pin })
      navigate('/', { replace: true })
    } catch (err) {
      const f = { ...(err.fieldErrors || {}) }
      if (err.code === 'EMAIL_TAKEN') f.email = 'This email is already registered'
      if (err.code === 'PHONE_TAKEN') f.phone = 'This phone number is already registered'
      setErrors(f)
      setError(err)
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Create your wallet" subtitle="It takes a minute. You'll start with a ₹0 balance.">
      <form className="form" onSubmit={submit} noValidate>
        <Banner>{error && friendlyError(error)}</Banner>
        <Field label="Full name" error={errors.fullName}>
          {(p) => <input {...p} className="input" value={form.fullName} onChange={set('fullName')} autoComplete="name" />}
        </Field>
        <div className="grid-2">
          <Field label="Email" error={errors.email}>
            {(p) => <input {...p} className="input" type="email" value={form.email} onChange={set('email')} autoComplete="email" />}
          </Field>
          <Field label="Mobile number" error={errors.phone} hint="10 digits, no +91">
            {(p) => <input {...p} className="input" inputMode="numeric" maxLength={10} value={form.phone} onChange={set('phone')} autoComplete="tel-national" />}
          </Field>
        </div>
        <Field label="Password" error={errors.password}>
          {(p) => <PasswordInput {...p} value={form.password} onChange={set('password')} autoComplete="new-password" />}
        </Field>
        {form.password && (
          <div className="strength" aria-live="polite">
            <div className="strength-bar" aria-hidden="true">{[1, 2, 3, 4].map((i) => <span key={i} className={i <= strength.score ? `on s${strength.score}` : ''} />)}</div>
            <span className="small muted">Password strength: {strength.label}</span>
          </div>
        )}
        <div className="grid-2">
          <Field label="4-digit PIN" error={errors.pin} hint="Used to approve payments">
            {(p) => <input {...p} className="input pin-input" type="password" inputMode="numeric" maxLength={4} value={form.pin} onChange={set('pin')} autoComplete="off" />}
          </Field>
          <Field label="Confirm PIN" error={errors.pin2}>
            {(p) => <input {...p} className="input pin-input" type="password" inputMode="numeric" maxLength={4} value={form.pin2} onChange={set('pin2')} autoComplete="off" />}
          </Field>
        </div>
        <Button type="submit" busy={busy} className="btn-primary btn-block">Create account</Button>
      </form>
      <p className="center small">Already have an account? <Link to="/login">Log in</Link></p>
    </AuthShell>
  )
}
