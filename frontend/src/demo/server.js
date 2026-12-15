// In-browser copy of the PayLite REST API (see API.md), used by the demo build and by the tests.
// It follows the same rules as the Spring Boot backend: per-transaction and daily limits, balance cap,
// PIN check with a 15-minute lock after 3 wrong tries, idempotency keys, frozen wallets and reversals.
// State is kept in localStorage ("paylite.demo.v1"); if storage is blocked it lives in memory.
import { buildSeed, makeReference, round2 } from './seed.js'

export const STORE_KEY = 'paylite.demo.v1'
const MIN_AMOUNT = 1
const MAX_AMOUNT = 50000
const DAILY_LIMIT = 100000
const BALANCE_CAP = 200000
const PIN_TRIES = 3
const PIN_LOCK_MS = 15 * 60 * 1000
const TOKEN_TTL_MS = 24 * 3600 * 1000
const CATEGORIES = ['FOOD', 'SHOPPING', 'BILLS', 'RENT', 'TRAVEL', 'ENTERTAINMENT', 'OTHER']
const TOPUP_METHODS = ['UPI', 'CARD', 'NETBANKING']
const TYPES = ['TOPUP', 'TRANSFER', 'WITHDRAWAL', 'REVERSAL']
const REASONS = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict',
  423: 'Locked', 429: 'Too Many Requests', 422: 'Unprocessable Entity',
}

// ---------- errors ----------
class ApiFail extends Error {
  constructor(status, code, message, fieldErrors) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}
const fail = (status, code, message, fieldErrors) => { throw new ApiFail(status, code, message, fieldErrors) }
const invalid = (fieldErrors) => fail(400, 'VALIDATION_FAILED', 'Please fix the highlighted fields', fieldErrors)

// ---------- state ----------
let db = null
let memoryOnly = false

function load() {
  if (db) return db
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) db = JSON.parse(raw)
  } catch {
    memoryOnly = true
  }
  if (!db || db.version !== 1 || !Array.isArray(db.users)) {
    db = buildSeed(new Date())
    save()
  }
  return db
}
function save() {
  if (memoryOnly) return
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)) } catch { memoryOnly = true }
}
/** Throws away all demo changes and starts again from the seed data. */
export function resetDemo() {
  db = buildSeed(new Date())
  save()
}
/** For tests: forget the in-memory copy so the next call reloads from storage (or reseeds). */
export function _forgetDemoState() {
  db = null
}

// ---------- helpers ----------
const now = () => new Date()
const pad = (n) => String(n).padStart(2, '0')
const localDate = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const localMonth = (iso) => localDate(iso).slice(0, 7)
const todayStr = () => localDate(now().toISOString())
const digits = (s) => String(s || '').replace(/\D/g, '')
const findUser = (id) => db.users.find((u) => u.id === id)

function userByIdentifier(identifier) {
  const raw = String(identifier || '').trim().toLowerCase()
  if (!raw) return null
  const handle = raw.includes('@') ? raw : `${raw}@paylite`
  const phone = digits(raw).slice(-10)
  return db.users.find((u) => u.email.toLowerCase() === raw || u.handle.toLowerCase() === raw || u.handle.toLowerCase() === handle
    || (phone.length === 10 && /^[+\d\s-]+$/.test(raw) && u.phone === phone)) || null
}

const lite = (u) => (u ? { id: u.id, fullName: u.fullName, handle: u.handle, maskedPhone: `******${u.phone.slice(-4)}` } : null)

function spentToday(u) {
  const today = todayStr()
  return round2(db.transactions
    .filter((t) => t.fromUserId === u.id && (t.type === 'TRANSFER' || t.type === 'WITHDRAWAL') && localDate(t.createdAt) === today)
    .reduce((s, t) => s + t.amount, 0))
}
const walletOf = (u) => ({
  id: u.wallet.id, balance: round2(u.wallet.balance), currency: 'INR', status: u.wallet.status,
  dailyLimit: DAILY_LIMIT, spentToday: spentToday(u), balanceCap: BALANCE_CAP,
})
const userOf = (u) => ({
  id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, handle: u.handle, role: u.role, createdAt: u.createdAt, wallet: walletOf(u),
})

/** A transaction as seen by user `me`. */
function txnFor(t, me) {
  const out = t.fromUserId === me.id
  const otherId = out ? t.toUserId : t.fromUserId
  return {
    id: t.id,
    reference: t.reference,
    type: t.type,
    direction: out ? 'OUT' : 'IN',
    amount: t.amount,
    status: t.status,
    note: t.note,
    category: t.type === 'TRANSFER' ? t.category : null,
    method: t.method,
    counterparty: otherId ? lite(findUser(otherId)) : null,
    balanceAfter: out ? t.fromBalanceAfter : t.toBalanceAfter,
    createdAt: t.createdAt,
  }
}
const mine = (me) => db.transactions.filter((t) => t.fromUserId === me.id || t.toUserId === me.id)
const newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id
const oldestFirst = (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id

function page(items, query, defSize = 20) {
  const size = Math.min(100, Math.max(1, parseInt(query.size, 10) || defSize))
  const p = Math.max(0, parseInt(query.page, 10) || 0)
  return {
    content: items.slice(p * size, p * size + size),
    page: p,
    size,
    totalElements: items.length,
    totalPages: Math.ceil(items.length / size),
  }
}

function checkAmount(value, field = 'amount') {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (n === undefined || n === null || n === '') invalid({ [field]: 'must not be null' })
  if (typeof n !== 'number' || !Number.isFinite(n)) invalid({ [field]: 'must be a number' })
  if (Math.round(n * 100) !== Math.round(n * 1000) / 10) invalid({ [field]: 'can have at most 2 decimal places' })
  if (n < MIN_AMOUNT) invalid({ [field]: `must be at least ${MIN_AMOUNT}` })
  if (n > MAX_AMOUNT) invalid({ [field]: `must be at most ${MAX_AMOUNT}` })
  return round2(n)
}

function checkPin(u, pin) {
  const t = now().getTime()
  if (u.pinLockedUntil && u.pinLockedUntil > t) fail(423, 'PIN_LOCKED', 'Too many wrong PINs. Try again in 15 minutes')
  if (!/^\d{4}$/.test(String(pin ?? ''))) invalid({ pin: 'must be 4 digits' })
  if (String(pin) !== u.pin) {
    u.pinFails = (u.pinFails || 0) + 1
    if (u.pinFails >= PIN_TRIES) {
      u.pinFails = 0
      u.pinLockedUntil = t + PIN_LOCK_MS
      save()
      fail(423, 'PIN_LOCKED', 'Too many wrong PINs. Try again in 15 minutes')
    }
    save()
    const left = PIN_TRIES - u.pinFails
    fail(400, 'INVALID_PIN', `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left`)
  }
  u.pinFails = 0
  u.pinLockedUntil = null
}

function assertActive(u, who = 'self') {
  if (u.wallet.status === 'FROZEN') {
    fail(400, 'WALLET_FROZEN', who === 'self' ? 'Your wallet is frozen. Please contact support' : `${u.fullName}'s wallet is frozen and can't receive money`)
  }
}

function postTxn({ type, from, to, amount, note = null, category = null, method }) {
  if (from) from.wallet.balance = round2(from.wallet.balance - amount)
  if (to) to.wallet.balance = round2(to.wallet.balance + amount)
  const created = now()
  const t = {
    id: db.nextIds.txn++,
    reference: makeReference(created),
    type, amount, status: 'SUCCESS', note: note || null, category, method,
    fromUserId: from ? from.id : null,
    toUserId: to ? to.id : null,
    fromBalanceAfter: from ? from.wallet.balance : null,
    toBalanceAfter: to ? to.wallet.balance : null,
    createdAt: created.toISOString(),
    reversalReason: null,
    reversedReference: null,
  }
  db.transactions.push(t)
  return t
}

/** Moves money between two users with every rule a transfer needs. Returns the stored transaction. */
function doTransfer(me, recipient, amount, { note, category, pin }) {
  if (recipient.id === me.id) fail(400, 'SELF_TRANSFER', "You can't send money to yourself")
  assertActive(me)
  checkPin(me, pin)
  assertActive(recipient, 'other')
  if (me.wallet.balance < amount) fail(400, 'INSUFFICIENT_FUNDS', 'Not enough balance')
  if (spentToday(me) + amount > DAILY_LIMIT) fail(400, 'LIMIT_EXCEEDED', `This goes over your daily limit of ₹1,00,000 (₹${fmt(DAILY_LIMIT - spentToday(me))} left today)`)
  if (recipient.wallet.balance + amount > BALANCE_CAP) fail(400, 'LIMIT_EXCEEDED', `${recipient.fullName}'s wallet can't hold more than ₹2,00,000`)
  return postTxn({ type: 'TRANSFER', from: me, to: recipient, amount, note, category: category || 'OTHER', method: 'WALLET' })
}
const fmt = (n) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n)

function idemKey(headers) {
  const key = headers['idempotency-key']
  if (key === undefined || key === null || key === '') return null
  const k = String(key)
  if (k.length > 64) invalid({ 'Idempotency-Key': 'must be at most 64 characters' })
  return k
}

function requestOf(r) {
  return {
    id: r.id, amount: r.amount, note: r.note, status: r.status,
    requester: lite(findUser(r.requesterId)), payer: lite(findUser(r.payerId)),
    createdAt: r.createdAt, transactionReference: r.transactionReference,
  }
}
const contactOf = (c) => ({ id: c.id, nickname: c.nickname, user: lite(findUser(c.userId)) })
const adminUserOf = (u) => ({
  id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, handle: u.handle, role: u.role,
  createdAt: u.createdAt, balance: round2(u.wallet.balance), walletStatus: u.wallet.status,
})
const adminTxnOf = (t) => ({
  id: t.id, reference: t.reference, type: t.type, amount: t.amount, status: t.status,
  from: lite(t.fromUserId ? findUser(t.fromUserId) : null), to: lite(t.toUserId ? findUser(t.toUserId) : null),
  note: t.note, method: t.method, createdAt: t.createdAt,
})

function monthsBack(n) {
  const d = now()
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    out.push(`${m.getFullYear()}-${pad(m.getMonth() + 1)}`)
  }
  return out
}

function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 8) return 'must be at least 8 characters'
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'must contain a letter and a digit'
  return null
}

function issueToken(u) {
  const token = `demo.${u.id}.${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString()
  db.sessions[token] = { userId: u.id, expiresAt }
  return { token, expiresAt, user: userOf(u) }
}

function statement(me, month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ''))) invalid({ month: 'must look like 2026-12' })
  const all = mine(me).sort(oldestFirst)
  const before = all.filter((t) => localMonth(t.createdAt) < month)
  const inMonth = all.filter((t) => localMonth(t.createdAt) === month)
  const view = inMonth.map((t) => txnFor(t, me))
  const last = before.length ? txnFor(before[before.length - 1], me).balanceAfter : 0
  const totalIn = round2(view.filter((t) => t.direction === 'IN').reduce((s, t) => s + t.amount, 0))
  const totalOut = round2(view.filter((t) => t.direction === 'OUT').reduce((s, t) => s + t.amount, 0))
  return {
    month,
    openingBalance: round2(last),
    closingBalance: view.length ? view[view.length - 1].balanceAfter : round2(last),
    totalIn, totalOut, count: view.length, transactions: view,
  }
}

const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function statementCsv(st) {
  const rows = [['Date', 'Reference', 'Type', 'Direction', 'Counterparty', 'Note', 'Category', 'Method', 'Amount', 'Status', 'Balance after']]
  for (const t of st.transactions) {
    const d = new Date(t.createdAt)
    rows.push([
      `${localDate(t.createdAt)} ${pad(d.getHours())}:${pad(d.getMinutes())}`, t.reference, t.type, t.direction,
      t.counterparty ? t.counterparty.fullName : '', t.note || '', t.category || '', t.method || '',
      t.amount.toFixed(2), t.status, Number(t.balanceAfter).toFixed(2),
    ])
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

// ---------- routes ----------
const routes = []
const route = (method, pattern, handler, { auth = true, admin = false } = {}) => {
  const keys = []
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)' })}$`)
  routes.push({ method, re, keys, handler, auth, admin })
}

// Auth
route('POST', '/api/auth/register', ({ body }) => {
  const fe = {}
  const fullName = String(body.fullName || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const phone = String(body.phone || '').trim()
  if (fullName.length < 2) fe.fullName = 'must be at least 2 characters'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fe.email = 'must be a valid email'
  if (!/^\d{10}$/.test(phone)) fe.phone = 'must be 10 digits'
  const pw = validatePassword(body.password)
  if (pw) fe.password = pw
  if (!/^\d{4}$/.test(String(body.pin || ''))) fe.pin = 'must be 4 digits'
  if (Object.keys(fe).length) invalid(fe)
  if (db.users.some((u) => u.email.toLowerCase() === email)) fail(409, 'EMAIL_TAKEN', 'This email is already registered')
  if (db.users.some((u) => u.phone === phone)) fail(409, 'PHONE_TAKEN', 'This phone number is already registered')
  let base = email.split('@')[0].replace(/[^a-z0-9.]/g, '') || 'user'
  let handle = `${base}@paylite`
  for (let i = 2; db.users.some((u) => u.handle === handle); i++) handle = `${base}${i}@paylite`
  const id = db.nextIds.user++
  const u = {
    id, fullName, email, phone, handle, role: 'USER', createdAt: now().toISOString(), password: body.password, pin: String(body.pin),
    pinFails: 0, pinLockedUntil: null, wallet: { id: 100 + id, balance: 0, status: 'ACTIVE' },
  }
  db.users.push(u)
  return [201, issueToken(u)]
}, { auth: false })

route('POST', '/api/auth/login', ({ body }) => {
  const fe = {}
  if (!String(body.identifier || '').trim()) fe.identifier = 'must not be blank'
  if (!body.password) fe.password = 'must not be blank'
  if (Object.keys(fe).length) invalid(fe)
  const id = String(body.identifier).trim().toLowerCase()
  const u = db.users.find((x) => x.email.toLowerCase() === id || x.phone === digits(id).slice(-10) && /^[+\d\s-]+$/.test(id))
  if (!u || u.password !== body.password) fail(401, 'BAD_CREDENTIALS', 'Wrong email/phone or password')
  return [200, issueToken(u)]
}, { auth: false })

// Profile
route('GET', '/api/me', ({ me }) => [200, userOf(me)])
route('PUT', '/api/me', ({ me, body }) => {
  const fullName = String(body.fullName || '').trim()
  if (fullName.length < 2 || fullName.length > 80) invalid({ fullName: 'must be between 2 and 80 characters' })
  me.fullName = fullName
  return [200, userOf(me)]
})
route('POST', '/api/me/password', ({ me, body }) => {
  if (!body.currentPassword) invalid({ currentPassword: 'must not be blank' })
  const pw = validatePassword(body.newPassword)
  if (pw) invalid({ newPassword: pw })
  if (body.currentPassword !== me.password) fail(400, 'BAD_CREDENTIALS', 'Current password is wrong')
  me.password = body.newPassword
  return [204, null]
})
route('POST', '/api/me/pin', ({ me, body }) => {
  if (!body.password) invalid({ password: 'must not be blank' })
  if (!/^\d{4}$/.test(String(body.newPin || ''))) invalid({ newPin: 'must be 4 digits' })
  if (body.password !== me.password) fail(400, 'BAD_CREDENTIALS', 'Password is wrong')
  me.pin = String(body.newPin)
  me.pinFails = 0
  me.pinLockedUntil = null
  return [204, null]
})

// Wallet and payments
route('GET', '/api/wallet', ({ me }) => [200, walletOf(me)])

route('POST', '/api/wallet/topup', ({ me, body, headers }) => {
  const key = idemKey(headers)
  const store = key ? `${me.id}:topup:${key}` : null
  if (store && db.idempotency[store]) return [201, txnFor(db.transactions.find((t) => t.id === db.idempotency[store]), me)]
  const amount = checkAmount(body.amount)
  if (!TOPUP_METHODS.includes(body.method)) invalid({ method: 'must be UPI, CARD or NETBANKING' })
  assertActive(me)
  if (me.wallet.balance + amount > BALANCE_CAP) fail(400, 'LIMIT_EXCEEDED', `Your wallet can't hold more than ₹2,00,000 (you can add up to ₹${fmt(Math.max(0, BALANCE_CAP - me.wallet.balance))})`)
  const t = postTxn({ type: 'TOPUP', to: me, amount, method: body.method, note: 'Added money (simulated)' })
  if (store) db.idempotency[store] = t.id
  return [201, txnFor(t, me)]
})

route('POST', '/api/wallet/withdraw', ({ me, body }) => {
  const amount = checkAmount(body.amount)
  assertActive(me)
  checkPin(me, body.pin)
  if (me.wallet.balance < amount) fail(400, 'INSUFFICIENT_FUNDS', 'Not enough balance')
  if (spentToday(me) + amount > DAILY_LIMIT) fail(400, 'LIMIT_EXCEEDED', `This goes over your daily limit of ₹1,00,000 (₹${fmt(DAILY_LIMIT - spentToday(me))} left today)`)
  const t = postTxn({ type: 'WITHDRAWAL', from: me, amount, method: 'BANK', note: 'Withdrawn to bank (simulated)' })
  return [201, txnFor(t, me)]
})

route('POST', '/api/transfers', ({ me, body, headers }) => {
  const key = idemKey(headers)
  const store = key ? `${me.id}:transfer:${key}` : null
  if (store && db.idempotency[store]) return [201, txnFor(db.transactions.find((t) => t.id === db.idempotency[store]), me)]
  const fe = {}
  if (!String(body.recipient || '').trim()) fe.recipient = 'must not be blank'
  if (body.category && !CATEGORIES.includes(body.category)) fe.category = 'is not a known category'
  if (body.note && String(body.note).length > 140) fe.note = 'must be at most 140 characters'
  if (Object.keys(fe).length) invalid(fe)
  const amount = checkAmount(body.amount)
  const recipient = userByIdentifier(body.recipient)
  if (!recipient) fail(404, 'NOT_FOUND', 'No PayLite user with that email, phone or handle')
  const t = doTransfer(me, recipient, amount, { note: body.note ? String(body.note).trim() : null, category: body.category || 'OTHER', pin: body.pin })
  if (store) db.idempotency[store] = t.id
  return [201, txnFor(t, me)]
})

route('GET', '/api/users/lookup', ({ me, query }) => {
  const q = String(query.q || '').trim().toLowerCase()
  if (!q) return [200, []]
  const qd = digits(q)
  const found = db.users.filter((u) => u.id !== me.id && u.role !== 'ADMIN' && (
    u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q)
    || (qd.length >= 3 && u.phone.includes(qd))))
  return [200, found.slice(0, 8).map(lite)]
})

route('GET', '/api/dashboard', ({ me }) => {
  const list = mine(me).map((t) => txnFor(t, me))
  const months = monthsBack(6).map((month) => {
    const ts = list.filter((t) => localMonth(t.createdAt) === month)
    return {
      month,
      in: round2(ts.filter((t) => t.direction === 'IN').reduce((s, t) => s + t.amount, 0)),
      out: round2(ts.filter((t) => t.direction === 'OUT').reduce((s, t) => s + t.amount, 0)),
    }
  })
  const current = months[months.length - 1]
  const cats = {}
  for (const t of list) {
    if (t.type === 'TRANSFER' && t.direction === 'OUT' && t.status === 'SUCCESS' && localMonth(t.createdAt) === current.month) {
      cats[t.category || 'OTHER'] = round2((cats[t.category || 'OTHER'] || 0) + t.amount)
    }
  }
  const sorted = list.sort(newestFirst)
  const seen = new Set()
  const recentContacts = []
  for (const t of sorted) {
    if (t.type !== 'TRANSFER' || !t.counterparty || seen.has(t.counterparty.id)) continue
    seen.add(t.counterparty.id)
    recentContacts.push(t.counterparty)
    if (recentContacts.length === 5) break
  }
  return [200, {
    balance: round2(me.wallet.balance),
    monthIn: current.in,
    monthOut: current.out,
    months,
    categories: Object.entries(cats).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    recent: sorted.slice(0, 5),
    recentContacts,
  }]
})

// Transactions and statements
route('GET', '/api/transactions', ({ me, query }) => {
  let list = mine(me).map((t) => txnFor(t, me)).sort(newestFirst)
  const q = String(query.q || '').trim().toLowerCase()
  if (q) {
    list = list.filter((t) => t.reference.toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q)
      || (t.counterparty && (t.counterparty.fullName.toLowerCase().includes(q) || t.counterparty.handle.toLowerCase().includes(q))))
  }
  if (query.type) {
    if (!TYPES.includes(query.type)) invalid({ type: 'is not a known type' })
    list = list.filter((t) => t.type === query.type)
  }
  if (query.direction) list = list.filter((t) => t.direction === query.direction)
  if (query.from) list = list.filter((t) => localDate(t.createdAt) >= query.from)
  if (query.to) list = list.filter((t) => localDate(t.createdAt) <= query.to)
  if (query.minAmount !== undefined && query.minAmount !== '') list = list.filter((t) => t.amount >= Number(query.minAmount))
  if (query.maxAmount !== undefined && query.maxAmount !== '') list = list.filter((t) => t.amount <= Number(query.maxAmount))
  return [200, page(list, query)]
})
route('GET', '/api/transactions/:reference', ({ me, params }) => {
  const t = mine(me).find((x) => x.reference === params.reference)
  if (!t) fail(404, 'NOT_FOUND', 'Transaction not found')
  return [200, txnFor(t, me)]
})
route('GET', '/api/statements', ({ me, query }) => [200, statement(me, query.month)])
route('GET', '/api/statements/csv', ({ me, query }) => [200, statementCsv(statement(me, query.month)), 'text/csv'])

// Money requests
route('POST', '/api/requests', ({ me, body }) => {
  if (!String(body.payer || '').trim()) invalid({ payer: 'must not be blank' })
  if (body.note && String(body.note).length > 140) invalid({ note: 'must be at most 140 characters' })
  const amount = checkAmount(body.amount)
  const payer = userByIdentifier(body.payer)
  if (!payer) fail(404, 'NOT_FOUND', 'No PayLite user with that email, phone or handle')
  if (payer.id === me.id) fail(400, 'SELF_TRANSFER', "You can't request money from yourself")
  const r = {
    id: db.nextIds.request++, amount, note: body.note ? String(body.note).trim() : null, status: 'PENDING',
    requesterId: me.id, payerId: payer.id, createdAt: now().toISOString(), transactionReference: null,
  }
  db.requests.push(r)
  return [201, requestOf(r)]
})
route('GET', '/api/requests', ({ me, query }) => {
  const box = query.box === 'outgoing' ? 'outgoing' : 'incoming'
  const list = db.requests.filter((r) => (box === 'incoming' ? r.payerId : r.requesterId) === me.id).sort(newestFirst)
  return [200, list.map(requestOf)]
})
const findRequest = (id) => {
  const r = db.requests.find((x) => x.id === Number(id))
  if (!r) fail(404, 'NOT_FOUND', 'Request not found')
  return r
}
route('POST', '/api/requests/:id/pay', ({ me, params, body }) => {
  const r = findRequest(params.id)
  if (r.payerId !== me.id) fail(403, 'FORBIDDEN', 'Only the payer can pay this request')
  if (r.status !== 'PENDING') fail(409, 'INVALID_STATE', `This request is already ${r.status.toLowerCase()}`)
  const t = doTransfer(me, findUser(r.requesterId), r.amount, { note: r.note || 'Money request', category: 'OTHER', pin: body.pin })
  r.status = 'PAID'
  r.transactionReference = t.reference
  return [200, requestOf(r)]
})
route('POST', '/api/requests/:id/decline', ({ me, params }) => {
  const r = findRequest(params.id)
  if (r.payerId !== me.id) fail(403, 'FORBIDDEN', 'Only the payer can decline this request')
  if (r.status !== 'PENDING') fail(409, 'INVALID_STATE', `This request is already ${r.status.toLowerCase()}`)
  r.status = 'DECLINED'
  return [200, requestOf(r)]
})
route('POST', '/api/requests/:id/cancel', ({ me, params }) => {
  const r = findRequest(params.id)
  if (r.requesterId !== me.id) fail(403, 'FORBIDDEN', 'Only the requester can cancel this request')
  if (r.status !== 'PENDING') fail(409, 'INVALID_STATE', `This request is already ${r.status.toLowerCase()}`)
  r.status = 'CANCELLED'
  return [200, requestOf(r)]
})

// Contacts
route('GET', '/api/contacts', ({ me }) => [200, db.contacts.filter((c) => c.ownerId === me.id).sort((a, b) => findUser(a.userId).fullName.localeCompare(findUser(b.userId).fullName)).map(contactOf)])
route('POST', '/api/contacts', ({ me, body }) => {
  if (!String(body.identifier || '').trim()) invalid({ identifier: 'must not be blank' })
  if (body.nickname && String(body.nickname).length > 40) invalid({ nickname: 'must be at most 40 characters' })
  const u = userByIdentifier(body.identifier)
  if (!u || u.role === 'ADMIN') fail(404, 'NOT_FOUND', 'No PayLite user with that email, phone or handle')
  if (u.id === me.id) fail(400, 'SELF_TRANSFER', "You can't add yourself as a contact")
  if (db.contacts.some((c) => c.ownerId === me.id && c.userId === u.id)) fail(409, 'INVALID_STATE', `${u.fullName} is already in your contacts`)
  const c = { id: db.nextIds.contact++, ownerId: me.id, userId: u.id, nickname: body.nickname ? String(body.nickname).trim() : null, createdAt: now().toISOString() }
  db.contacts.push(c)
  return [201, contactOf(c)]
})
route('DELETE', '/api/contacts/:id', ({ me, params }) => {
  const i = db.contacts.findIndex((c) => c.id === Number(params.id) && c.ownerId === me.id)
  if (i < 0) fail(404, 'NOT_FOUND', 'Contact not found')
  db.contacts.splice(i, 1)
  return [204, null]
})

// Admin
route('GET', '/api/admin/stats', () => {
  const people = db.users.filter((u) => u.role === 'USER')
  const today = todayStr()
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const date = localDate(d.toISOString())
    const ts = db.transactions.filter((t) => localDate(t.createdAt) === date && t.type !== 'REVERSAL')
    days.push({ date, volume: round2(ts.reduce((s, t) => s + t.amount, 0)), count: ts.length })
  }
  const t = days.find((d) => d.date === today)
  return [200, {
    users: people.length,
    activeWallets: people.filter((u) => u.wallet.status === 'ACTIVE').length,
    frozenWallets: people.filter((u) => u.wallet.status === 'FROZEN').length,
    totalBalance: round2(people.reduce((s, u) => s + u.wallet.balance, 0)),
    todayVolume: t.volume,
    todayCount: t.count,
    days,
  }]
}, { admin: true })
route('GET', '/api/admin/users', ({ query }) => {
  const q = String(query.q || '').trim().toLowerCase()
  let list = [...db.users].sort((a, b) => a.id - b.id)
  if (q) list = list.filter((u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q) || u.phone.includes(q))
  return [200, page(list.map(adminUserOf), query)]
}, { admin: true })
const setStatus = (status) => ({ params }) => {
  const u = findUser(Number(params.id))
  if (!u) fail(404, 'NOT_FOUND', 'User not found')
  if (u.role === 'ADMIN') fail(409, 'INVALID_STATE', "An admin's wallet can't be frozen")
  if (u.wallet.status === status) fail(409, 'INVALID_STATE', `Wallet is already ${status.toLowerCase()}`)
  u.wallet.status = status
  return [200, adminUserOf(u)]
}
route('POST', '/api/admin/users/:id/freeze', setStatus('FROZEN'), { admin: true })
route('POST', '/api/admin/users/:id/unfreeze', setStatus('ACTIVE'), { admin: true })
route('GET', '/api/admin/transactions', ({ query }) => {
  let list = [...db.transactions].sort(newestFirst)
  const q = String(query.q || '').trim().toLowerCase()
  if (q) {
    list = list.filter((t) => {
      const names = [t.fromUserId, t.toUserId].filter(Boolean).map(findUser).flatMap((u) => [u.fullName, u.handle, u.email]).join(' ').toLowerCase()
      return t.reference.toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q) || names.includes(q)
    })
  }
  if (query.type) list = list.filter((t) => t.type === query.type)
  if (query.status) list = list.filter((t) => t.status === query.status)
  return [200, page(list.map(adminTxnOf), query)]
}, { admin: true })
route('POST', '/api/admin/transactions/:reference/reverse', ({ params, body }) => {
  const reason = String(body.reason || '').trim()
  if (reason.length < 3) invalid({ reason: 'must be at least 3 characters' })
  const t = db.transactions.find((x) => x.reference === params.reference)
  if (!t) fail(404, 'NOT_FOUND', 'Transaction not found')
  if (t.type !== 'TRANSFER' || t.status !== 'SUCCESS') fail(409, 'INVALID_STATE', 'Only a successful transfer can be reversed')
  const receiver = findUser(t.toUserId)
  const sender = findUser(t.fromUserId)
  if (receiver.wallet.balance < t.amount) fail(400, 'INSUFFICIENT_FUNDS', `${receiver.fullName} no longer has enough balance to reverse this`)
  const r = postTxn({ type: 'REVERSAL', from: receiver, to: sender, amount: t.amount, note: `Reversal of ${t.reference}: ${reason}`, category: null, method: 'WALLET' })
  r.reversedReference = t.reference
  t.status = 'REVERSED'
  t.reversalReason = reason
  return [200, adminTxnOf(t)]
}, { admin: true })

// ---------- entry point ----------
/**
 * Handles one API call. Returns { status, data, contentType } exactly like the backend would answer;
 * errors come back as { status, data: { status, error, code, message, fieldErrors? } }.
 */
export function handleDemoRequest(method, url, { body, headers = {} } = {}) {
  load()
  const [path, qs = ''] = url.split('?')
  const query = Object.fromEntries(new URLSearchParams(qs))
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  try {
    const candidates = routes.filter((r) => r.re.test(path))
    if (!candidates.length) fail(404, 'NOT_FOUND', `No endpoint ${method} ${path}`)
    const r = candidates.find((c) => c.method === method)
    if (!r) fail(405, 'NOT_FOUND', `Method ${method} not allowed on ${path}`)
    const params = {}
    const m = path.match(r.re)
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]) })
    let me = null
    if (r.auth) {
      const auth = lower.authorization || ''
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
      const session = token && db.sessions[token]
      if (!session || new Date(session.expiresAt) < now()) fail(401, 'UNAUTHORIZED', 'Please sign in again')
      me = findUser(session.userId)
      if (!me) fail(401, 'UNAUTHORIZED', 'Please sign in again')
      if (r.admin && me.role !== 'ADMIN') fail(403, 'FORBIDDEN', 'Admins only')
    }
    const [status, data, contentType = 'application/json'] = r.handler({ me, body: body || {}, query, params, headers: lower })
    save()
    return { status, data, contentType }
  } catch (e) {
    if (!(e instanceof ApiFail)) {
      console.error(e) // eslint-disable-line no-console
      e = new ApiFail(500, 'INTERNAL', 'Something went wrong in the demo server')
    }
    save()
    const data = { status: e.status, error: REASONS[e.status] || 'Error', code: e.code, message: e.message }
    if (e.fieldErrors) data.fieldErrors = e.fieldErrors
    return { status: e.status, data, contentType: 'application/json' }
  }
}

/** For tests: read the raw demo state. */
export function _demoState() {
  return load()
}
