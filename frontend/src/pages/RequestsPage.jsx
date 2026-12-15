import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { HandCoins, Plus } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApi } from '../lib/hooks.js'
import { useAuth } from '../lib/auth.jsx'
import { useToast } from '../lib/toast.jsx'
import { friendlyError } from '../lib/errors.js'
import { formatINR, formatWhen, parseAmount } from '../lib/format.js'
import { Avatar, Banner, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, PageHeader, SkeletonRows, StatusPill, Tabs } from '../components/ui.jsx'
import RecipientPicker from '../components/RecipientPicker.jsx'
import PinDialog from '../components/PinDialog.jsx'
import { AmountInput, amountError } from './SendPage.jsx'

function NewRequestDialog({ open, onClose, onCreated }) {
  const [payer, setPayer] = useState(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [contacts, setContacts] = useState([])

  useEffect(() => {
    if (!open) return
    setPayer(null); setAmount(''); setNote(''); setErrors({}); setError(null)
    api.contacts().then(setContacts, () => setContacts([]))
  }, [open])

  const submit = async (e) => {
    e.preventDefault()
    const fe = {}
    if (!payer) fe.payer = 'Choose who should pay you'
    const ae = amountError(amount)
    if (ae) fe.amount = ae
    setErrors(fe)
    setError(null)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      const r = await api.createRequest({ payer: payer.handle, amount: parseAmount(amount), note: note.trim() || undefined })
      onCreated(r)
    } catch (err) {
      setError(err)
      setErrors(err.fieldErrors || {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Request money" description="They'll see it in their Requests and can pay with one tap.">
      <form className="form" onSubmit={submit} noValidate>
        <Banner>{error && friendlyError(error)}</Banner>
        <RecipientPicker label="Ask from" value={payer} onChange={setPayer} contacts={contacts} error={errors.payer} />
        <AmountInput value={amount} onChange={setAmount} error={errors.amount} />
        <Field label="Note" optional error={errors.note}>
          {(p) => <input {...p} className="input" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="What's it for?" />}
        </Field>
        <div className="btn-row end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button type="submit" busy={busy}>Send request</Button>
        </div>
      </form>
    </Dialog>
  )
}

export default function RequestsPage() {
  const { refresh } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [box, setBox] = useState('incoming')
  const { data, error, loading, reload } = useApi(() => api.requests(box), [box])
  const [creating, setCreating] = useState(params.get('new') === '1')
  const [paying, setPaying] = useState(null)
  const [pinError, setPinError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // { kind: 'decline'|'cancel', r }
  const [actionError, setActionError] = useState(null)

  const closeCreate = () => {
    setCreating(false)
    if (params.get('new')) setParams({}, { replace: true })
  }

  const pay = async (pin) => {
    setBusy(true)
    setPinError('')
    try {
      await api.payRequest(paying.id, pin)
      toast.success(`Paid ${formatINR(paying.amount)} to ${paying.requester.fullName}`)
      setPaying(null)
      refresh()
      reload()
    } catch (err) {
      if (err.code === 'INVALID_PIN') setPinError(friendlyError(err))
      else { setPaying(null); setActionError(err); reload() }
    } finally {
      setBusy(false)
    }
  }

  const doConfirm = async () => {
    setBusy(true)
    try {
      if (confirm.kind === 'decline') {
        await api.declineRequest(confirm.r.id)
        toast.info('Request declined')
      } else {
        await api.cancelRequest(confirm.r.id)
        toast.info('Request cancelled')
      }
      setConfirm(null)
      reload()
    } catch (err) {
      setConfirm(null)
      setActionError(err)
      reload()
    } finally {
      setBusy(false)
    }
  }

  const pendingCount = data ? data.filter((r) => r.status === 'PENDING').length : 0

  return (
    <div className="page">
      <PageHeader
        title="Requests"
        subtitle="Ask friends to pay you back, or pay what you owe."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={18} aria-hidden="true" /> New request</button>}
      />
      <Tabs label="Request boxes" value={box} onChange={(v) => { setBox(v); setActionError(null) }} tabs={[
        { value: 'incoming', label: 'Incoming', count: box === 'incoming' ? pendingCount : 0 },
        { value: 'outgoing', label: 'Outgoing', count: box === 'outgoing' ? pendingCount : 0 },
      ]} />
      <Banner>{actionError && friendlyError(actionError)}</Banner>
      <section className="card">
        {loading && !data ? <SkeletonRows rows={4} />
          : error ? <ErrorState error={error} onRetry={reload} />
            : data.length === 0 ? (
              <EmptyState icon={HandCoins} title={box === 'incoming' ? 'No requests for you' : "You haven't asked anyone yet"} text={box === 'incoming' ? 'When someone asks you for money it shows up here.' : 'Split a bill? Send a request and get paid back.'} />
            ) : (
              <ul className="req-list">
                {data.map((r) => {
                  const other = box === 'incoming' ? r.requester : r.payer
                  return (
                    <li key={r.id} className="req-row">
                      <Avatar name={other.fullName} size={42} />
                      <div className="grow">
                        <p className="strong">{box === 'incoming' ? `${other.fullName} requested` : `You asked ${other.fullName}`}</p>
                        <p className="muted small">{r.note || 'No note'} · {formatWhen(r.createdAt)}</p>
                      </div>
                      <div className="req-side">
                        <span className="money strong">{formatINR(r.amount)}</span>
                        <StatusPill status={r.status} />
                      </div>
                      {r.status === 'PENDING' && (
                        <div className="req-actions">
                          {box === 'incoming' ? (
                            <>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'decline', r })}>Decline</button>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setPinError(''); setActionError(null); setPaying(r) }}>Pay</button>
                            </>
                          ) : (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'cancel', r })}>Cancel request</button>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
      </section>

      <NewRequestDialog
        open={creating}
        onClose={closeCreate}
        onCreated={(r) => {
          closeCreate()
          toast.success(`Requested ${formatINR(r.amount)} from ${r.payer.fullName}`)
          if (box === 'outgoing') reload(); else setBox('outgoing')
        }}
      />
      <PinDialog
        open={!!paying}
        subtitle={paying && `Pay ${formatINR(paying.amount)} to ${paying.requester.fullName}`}
        error={pinError}
        busy={busy}
        onCancel={() => setPaying(null)}
        onSubmit={pay}
      />
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'decline' ? 'Decline this request?' : 'Cancel this request?'}
        message={confirm && (confirm.kind === 'decline'
          ? `${confirm.r.requester.fullName} asked for ${formatINR(confirm.r.amount)}. They'll see that you declined.`
          : `Your request to ${confirm.r.payer.fullName} for ${formatINR(confirm.r.amount)} will be withdrawn.`)}
        confirmLabel={confirm?.kind === 'decline' ? 'Decline' : 'Cancel request'}
        tone="danger"
        busy={busy}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
