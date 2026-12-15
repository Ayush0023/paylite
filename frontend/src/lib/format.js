// Formatting helpers: rupees with Indian digit grouping, dates, initials and labels.

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const plain = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

/** 124860.5 -> "₹1,24,860.50" */
export function formatINR(value, { whole = false } = {}) {
  const n = Number(value) || 0
  return (whole ? inrWhole : inr).format(n)
}

/** Signed amount for a transaction row: "+ ₹450.00" or "− ₹1,240.00". */
export function signedINR(amount, direction) {
  return `${direction === 'OUT' ? '−' : '+'} ${formatINR(amount)}`
}

/** Short rupees for chart axes: ₹1.2L, ₹45k, ₹900. */
export function compactINR(value) {
  const n = Math.abs(Number(value) || 0)
  if (n >= 10000000) return `₹${trim(n / 10000000)}Cr`
  if (n >= 100000) return `₹${trim(n / 100000)}L`
  if (n >= 1000) return `₹${trim(n / 1000)}k`
  return `₹${Math.round(n)}`
}
const trim = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toString()

export const formatNumber = (n) => plain.format(Number(n) || 0)

export function formatDateTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}
export function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
/** "Today, 2:40 pm", "Yesterday, 9:10 am" or "12 Dec, 7:05 pm". */
export function formatWhen(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  const sameDay = (a, b) => a.toDateString() === b.toDateString()
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (sameDay(d, now)) return `Today, ${time}`
  if (sameDay(d, y)) return `Yesterday, ${time}`
  const opts = { day: 'numeric', month: 'short' }
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric'
  return `${d.toLocaleDateString('en-IN', opts)}, ${time}`
}

/** "2026-07" -> "Jul" (short) or "July 2026" (long). */
export function monthLabel(ym, long = false) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  return long ? d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : d.toLocaleDateString('en-IN', { month: 'short' })
}

/** Current month and the 11 before it, newest first, as "YYYY-MM". */
export function lastMonths(n = 12, from = new Date()) {
  const out = []
  for (let i = 0; i < n; i++) {
    const d = new Date(from.getFullYear(), from.getMonth() - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  const first = parts[0][0] || ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] || ''
  return (first + last).toUpperCase()
}

export const CATEGORY_LABELS = {
  FOOD: 'Food & dining', SHOPPING: 'Shopping', BILLS: 'Bills & utilities', RENT: 'Rent', TRAVEL: 'Travel', ENTERTAINMENT: 'Entertainment', OTHER: 'Other',
}
export const CATEGORIES = Object.keys(CATEGORY_LABELS)
export const TYPE_LABELS = { TOPUP: 'Added money', TRANSFER: 'Transfer', WITHDRAWAL: 'Withdrawal', REVERSAL: 'Reversal' }
export const METHOD_LABELS = { UPI: 'UPI', CARD: 'Debit / credit card', NETBANKING: 'Net banking', BANK: 'Bank account', WALLET: 'PayLite wallet' }

/** Main line for a transaction row: the other person, or what happened. */
export function txnTitle(t) {
  if (t.counterparty) return t.counterparty.fullName
  if (t.type === 'TOPUP') return 'Added money'
  if (t.type === 'WITHDRAWAL') return 'Withdrawn to bank'
  return TYPE_LABELS[t.type] || t.type
}
/** Second line: kind of transaction and note. */
export function txnKind(t) {
  if (t.type === 'TRANSFER') return t.direction === 'OUT' ? 'Sent' : 'Received'
  if (t.type === 'TOPUP') return `Top-up · ${METHOD_LABELS[t.method] || t.method || ''}`.trim()
  if (t.type === 'WITHDRAWAL') return 'To bank'
  if (t.type === 'REVERSAL') return t.direction === 'IN' ? 'Refund (reversal)' : 'Reversed'
  return t.type
}

/** Parse what the user typed in an amount box: "1,250.5" -> 1250.5, or NaN. */
export function parseAmount(text) {
  const s = String(text ?? '').replace(/[,\s₹]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN
  return Number(s)
}
