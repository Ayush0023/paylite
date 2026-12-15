import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { api, downloadStatementCsv } from '../lib/api.js'
import { useApi } from '../lib/hooks.js'
import { useToast } from '../lib/toast.jsx'
import { friendlyError } from '../lib/errors.js'
import { formatINR, lastMonths, monthLabel, txnKind, txnTitle } from '../lib/format.js'
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from '../components/ui.jsx'
import { TxnDrawer } from '../components/Transactions.jsx'

export default function StatementsPage() {
  const months = lastMonths(12)
  const [month, setMonth] = useState(months[0])
  const { data, error, loading, reload } = useApi(() => api.statement(month), [month])
  const [downloading, setDownloading] = useState(false)
  const [open, setOpen] = useState(null)
  const toast = useToast()

  const download = async () => {
    setDownloading(true)
    try {
      await downloadStatementCsv(month)
      toast.success(`Statement for ${monthLabel(month, true)} downloaded`)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setDownloading(false)
    }
  }

  const tiles = data ? [
    ['Opening balance', formatINR(data.openingBalance), ''],
    ['Money in', formatINR(data.totalIn), 'pos'],
    ['Money out', formatINR(data.totalOut), ''],
    ['Closing balance', formatINR(data.closingBalance), 'strong'],
  ] : []

  return (
    <div className="page">
      <PageHeader
        title="Statements"
        subtitle="Monthly summary of your wallet, ready to download."
        actions={(
          <div className="stmt-actions">
            <label className="sr-only" htmlFor="month">Month</label>
            <select id="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m, true)}</option>)}
            </select>
            <Button className="btn-primary" busy={downloading} onClick={download} disabled={!data}>
              <Download size={18} aria-hidden="true" /> Download CSV
            </Button>
          </div>
        )}
      />

      {error && !data ? <ErrorState error={error} onRetry={reload} /> : (
        <>
          <div className="stat-tiles" aria-live="polite">
            {loading && !data ? [0, 1, 2, 3].map((i) => <div key={i} className="stat-tile"><Skeleton width="60%" /><Skeleton width="80%" height={24} /></div>)
              : tiles.map(([label, value, tone]) => (
                <div key={label} className="stat-tile">
                  <span className="muted small">{label}</span>
                  <span className={`stat-value money ${tone}`} data-testid={`stmt-${label.toLowerCase().replace(/\s/g, '-')}`}>{value}</span>
                </div>
              ))}
          </div>

          <section className="card" aria-labelledby="stmt-h">
            <div className="card-head">
              <h2 id="stmt-h">{monthLabel(month, true)}</h2>
              {data && <span className="muted small">{data.count} {data.count === 1 ? 'transaction' : 'transactions'}</span>}
            </div>
            {loading && !data ? <Skeleton height={240} radius={14} />
              : data.transactions.length === 0 ? <EmptyState icon={FileText} title="Nothing this month" text="No money moved in or out during this month." />
                : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr><th>Date</th><th>Details</th><th className="hide-sm">Reference</th><th className="num">Amount</th><th className="num hide-sm">Balance</th></tr>
                      </thead>
                      <tbody>
                        {data.transactions.map((t) => (
                          <tr key={t.id} onClick={() => setOpen(t)} className="clickable">
                            <td className="nowrap">{new Date(t.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td>
                            <td>
                              <button type="button" className="link-btn strong" onClick={(e) => { e.stopPropagation(); setOpen(t) }}>{txnTitle(t)}</button>
                              <span className="muted small block">{txnKind(t)}{t.note ? ` · ${t.note}` : ''} {t.status !== 'SUCCESS' && <StatusPill status={t.status} />}</span>
                            </td>
                            <td className="hide-sm"><code className="ref small">{t.reference}</code></td>
                            <td className={`num money ${t.direction === 'IN' ? 'amt-in' : ''}`}>{t.direction === 'IN' ? '+' : '−'}{formatINR(t.amount)}</td>
                            <td className="num money hide-sm">{formatINR(t.balanceAfter)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr><td colSpan={3} className="hide-sm">Closing balance</td><td className="show-sm">Closing</td><td className="num money strong" colSpan={2}>{formatINR(data.closingBalance)}</td></tr>
                      </tfoot>
                    </table>
                  </div>
                )}
          </section>
        </>
      )}
      <TxnDrawer t={open} onClose={() => setOpen(null)} />
    </div>
  )
}
