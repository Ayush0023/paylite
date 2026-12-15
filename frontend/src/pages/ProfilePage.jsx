import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { api, DEMO, resetDemoData } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useTheme } from '../lib/theme.jsx'
import { useToast } from '../lib/toast.jsx'
import { friendlyError } from '../lib/errors.js'
import { formatDate } from '../lib/format.js'
import { Avatar, Banner, Button, ConfirmDialog, Field, PageHeader, StatusPill } from '../components/ui.jsx'
import { passwordStrength } from './AuthPages.jsx'

function NameForm() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user.fullName)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (name.trim().length < 2) { setError({ fieldErrors: { fullName: 'Enter your full name' } }); return }
    setBusy(true)
    setError(null)
    try {
      setUser(await api.updateMe(name.trim()))
      toast.success('Name updated')
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field label="Full name" error={error?.fieldErrors?.fullName}>
        {(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
      </Field>
      {error?.code && <Banner>{friendlyError(error)}</Banner>}
      <Button type="submit" busy={busy} disabled={name.trim() === user.fullName} className="btn-primary">Save name</Button>
    </form>
  )
}

function PasswordForm() {
  const toast = useToast()
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const strength = passwordStrength(f.newPassword)
  const submit = async (e) => {
    e.preventDefault()
    const fe = {}
    if (!f.currentPassword) fe.currentPassword = 'Enter your current password'
    if (f.newPassword.length < 8 || !/[A-Za-z]/.test(f.newPassword) || !/\d/.test(f.newPassword)) fe.newPassword = 'Use 8+ characters with a letter and a digit'
    else if (f.newPassword !== f.confirm) fe.confirm = "Passwords don't match"
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      await api.changePassword(f.currentPassword, f.newPassword)
      toast.success('Password changed')
      setF({ currentPassword: '', newPassword: '', confirm: '' })
    } catch (err) {
      setError(err)
      setErrors(err.code === 'BAD_CREDENTIALS' ? { currentPassword: 'Current password is wrong' } : err.fieldErrors || {})
    } finally {
      setBusy(false)
    }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Banner>{error && error.code !== 'BAD_CREDENTIALS' && friendlyError(error)}</Banner>
      <Field label="Current password" error={errors.currentPassword}>
        {(p) => <input {...p} className="input" type="password" value={f.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" />}
      </Field>
      <Field label="New password" error={errors.newPassword} hint={f.newPassword ? `Strength: ${strength.label}` : '8+ characters with a letter and a digit'}>
        {(p) => <input {...p} className="input" type="password" value={f.newPassword} onChange={set('newPassword')} autoComplete="new-password" />}
      </Field>
      <Field label="Confirm new password" error={errors.confirm}>
        {(p) => <input {...p} className="input" type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />}
      </Field>
      <Button type="submit" busy={busy}>Change password</Button>
    </form>
  )
}

function PinForm() {
  const toast = useToast()
  const [f, setF] = useState({ password: '', newPin: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    const fe = {}
    if (!f.password) fe.password = 'Enter your password'
    if (!/^\d{4}$/.test(f.newPin)) fe.newPin = 'PIN must be 4 digits'
    else if (f.newPin !== f.confirm) fe.confirm = "PINs don't match"
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      await api.changePin(f.password, f.newPin)
      toast.success('PIN changed')
      setF({ password: '', newPin: '', confirm: '' })
    } catch (err) {
      setError(err)
      setErrors(err.code === 'BAD_CREDENTIALS' ? { password: 'Password is wrong' } : err.fieldErrors || {})
    } finally {
      setBusy(false)
    }
  }
  const setDigits = (k) => (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 4) })
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Banner>{error && error.code !== 'BAD_CREDENTIALS' && friendlyError(error)}</Banner>
      <Field label="Account password" error={errors.password}>
        {(p) => <input {...p} className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" />}
      </Field>
      <div className="grid-2">
        <Field label="New PIN" error={errors.newPin}>
          {(p) => <input {...p} className="input pin-input" type="password" inputMode="numeric" maxLength={4} value={f.newPin} onChange={setDigits('newPin')} autoComplete="off" />}
        </Field>
        <Field label="Confirm PIN" error={errors.confirm}>
          {(p) => <input {...p} className="input pin-input" type="password" inputMode="numeric" maxLength={4} value={f.confirm} onChange={setDigits('confirm')} autoComplete="off" />}
        </Field>
      </div>
      <Button type="submit" busy={busy}>Change PIN</Button>
    </form>
  )
}

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const { choice, setChoice } = useTheme()
  const navigate = useNavigate()
  const toast = useToast()
  const [resetOpen, setResetOpen] = useState(false)

  const doLogout = () => { logout(); navigate('/login', { replace: true }) }
  const resetDemo = async () => {
    await resetDemoData()
    setResetOpen(false)
    logout()
    toast.info('Demo data reset. Log in again with the demo account')
    navigate('/login', { replace: true })
  }

  const details = [
    ['Email', user.email],
    ['Phone', user.phone],
    ['Handle', user.handle],
    ['Member since', formatDate(user.createdAt)],
    ['Wallet', <StatusPill key="w" status={user.wallet.status} />],
  ]
  if (user.role === 'ADMIN') details.push(['Role', 'Admin'])

  return (
    <div className="page">
      <PageHeader title="Profile" subtitle="Your details, security and preferences." />
      <section className="card profile-head">
        <Avatar name={user.fullName} size={64} tone="mint" />
        <div>
          <p className="big strong">{user.fullName}</p>
          <p className="muted">{user.handle}</p>
        </div>
      </section>

      <div className="grid-profile">
        <section className="card" aria-labelledby="p-details">
          <h2 id="p-details" className="card-title">Account</h2>
          <NameForm />
          <dl className="detail-list">
            {details.map(([k, v]) => <div key={k} className="detail-row"><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="muted small">Email and phone can't be changed here. Contact support if they're wrong.</p>
        </section>

        <section className="card" aria-labelledby="p-look">
          <h2 id="p-look" className="card-title">Appearance</h2>
          <div className="seg seg-lg" role="radiogroup" aria-label="Theme">
            {[['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]].map(([v, l, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={choice === v} className={`seg-btn ${choice === v ? 'on' : ''}`} onClick={() => setChoice(v)}>
                <Icon size={16} aria-hidden="true" /> {l}
              </button>
            ))}
          </div>
          <p className="muted small">System follows your device setting.</p>
          <div className="divider" />
          <h2 className="card-title">Session</h2>
          <button type="button" className="btn btn-ghost" onClick={doLogout}><LogOut size={18} aria-hidden="true" /> Log out</button>
          {DEMO && (
            <>
              <div className="divider" />
              <h2 className="card-title">Demo</h2>
              <p className="muted small">Demo data lives in this browser only. Resetting brings back the sample users and history.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setResetOpen(true)}><RotateCcw size={18} aria-hidden="true" /> Reset demo</button>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="p-pass">
          <h2 id="p-pass" className="card-title"><KeyRound size={18} aria-hidden="true" /> Change password</h2>
          <PasswordForm />
        </section>
        <section className="card" aria-labelledby="p-pin">
          <h2 id="p-pin" className="card-title"><KeyRound size={18} aria-hidden="true" /> Change PIN</h2>
          <p className="muted small">Your PIN approves payments. You'll need your account password to change it.</p>
          <PinForm />
        </section>
      </div>
      <ConfirmDialog
        open={resetOpen}
        title="Reset demo data?"
        message="All changes made in this browser (payments, requests, new accounts) will be erased and the sample data restored. You'll be logged out."
        confirmLabel="Reset demo"
        tone="danger"
        onConfirm={resetDemo}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  )
}
