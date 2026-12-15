import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, CheckCircle2, CreditCard, Info, Smartphone, Snowflake } from 'lucide-react'
import { api, newIdempotencyKey } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { friendlyError } from '../lib/errors.js'
import { formatDateTime, formatINR, parseAmount } from '../lib/format.js'
import { Banner, Button, PageHeader, Tabs } from '../components/ui.jsx'
import PinDialog from '../components/PinDialog.jsx'
import { CopyButton } from '../components/Transactions.jsx'
import { AmountInput, amountError } from './SendPage.jsx'

const METHODS = [
  { value: 'UPI', label: 'UPI', icon: Smartphone, sub: 'Any UPI app' },
  { value: 'CARD', label: 'Card', icon: CreditCard, sub: 'Debit or credit' },
  { value: 'NETBANKING', label: 'Net banking', icon: Building2, sub: 'All major banks' },
]

function Success({ title, t, onAgain, againLabel }) {
  const navigate = useNavigate()
  return (
    <section className="card success-card" aria-live="polite">
      <span className="success-icon"><CheckCircle2 size={44} aria-hidden="true" /></span>
      <h2 className="page-title">{title}</h2>
      <p className="success-amount money">{formatINR(t.amount)}</p>
      <div className="ref-box">
        <div><span className="muted small block">Reference</span><code className="ref">{t.reference}</code></div>
        <CopyButton text={t.reference} />
      </div>
      <p className="muted small">{formatDateTime(t.createdAt)} · Balance now {formatINR(t.balanceAfter)}</p>
      <div className="btn-row">
        <button type="button" className="btn btn-ghost" onClick={onAgain}>{againLabel}</button>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Done</button>
      </div>
    </section>
  )
}

function AddForm({ wallet, onDone }) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('UPI')
  const [error, setError] = useState(null)
  const [fieldError, setFieldError] = useState(null)
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)
  const room = Math.max(0, wallet.balanceCap - wallet.balance)

  // A new amount or method is a new payment, so it gets a new idempotency key.
  useEffect(() => { keyRef.current = null }, [amount, method])

  const submit = async (e) => {
    e.preventDefault()
    const ae = amountError(amount)
    setFieldError(ae)
    setError(null)
    if (ae) return
    if (parseAmount(amount) > room) { setFieldError(`Your wallet can hold up to ₹2,00,000. You can add ${formatINR(room)} more`); return }
    if (!keyRef.current) keyRef.current = newIdempotencyKey()
    setBusy(true)
    try {
      const t = await api.topUp(parseAmount(amount), method, keyRef.current)
      onDone(t)
    } catch (err) {
      setError(err)
      if (err.fieldErrors?.amount) setFieldError(err.fieldErrors.amount)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <div className="sim-note"><Info size={16} aria-hidden="true" /> Simulated, no real money moves. Nothing is charged to your bank or card.</div>
      <Banner>{error && friendlyError(error)}</Banner>
      <AmountInput value={amount} onChange={setAmount} error={fieldError} chips={[500, 1000, 5000]} hint={`Up to ₹50,000 at a time. Wallet can hold ₹2,00,000 (room for ${formatINR(room, { whole: true })}).`} />
      <fieldset className="tiles">
        <legend>Pay with</legend>
        {METHODS.map(({ value, label, icon: Icon, sub }) => (
          <label key={value} className={`tile ${method === value ? 'on' : ''}`}>
            <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
            <span className="qa-icon"><Icon size={22} aria-hidden="true" /></span>
            <span className="tile-text"><span className="strong">{label}</span><span className="muted small">{sub}</span></span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" busy={busy} className="btn-primary btn-block" disabled={wallet.status === 'FROZEN'}>
        Add {parseAmount(amount) > 0 ? formatINR(parseAmount(amount)) : 'money'}
      </Button>
    </form>
  )
}

function WithdrawForm({ wallet, onDone, onRefresh }) {
  const [amount, setAmount] = useState('')
  const [fieldError, setFieldError] = useState(null)
  const [error, setError] = useState(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [busy, setBusy] = useState(false)
  const limitLeft = Math.max(0, wallet.dailyLimit - wallet.spentToday)

  const review = (e) => {
    e.preventDefault()
    let ae = amountError(amount, { balance: wallet.balance })
    if (!ae && parseAmount(amount) > limitLeft) ae = `Over your daily limit. You can move ${formatINR(limitLeft)} more today`
    setFieldError(ae)
    setError(null)
    if (ae) return
    setPinError('')
    setPinOpen(true)
  }
  const withdraw = async (pin) => {
    setBusy(true)
    setPinError('')
    try {
      const t = await api.withdraw(parseAmount(amount), pin)
      setPinOpen(false)
      onDone(t)
    } catch (err) {
      if (err.code === 'INVALID_PIN') setPinError(friendlyError(err))
      else { setPinOpen(false); setError(err); onRefresh() }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card form" onSubmit={review} noValidate>
      <div className="sim-note"><Info size={16} aria-hidden="true" /> Simulated, no real money moves. The amount leaves your PayLite wallet only.</div>
      <Banner>{error && friendlyError(error)}</Banner>
      <AmountInput value={amount} onChange={setAmount} error={fieldError} chips={[1000, 2000, 5000]} hint={`Available ${formatINR(wallet.balance)}`} />
      <div className="bank-line">
        <span className="qa-icon"><Building2 size={22} aria-hidden="true" /></span>
        <span><span className="strong block">Linked bank account</span><span className="muted small">Savings ••••4821 (simulated)</span></span>
      </div>
      <Button type="submit" className="btn-primary btn-block" disabled={wallet.status === 'FROZEN'}>Withdraw</Button>
      <PinDialog open={pinOpen} subtitle={`Withdraw ${formatINR(parseAmount(amount) || 0)} to your bank`} error={pinError} busy={busy} onCancel={() => setPinOpen(false)} onSubmit={withdraw} />
    </form>
  )
}

export default function AddMoneyPage({ mode }) {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [done, setDone] = useState(null)
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { setDone(null) }, [mode])

  const finish = (t) => { setDone(t); refresh() }
  const frozen = user.wallet.status === 'FROZEN'

  return (
    <div className="page narrow">
      <PageHeader title={mode === 'add' ? 'Add money' : 'Withdraw to bank'} subtitle={`Wallet balance ${formatINR(user.wallet.balance)}`} />
      <Tabs label="Add or withdraw" value={mode} onChange={(v) => navigate(v === 'add' ? '/add-money' : '/withdraw')} tabs={[{ value: 'add', label: 'Add money' }, { value: 'withdraw', label: 'Withdraw' }]} />
      {frozen && <Banner><Snowflake size={16} aria-hidden="true" /> Your wallet is frozen. Adding and withdrawing money is paused.</Banner>}
      {done ? (
        <Success title={mode === 'add' ? 'Money added' : 'Withdrawal done'} t={done} onAgain={() => setDone(null)} againLabel={mode === 'add' ? 'Add more' : 'Withdraw more'} />
      ) : mode === 'add' ? <AddForm wallet={user.wallet} onDone={finish} /> : <WithdrawForm wallet={user.wallet} onDone={finish} onRefresh={refresh} />}
    </div>
  )
}
