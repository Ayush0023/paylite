import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, X } from 'lucide-react'
import { formatINR, initials, signedINR } from '../lib/format.js'
import { friendlyError, fieldMessage } from '../lib/errors.js'

export function Avatar({ name, size = 40, tone }) {
  // Same name, same colour: a tiny hash picks one of a few soft tints.
  const tints = ['mint', 'sky', 'sand', 'rose', 'lilac']
  let h = 0
  for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const t = tone || tints[h % tints.length]
  return (
    <span className={`avatar tint-${t}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function Money({ value, className = '' }) {
  return <span className={`money ${className}`}>{formatINR(value)}</span>
}

export function SignedAmount({ amount, direction, status }) {
  const cls = status === 'REVERSED' ? 'amt-reversed' : direction === 'IN' ? 'amt-in' : 'amt-out'
  return <span className={`money amt ${cls}`}>{signedINR(amount, direction)}</span>
}

const PILL_TONE = {
  SUCCESS: 'positive', PAID: 'positive', ACTIVE: 'positive',
  REVERSED: 'warning', PENDING: 'attention', FROZEN: 'negative', DECLINED: 'negative', CANCELLED: 'neutral',
}
const PILL_LABEL = { SUCCESS: 'Success', PAID: 'Paid', ACTIVE: 'Active', REVERSED: 'Reversed', PENDING: 'Pending', FROZEN: 'Frozen', DECLINED: 'Declined', CANCELLED: 'Cancelled' }
export function StatusPill({ status }) {
  return <span className={`pill pill-${PILL_TONE[status] || 'neutral'}`}>{PILL_LABEL[status] || status}</span>
}

export function Skeleton({ width = '100%', height = 14, radius = 8, style }) {
  return <span className="skeleton" style={{ width, height, borderRadius: radius, ...style }} aria-hidden="true" />
}
export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="skeleton-rows" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton-row" key={i}>
          <Skeleton width={40} height={40} radius={14} />
          <div style={{ flex: 1, display: 'grid', gap: 8 }}>
            <Skeleton width="45%" />
            <Skeleton width="30%" height={11} />
          </div>
          <Skeleton width={80} />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon size={26} aria-hidden="true" /></span>
      <p className="empty-title">{title}</p>
      {text && <p className="muted">{text}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="empty error-state" role="alert">
      <span className="empty-icon danger"><AlertTriangle size={26} aria-hidden="true" /></span>
      <p className="empty-title">Couldn't load this</p>
      <p className="muted">{friendlyError(error)}</p>
      {onRetry && <button type="button" className="btn btn-ghost" onClick={onRetry}><RefreshCw size={16} aria-hidden="true" /> Try again</button>}
    </div>
  )
}

export function Banner({ tone = 'danger', children }) {
  if (!children) return null
  return <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>{children}</div>
}

export function Spinner({ size = 18 }) {
  return <Loader2 size={size} className="spin" aria-hidden="true" />
}

export function Button({ busy, children, className = 'btn-primary', type = 'button', disabled, ...rest }) {
  return (
    <button type={type} className={`btn ${className}`} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy && <Spinner />}
      {children}
    </button>
  )
}

/** A labelled input. Pass `error` (string) to show it under the field. */
export function Field({ label, error, hint, children, id: givenId, optional }) {
  const auto = useId()
  const id = givenId || auto
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined
  const child = typeof children === 'function' ? children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy }) : children
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}{optional && <span className="optional"> (optional)</span>}</label>
      {child}
      {hint && !error && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-err`}>{fieldMessage(error)}</p>}
    </div>
  )
}

/** Modal dialog drawn in the page (never window.alert/confirm/prompt). */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', variant = 'modal', labelledBy }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return undefined
    const prev = document.activeElement
    const el = ref.current
    const focusables = () => el ? [...el.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')] : []
    const first = el?.querySelector('[data-autofocus]') || focusables()[0] || el
    first?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose?.() }
      if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const i = f.indexOf(document.activeElement)
        if (e.shiftKey && (i === 0 || i === -1)) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() }
      }
    }
    el?.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    return () => {
      el?.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
      if (prev && prev.focus) prev.focus()
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null
  return createPortal(
    <div className={`overlay overlay-${variant}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div ref={ref} className={`dialog dialog-${size} dialog-${variant}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy || titleId} tabIndex={-1}>
        <div className="dialog-head">
          <h2 id={titleId} className="dialog-title">{title}</h2>
          {onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>}
        </div>
        {description && <p className="muted dialog-desc">{description}</p>}
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', tone = 'primary', busy, onConfirm, onCancel, children }) {
  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onCancel}
      title={title}
      size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <Button className={tone === 'danger' ? 'btn-danger' : 'btn-primary'} busy={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      )}
    >
      {message && <p className="confirm-msg">{message}</p>}
      {children}
    </Dialog>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="muted page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          className={`tab ${value === t.value ? 'active' : ''}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function Pagination({ page, totalPages, onPage, totalElements }) {
  if (!totalPages || totalPages <= 1) return totalElements ? <p className="muted small pager-note">{totalElements} {totalElements === 1 ? 'result' : 'results'}</p> : null
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPage(page - 1)} disabled={page <= 0} aria-label="Previous page">
        <ChevronLeft size={18} aria-hidden="true" /> Prev
      </button>
      <span className="muted small">Page {page + 1} of {totalPages} · {totalElements} results</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPage(page + 1)} disabled={page >= totalPages - 1} aria-label="Next page">
        Next <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  )
}

/** Shows a friendly error for a failed action. */
export function ErrorText({ error }) {
  if (!error) return null
  return <Banner tone="danger">{friendlyError(error)}</Banner>
}
