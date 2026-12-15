import { useState } from 'react'
import { Activity, IndianRupee, Search, Snowflake, Users, Wallet } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApi, useDebounced } from '../lib/hooks.js'
import { useToast } from '../lib/toast.jsx'
import { friendlyError } from '../lib/errors.js'
import { TYPE_LABELS, formatDate, formatINR, formatNumber, formatWhen } from '../lib/format.js'
import { Banner, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, PageHeader, Pagination, Skeleton, SkeletonRows, StatusPill, Tabs } from '../components/ui.jsx'
import { VolumeChart } from '../components/Charts.jsx'

function Stats({ data, loading }) {
  const tiles = data ? [
    ['Users', formatNumber(data.users), Users],
    ['Active wallets', formatNumber(data.activeWallets), Wallet],
    ['Frozen wallets', formatNumber(data.frozenWallets), Snowflake],
    ['Total balance', formatINR(data.totalBalance, { whole: true }), IndianRupee],
    ["Today's volume", formatINR(data.todayVolume, { whole: true }), Activity],
    ["Today's transactions", formatNumber(data.todayCount), Activity],
  ] : []
  return (
    <div className="stat-tiles six">
      {loading && !data ? [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="stat-tile"><Skeleton width="60%" /><Skeleton width="70%" height={24} /></div>)
        : tiles.map(([label, value, Icon]) => (
          <div key={label} className="stat-tile">
            <span className="muted small stat-label"><Icon size={15} aria-hidden="true" /> {label}</span>
            <span className="stat-value money" data-testid={`admin-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{value}</span>
          </div>
        ))}
    </div>
  )
}

function UsersTab({ onChanged }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const dq = useDebounced(q.trim(), 300)
  const [pageState, setPageState] = useState({ dq, page: 0 })
  const page = pageState.dq === dq ? pageState.page : 0
  const { data, error, loading, reload } = useApi(() => api.adminUsers({ q: dq, page, size: 10 }), [dq, page])
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)

  const act = async () => {
    setBusy(true)
    const freezing = target.walletStatus === 'ACTIVE'
    try {
      await (freezing ? api.freezeUser(target.id) : api.unfreezeUser(target.id))
      toast.success(`${target.fullName}'s wallet ${freezing ? 'frozen' : 'unfrozen'}`)
      reload()
      onChanged()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
      setTarget(null)
    }
  }

  return (
    <section className="card" aria-label="Users">
      <div className="input-icon search-row">
        <Search size={18} aria-hidden="true" />
        <input type="search" className="input" placeholder="Search name, email, phone or handle" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
      </div>
      {loading && !data ? <SkeletonRows rows={5} />
        : error && !data ? <ErrorState error={error} onRetry={reload} />
          : data.content.length === 0 ? <EmptyState icon={Users} title="No users match" />
            : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>User</th><th className="hide-sm">Phone</th><th className="num">Balance</th><th>Wallet</th><th className="hide-sm">Joined</th><th><span className="sr-only">Action</span></th></tr></thead>
                    <tbody>
                      {data.content.map((u) => (
                        <tr key={u.id}>
                          <td><span className="strong block">{u.fullName}{u.role === 'ADMIN' && <span className="pill pill-neutral ml">Admin</span>}</span><span className="muted small">{u.email} · {u.handle}</span></td>
                          <td className="hide-sm nowrap">{u.phone}</td>
                          <td className="num money">{formatINR(u.balance)}</td>
                          <td><StatusPill status={u.walletStatus} /></td>
                          <td className="hide-sm nowrap">{formatDate(u.createdAt)}</td>
                          <td className="num">
                            {u.role !== 'ADMIN' && (
                              <button type="button" className={`btn btn-sm ${u.walletStatus === 'ACTIVE' ? 'btn-danger-ghost' : 'btn-ghost'}`} onClick={() => setTarget(u)} aria-label={`${u.walletStatus === 'ACTIVE' ? 'Freeze' : 'Unfreeze'} ${u.fullName}`}>
                                {u.walletStatus === 'ACTIVE' ? 'Freeze' : 'Unfreeze'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPage={(p) => setPageState({ dq, page: p })} />
              </>
            )}
      <ConfirmDialog
        open={!!target}
        title={target?.walletStatus === 'ACTIVE' ? `Freeze ${target?.fullName}'s wallet?` : `Unfreeze ${target?.fullName}'s wallet?`}
        message={target?.walletStatus === 'ACTIVE'
          ? 'They will not be able to send, receive, add or withdraw money until the wallet is unfrozen.'
          : 'They will be able to use their wallet normally again.'}
        confirmLabel={target?.walletStatus === 'ACTIVE' ? 'Freeze wallet' : 'Unfreeze wallet'}
        tone={target?.walletStatus === 'ACTIVE' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={act}
        onCancel={() => setTarget(null)}
      />
    </section>
  )
}

function ReverseDialog({ txn, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [fieldError, setFieldError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (reason.trim().length < 3) { setFieldError('Give a short reason (at least 3 characters)'); return }
    setFieldError(null)
    setBusy(true)
    try {
      const row = await api.reverse(txn.reference, reason.trim())
      onDone(row)
    } catch (err) {
      setError(err)
      setFieldError(err.fieldErrors?.reason || null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={!!txn} onClose={busy ? undefined : onClose} title="Reverse this transfer?" size="sm"
      description={txn && `${formatINR(txn.amount)} goes back from ${txn.to?.fullName} to ${txn.from?.fullName}. The original is marked Reversed and a Reversal entry is added.`}>
      <form className="form" onSubmit={submit} noValidate>
        <Banner>{error && friendlyError(error)}</Banner>
        <Field label="Reason" error={fieldError}>
          {(p) => <textarea {...p} className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Duplicate payment, fraud report…" data-autofocus />}
        </Field>
        <div className="btn-row end">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <Button type="submit" className="btn-danger" busy={busy}>Reverse transfer</Button>
        </div>
      </form>
    </Dialog>
  )
}

function TxnsTab({ onChanged }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const dq = useDebounced(q.trim(), 300)
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const key = `${dq}|${type}|${status}`
  const [pageState, setPageState] = useState({ key, page: 0 })
  const page = pageState.key === key ? pageState.page : 0
  const { data, error, loading, reload } = useApi(() => api.adminTransactions({ q: dq, type, status, page, size: 10 }), [key, page])
  const [reversing, setReversing] = useState(null)

  return (
    <section className="card" aria-label="All transactions">
      <div className="filters open admin-filters">
        <div className="input-icon grow">
          <Search size={18} aria-hidden="true" />
          <input type="search" className="input" placeholder="Search reference, note or person" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search transactions" />
        </div>
        <label className="mini-field">Type
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="mini-field">Status
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            <option value="SUCCESS">Success</option>
            <option value="REVERSED">Reversed</option>
          </select>
        </label>
      </div>
      {loading && !data ? <SkeletonRows rows={6} />
        : error && !data ? <ErrorState error={error} onRetry={reload} />
          : data.content.length === 0 ? <EmptyState title="No transactions match" />
            : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Reference</th><th>Parties</th><th className="num">Amount</th><th>Status</th><th className="hide-sm">When</th><th><span className="sr-only">Action</span></th></tr></thead>
                    <tbody>
                      {data.content.map((t) => (
                        <tr key={t.id}>
                          <td><code className="ref small">{t.reference}</code><span className="muted small block">{TYPE_LABELS[t.type]}{t.method ? ` · ${t.method}` : ''}</span></td>
                          <td><span className="block">{t.from ? t.from.fullName : (t.type === 'TOPUP' ? 'Bank / UPI' : '—')} → {t.to ? t.to.fullName : (t.type === 'WITHDRAWAL' ? 'Bank' : '—')}</span>{t.note && <span className="muted small">{t.note}</span>}</td>
                          <td className="num money">{formatINR(t.amount)}</td>
                          <td><StatusPill status={t.status} /></td>
                          <td className="hide-sm nowrap small">{formatWhen(t.createdAt)}</td>
                          <td className="num">
                            {t.type === 'TRANSFER' && t.status === 'SUCCESS' && (
                              <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => setReversing(t)} aria-label={`Reverse ${t.reference}`}>Reverse</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPage={(p) => setPageState({ key, page: p })} />
              </>
            )}
      {reversing && (
        <ReverseDialog
          txn={reversing}
          onClose={() => setReversing(null)}
          onDone={(row) => {
            setReversing(null)
            toast.success(`${row.reference} reversed`)
            reload()
            onChanged()
          }}
        />
      )}
    </section>
  )
}

export default function AdminPage() {
  const [tab, setTab] = useState('users')
  const stats = useApi(() => api.adminStats(), [])
  return (
    <div className="page">
      <PageHeader title="Admin" subtitle="Wallets, users and every transaction on PayLite." />
      {stats.error && !stats.data ? <ErrorState error={stats.error} onRetry={stats.reload} /> : (
        <>
          <Stats data={stats.data} loading={stats.loading} />
          <section className="card" aria-labelledby="vol-h">
            <div className="card-head"><h2 id="vol-h">Volume, last 7 days</h2>{stats.data && <span className="muted small">{formatNumber(stats.data.days.reduce((s, d) => s + d.count, 0))} transactions</span>}</div>
            {stats.loading && !stats.data ? <Skeleton height={200} radius={14} /> : <VolumeChart days={stats.data.days} />}
          </section>
        </>
      )}
      <Tabs label="Admin sections" value={tab} onChange={setTab} tabs={[{ value: 'users', label: 'Users' }, { value: 'txns', label: 'Transactions' }]} />
      {tab === 'users' ? <UsersTab onChanged={stats.reload} /> : <TxnsTab onChanged={stats.reload} />}
    </div>
  )
}
