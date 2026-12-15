import { useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApi, useDebounced } from '../lib/hooks.js'
import { TYPE_LABELS } from '../lib/format.js'
import { EmptyState, ErrorState, PageHeader, Pagination, SkeletonRows } from '../components/ui.jsx'
import { TxnDrawer, TxnRow } from '../components/Transactions.jsx'

const EMPTY = { type: '', direction: '', from: '', to: '', minAmount: '', maxAmount: '' }
const PAGE_SIZE = 15

export default function TransactionsPage() {
  const [q, setQ] = useState('')
  const debouncedQ = useDebounced(q.trim(), 300)
  const [filters, setFilters] = useState(EMPTY)
  const [showFilters, setShowFilters] = useState(false)
  const [open, setOpen] = useState(null)
  const key = JSON.stringify({ debouncedQ, filters })

  // Page number belongs to one search: a new search or filter starts again at page 0.
  const [pageState, setPageState] = useState({ key, page: 0 })
  const page = pageState.key === key ? pageState.page : 0
  const setPage = (p) => setPageState({ key, page: p })
  const { data, error, loading, reload } = useApi(
    () => api.transactions({ q: debouncedQ, ...filters, page, size: PAGE_SIZE }),
    [key, page],
  )
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }))
  const active = Object.values(filters).filter(Boolean).length + (debouncedQ ? 1 : 0)

  return (
    <div className="page">
      <PageHeader title="Transactions" subtitle="Everything that moved in or out of your wallet." />
      <div className="card filters-card">
        <div className="search-row">
          <div className="input-icon grow">
            <Search size={18} aria-hidden="true" />
            <input type="search" className="input" placeholder="Search name, note or reference" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search transactions" />
          </div>
          <button type="button" className={`btn btn-ghost ${showFilters ? 'on' : ''}`} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-controls="txn-filters">
            <SlidersHorizontal size={18} aria-hidden="true" /> Filters{Object.values(filters).filter(Boolean).length ? ` (${Object.values(filters).filter(Boolean).length})` : ''}
          </button>
        </div>
        <div id="txn-filters" className={`filters ${showFilters ? 'open' : ''}`}>
          <label className="mini-field">Type
            <select className="input" value={filters.type} onChange={set('type')}>
              <option value="">All types</option>
              {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <div className="mini-field" role="group" aria-label="Direction">
            <span>Direction</span>
            <div className="seg">
              {[['', 'All'], ['IN', 'In'], ['OUT', 'Out']].map(([v, l]) => (
                <button key={l} type="button" className={`seg-btn ${filters.direction === v ? 'on' : ''}`} aria-pressed={filters.direction === v} onClick={() => setFilters((f) => ({ ...f, direction: v }))}>{l}</button>
              ))}
            </div>
          </div>
          <label className="mini-field">From<input type="date" className="input" value={filters.from} onChange={set('from')} max={filters.to || undefined} /></label>
          <label className="mini-field">To<input type="date" className="input" value={filters.to} onChange={set('to')} min={filters.from || undefined} /></label>
          <label className="mini-field">Min ₹<input type="number" min="0" inputMode="decimal" className="input" value={filters.minAmount} onChange={set('minAmount')} /></label>
          <label className="mini-field">Max ₹<input type="number" min="0" inputMode="decimal" className="input" value={filters.maxAmount} onChange={set('maxAmount')} /></label>
          {active > 0 && (
            <button type="button" className="btn btn-ghost btn-sm clear-btn" onClick={() => { setFilters(EMPTY); setQ('') }}>
              <X size={16} aria-hidden="true" /> Clear all
            </button>
          )}
        </div>
      </div>

      <section className="card" aria-label="Transaction list" aria-busy={loading}>
        {loading && !data ? <SkeletonRows rows={8} />
          : error && !data ? <ErrorState error={error} onRetry={reload} />
            : data.content.length === 0 ? (
              <EmptyState title={active ? 'No transactions match' : 'No transactions yet'} text={active ? 'Try a different search or clear the filters.' : 'Add money or send to a friend to see activity here.'} />
            ) : (
              <>
                <ul className={`txn-list ${loading ? 'dim' : ''}`}>{data.content.map((t) => <TxnRow key={t.id} t={t} onOpen={setOpen} />)}</ul>
                <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPage={setPage} />
              </>
            )}
      </section>
      <TxnDrawer t={open} onClose={() => setOpen(null)} />
    </div>
  )
}
