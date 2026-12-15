import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, Copy, RotateCcw, Wallet } from 'lucide-react'
import { CATEGORY_LABELS, METHOD_LABELS, TYPE_LABELS, formatDateTime, formatINR, formatWhen, txnKind, txnTitle } from '../lib/format.js'
import { Avatar, Dialog, SignedAmount, StatusPill } from './ui.jsx'

function TxnIcon({ t }) {
  if (t.counterparty) return <Avatar name={t.counterparty.fullName} size={42} />
  const Icon = t.type === 'TOPUP' ? Wallet : t.type === 'WITHDRAWAL' ? Banknote : t.type === 'REVERSAL' ? RotateCcw : t.direction === 'IN' ? ArrowDownLeft : ArrowUpRight
  return <span className={`txn-icon ${t.direction === 'IN' ? 'in' : 'out'}`} aria-hidden="true"><Icon size={20} /></span>
}

/** One row in a transaction list. Clicking opens the detail drawer. */
export function TxnRow({ t, onOpen, compact }) {
  return (
    <li>
      <button type="button" className="txn-row" onClick={() => onOpen?.(t)} aria-label={`${txnTitle(t)}, ${t.direction === 'IN' ? 'received' : 'paid'} ${formatINR(t.amount)}, ${formatWhen(t.createdAt)}`}>
        <TxnIcon t={t} />
        <span className="txn-main">
          <span className="txn-title">{txnTitle(t)}</span>
          <span className="txn-sub">
            {txnKind(t)}{t.note ? ` · ${t.note}` : ''}
          </span>
        </span>
        <span className="txn-side">
          <SignedAmount amount={t.amount} direction={t.direction} status={t.status} />
          <span className="txn-meta">
            {!compact && t.status !== 'SUCCESS' && <StatusPill status={t.status} />}
            <span className="muted small">{formatWhen(t.createdAt)}</span>
          </span>
        </span>
      </button>
    </li>
  )
}

export function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Clipboard blocked (for example inside a sandboxed frame): fall back to a hidden textarea.
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try { document.execCommand('copy') } catch { /* nothing more to try */ }
      ta.remove()
    }
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={copy} aria-label={done ? 'Copied' : `${label} ${text}`}>
      {done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {done ? 'Copied' : label}
    </button>
  )
}

/** Side drawer with every field of one transaction. */
export function TxnDrawer({ t, onClose }) {
  if (!t) return null
  const rows = [
    ['Type', TYPE_LABELS[t.type] || t.type],
    ['Direction', t.direction === 'IN' ? 'Money in' : 'Money out'],
    ['Status', <StatusPill key="s" status={t.status} />],
    t.counterparty && [t.direction === 'IN' ? 'From' : 'To', `${t.counterparty.fullName} (${t.counterparty.handle})`],
    t.counterparty && ['Phone', t.counterparty.maskedPhone],
    ['Date & time', formatDateTime(t.createdAt)],
    t.note && ['Note', t.note],
    t.category && ['Category', CATEGORY_LABELS[t.category] || t.category],
    t.method && ['Method', METHOD_LABELS[t.method] || t.method],
    ['Balance after', formatINR(t.balanceAfter)],
  ].filter(Boolean)
  return (
    <Dialog open={!!t} onClose={onClose} title="Transaction details" variant="drawer">
      <div className="drawer-amount">
        <TxnIcon t={t} />
        <div>
          <p className="muted small">{txnTitle(t)}</p>
          <p className="big-amount"><SignedAmount amount={t.amount} direction={t.direction} status={t.status} /></p>
        </div>
      </div>
      <div className="ref-box">
        <div>
          <span className="muted small block">Reference</span>
          <code className="ref">{t.reference}</code>
        </div>
        <CopyButton text={t.reference} />
      </div>
      <dl className="detail-list">
        {rows.map(([k, v]) => (
          <div key={k} className="detail-row"><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {t.status === 'REVERSED' && <p className="banner banner-warning">This transfer was reversed and the money went back to the sender.</p>}
    </Dialog>
  )
}
