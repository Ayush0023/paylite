import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Snowflake } from 'lucide-react'
import { api, newIdempotencyKey } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { friendlyError } from '../lib/errors.js'
import { CATEGORIES, CATEGORY_LABELS, formatDateTime, formatINR, parseAmount } from '../lib/format.js'
import { Avatar, Banner, Button, Field, PageHeader } from '../components/ui.jsx'
import RecipientPicker from '../components/RecipientPicker.jsx'
import PinDialog from '../components/PinDialog.jsx'
import { CopyButton } from '../components/Transactions.jsx'

export const QUICK_AMOUNTS = [100, 500, 1000]
export const MIN_AMOUNT = 1
export const MAX_AMOUNT = 50000

/** Checks an amount the user typed. Returns an error message or null. */
export function amountError(text, { balance } = {}) {
  const n = parseAmount(text)
  if (text === '' || text === null || text === undefined) return 'Enter an amount'
  if (Number.isNaN(n)) return 'Enter a valid amount (up to 2 decimals)'
  if (n < MIN_AMOUNT) return 'Minimum is ₹1'
  if (n > MAX_AMOUNT) return 'Maximum is ₹50,000 per transaction'
  if (balance !== undefined && n > balance) return 'Not enough balance'
  return null
}

export function AmountInput({ value, onChange, error, label = 'Amount', chips = QUICK_AMOUNTS, hint }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => (
        <div>
          <div className="amount-input">
            <span className="rupee" aria-hidden="true">₹</span>
            <input {...p} className="input input-amount" inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))} autoComplete="off" />
          </div>
          {chips && (
            <div className="chips-row amount-chips">
              {chips.map((c) => (
                <button key={c} type="button" className={`chip ${parseAmount(value) === c ? 'on' : ''}`} onClick={() => onChange(String(c))}>
                  {formatINR(c, { whole: true })}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Field>
  )
}

export default function SendPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState('form') // form | review | done
  const [contacts, setContacts] = useState([])
  const [recipient, setRecipient] = useState(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [category, setCategory] = useState('OTHER')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const keyRef = useRef(null)
  const wallet = user.wallet

  useEffect(() => {
    api.contacts().then(setContacts, () => setContacts([]))
    refresh()
  }, [refresh])

  // /send?to=neha@paylite preselects the person (from "Pay again" and Contacts).
  useEffect(() => {
    const to = params.get('to')
    if (!to) return
    api.lookup(to).then((list) => {
      const exact = list.find((u) => u.handle.toLowerCase() === to.toLowerCase()) || (list.length === 1 ? list[0] : null)
      if (exact) setRecipient(exact)
    }, () => {})
  }, [params])

  const limitLeft = Math.max(0, wallet.dailyLimit - wallet.spentToday)
  const frozen = wallet.status === 'FROZEN'

  const toReview = (e) => {
    e.preventDefault()
    const fe = {}
    if (!recipient) fe.recipient = 'Choose who to pay'
    const ae = amountError(amount, { balance: wallet.balance })
    if (ae) fe.amount = ae
    else if (parseAmount(amount) > limitLeft) fe.amount = `Over your daily limit. You can send ${formatINR(limitLeft)} more today`
    if (note.length > 140) fe.note = 'Keep the note under 140 characters'
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    keyRef.current = newIdempotencyKey() // one key per review, so a double tap can't pay twice
    setStep('review')
  }

  const pay = async (pin) => {
    setBusy(true)
    setPinError('')
    try {
      const t = await api.transfer({
        recipient: recipient.handle, amount: parseAmount(amount), note: note.trim() || undefined, category, pin,
      }, keyRef.current)
      setResult(t)
      setPinOpen(false)
      setStep('done')
      refresh()
    } catch (err) {
      if (err.code === 'INVALID_PIN') {
        setPinError(friendlyError(err))
      } else {
        setPinOpen(false)
        setError(err)
        if (err.fieldErrors && Object.keys(err.fieldErrors).length) {
          setErrors(err.fieldErrors) // e.g. the server's own amount check: show it under the field
          setStep('form')
        }
        if (err.code === 'PIN_LOCKED' || err.code === 'INSUFFICIENT_FUNDS' || err.code === 'WALLET_FROZEN') refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  const sendAgain = () => {
    setStep('form')
    setAmount('')
    setNote('')
    setResult(null)
    setError(null)
  }

  if (step === 'done' && result) {
    return (
      <div className="page narrow">
        <section className="card success-card" aria-live="polite">
          <span className="success-icon"><CheckCircle2 size={44} aria-hidden="true" /></span>
          <h1 className="page-title">Money sent</h1>
          <p className="success-amount money">{formatINR(result.amount)}</p>
          <p className="muted">to <strong>{result.counterparty?.fullName}</strong> ({result.counterparty?.handle})</p>
          <div className="ref-box">
            <div><span className="muted small block">Reference</span><code className="ref">{result.reference}</code></div>
            <CopyButton text={result.reference} />
          </div>
          <p className="muted small">{formatDateTime(result.createdAt)} · Balance now {formatINR(result.balanceAfter)}</p>
          <div className="btn-row">
            <button type="button" className="btn btn-ghost" onClick={sendAgain}>Send again</button>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Done</button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="page narrow">
      <PageHeader title="Send money" subtitle={`Balance ${formatINR(wallet.balance)} · ${formatINR(limitLeft, { whole: true })} of today's ${formatINR(wallet.dailyLimit, { whole: true })} limit left`} />
      {frozen && <Banner><Snowflake size={16} aria-hidden="true" /> Your wallet is frozen, so you can't send money right now. Please contact support.</Banner>}
      <Banner>{error && friendlyError(error)}</Banner>

      {step === 'form' && (
        <form className="card form" onSubmit={toReview} noValidate>
          <RecipientPicker value={recipient} onChange={(u) => { setRecipient(u); setErrors((x) => ({ ...x, recipient: undefined })) }} contacts={contacts} error={errors.recipient} />
          <AmountInput value={amount} onChange={setAmount} error={errors.amount} />
          <div className="grid-2">
            <Field label="Note" optional error={errors.note}>
              {(p) => <input {...p} className="input" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="Dinner split, rent…" />}
            </Field>
            <Field label="Category">
              {(p) => (
                <select {...p} className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                </select>
              )}
            </Field>
          </div>
          <div className="daily">
            <div className="bc-limit-row small"><span>Daily limit used</span><span>{formatINR(wallet.spentToday, { whole: true })} / {formatINR(wallet.dailyLimit, { whole: true })}</span></div>
            <div className="meter" aria-hidden="true"><span className="c2" style={{ width: `${Math.min(100, (wallet.spentToday / wallet.dailyLimit) * 100)}%` }} /></div>
          </div>
          <Button type="submit" className="btn-primary btn-block" disabled={frozen}>Review</Button>
        </form>
      )}

      {step === 'review' && (
        <section className="card review" aria-labelledby="review-h">
          <button type="button" className="btn btn-ghost btn-sm back" onClick={() => setStep('form')}><ArrowLeft size={16} aria-hidden="true" /> Edit</button>
          <h2 id="review-h" className="sr-only">Review payment</h2>
          <div className="review-head">
            <Avatar name={recipient.fullName} size={56} />
            <p className="muted">Paying</p>
            <p className="strong big">{recipient.fullName}</p>
            <p className="muted small">{recipient.handle} · {recipient.maskedPhone}</p>
          </div>
          <p className="review-amount money">{formatINR(parseAmount(amount))}</p>
          <dl className="detail-list">
            <div className="detail-row"><dt>Note</dt><dd>{note.trim() || '—'}</dd></div>
            <div className="detail-row"><dt>Category</dt><dd>{CATEGORY_LABELS[category]}</dd></div>
            <div className="detail-row"><dt>From</dt><dd>PayLite wallet ({formatINR(wallet.balance)})</dd></div>
            <div className="detail-row"><dt>Balance after</dt><dd className="money">{formatINR(wallet.balance - parseAmount(amount))}</dd></div>
          </dl>
          <Button className="btn-primary btn-block" onClick={() => { setPinError(''); setError(null); setPinOpen(true) }} disabled={frozen}>
            Pay {formatINR(parseAmount(amount))}
          </Button>
          <p className="muted small center">You'll confirm with your 4-digit PIN.</p>
        </section>
      )}

      <PinDialog
        open={pinOpen}
        subtitle={recipient && `Pay ${formatINR(parseAmount(amount))} to ${recipient.fullName}`}
        error={pinError}
        busy={busy}
        onCancel={() => setPinOpen(false)}
        onSubmit={pay}
      />
      {step === 'form' && <p className="muted small center">Need money instead? <Link to="/requests?new=1">Request it</Link></p>}
    </div>
  )
}
