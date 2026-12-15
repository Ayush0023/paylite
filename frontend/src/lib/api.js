// One small client for the PayLite REST API (see API.md).
// Normal builds call the Spring Boot backend at /api (the Vite dev server proxies it to localhost:8080).
// Demo builds (vite --mode demo, or VITE_DEMO=1 as in the tests) answer every call from an in-browser fake server.

export const DEMO = import.meta.env.MODE === 'demo' || import.meta.env.VITE_DEMO === '1' || import.meta.env.VITE_DEMO === 'true'
const TOKEN_KEY = 'paylite.token'
const DEMO_LATENCY = import.meta.env.MODE === 'test' ? 0 : 220

export class ApiError extends Error {
  constructor({ status = 0, code = 'NETWORK', message = 'Something went wrong', fieldErrors = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors || {}
  }
}

export const tokenStore = {
  get() {
    try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
  },
  set(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch { /* storage blocked: token lives only for this page */ }
  },
}

// Called when the server says the session is no longer valid (401). The auth provider subscribes.
const unauthorizedListeners = new Set()
export function onUnauthorized(fn) {
  unauthorizedListeners.add(fn)
  return () => unauthorizedListeners.delete(fn)
}

export function buildQuery(query) {
  if (!query) return ''
  const entries = Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')
  if (!entries.length) return ''
  return `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()}`
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function send(method, url, { body, headers }) {
  if (DEMO) {
    const { handleDemoRequest } = await import('../demo/server.js')
    if (DEMO_LATENCY) await wait(DEMO_LATENCY)
    // Copy the body like a real network hop would, so callers can't mutate server state.
    const res = handleDemoRequest(method, url, { body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)), headers })
    return { status: res.status, contentType: res.contentType, read: async () => (res.data === null ? null : JSON.parse(JSON.stringify(res.data))), text: async () => String(res.data) }
  }
  let res
  try {
    res = await fetch(url, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json', ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError({ status: 0, code: 'NETWORK', message: "Can't reach PayLite right now. Check your connection and try again." })
  }
  const contentType = res.headers.get('content-type') || ''
  return {
    status: res.status,
    contentType,
    read: async () => {
      if (res.status === 204) return null
      const text = await res.text()
      if (!text) return null
      try { return JSON.parse(text) } catch { return text }
    },
    text: () => res.text(),
    blob: () => res.blob(),
  }
}

/**
 * request('POST', '/api/transfers', { body, headers, query })
 * Resolves with the parsed JSON (or null for 204). Rejects with ApiError carrying code, message and fieldErrors.
 */
export async function request(method, path, { body, headers = {}, query, as = 'json' } = {}) {
  const token = tokenStore.get()
  const allHeaders = { ...headers }
  if (token) allHeaders.Authorization = `Bearer ${token}`
  const url = `${path}${buildQuery(query)}`
  const res = await send(method, url, { body, headers: allHeaders })
  if (res.status >= 200 && res.status < 300) {
    if (as === 'text') return res.text()
    if (as === 'blob') return res.blob ? res.blob() : new Blob([await res.text()], { type: res.contentType })
    return res.read()
  }
  let data = null
  try { data = await res.read() } catch { data = null }
  const err = new ApiError({
    status: res.status,
    code: (data && data.code) || (res.status === 401 ? 'UNAUTHORIZED' : res.status === 403 ? 'FORBIDDEN' : 'HTTP_' + res.status),
    message: (data && data.message) || `Request failed (${res.status})`,
    fieldErrors: data && data.fieldErrors,
  })
  // A 401 on a signed-in call means the token expired or was revoked: forget it and send the user to login.
  // A wrong password on a form (BAD_CREDENTIALS) is not a dead session.
  if (res.status === 401 && token && err.code !== 'BAD_CREDENTIALS') {
    tokenStore.set(null)
    unauthorizedListeners.forEach((fn) => fn())
  }
  throw err
}

const newKey = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`)
export { newKey as newIdempotencyKey }

export const api = {
  // auth
  register: (data) => request('POST', '/api/auth/register', { body: data }),
  login: (identifier, password) => request('POST', '/api/auth/login', { body: { identifier, password } }),
  // profile
  me: () => request('GET', '/api/me'),
  updateMe: (fullName) => request('PUT', '/api/me', { body: { fullName } }),
  changePassword: (currentPassword, newPassword) => request('POST', '/api/me/password', { body: { currentPassword, newPassword } }),
  changePin: (password, newPin) => request('POST', '/api/me/pin', { body: { password, newPin } }),
  // wallet
  wallet: () => request('GET', '/api/wallet'),
  topUp: (amount, method, key) => request('POST', '/api/wallet/topup', { body: { amount, method }, headers: key ? { 'Idempotency-Key': key } : {} }),
  withdraw: (amount, pin) => request('POST', '/api/wallet/withdraw', { body: { amount, pin } }),
  transfer: (data, key) => request('POST', '/api/transfers', { body: data, headers: key ? { 'Idempotency-Key': key } : {} }),
  lookup: (q) => request('GET', '/api/users/lookup', { query: { q } }),
  dashboard: () => request('GET', '/api/dashboard'),
  // transactions
  transactions: (params) => request('GET', '/api/transactions', { query: params }),
  transaction: (reference) => request('GET', `/api/transactions/${encodeURIComponent(reference)}`),
  statement: (month) => request('GET', '/api/statements', { query: { month } }),
  statementCsv: (month) => request('GET', '/api/statements/csv', { query: { month }, as: 'blob' }),
  // requests
  createRequest: (data) => request('POST', '/api/requests', { body: data }),
  requests: (box) => request('GET', '/api/requests', { query: { box } }),
  payRequest: (id, pin) => request('POST', `/api/requests/${id}/pay`, { body: { pin } }),
  declineRequest: (id) => request('POST', `/api/requests/${id}/decline`),
  cancelRequest: (id) => request('POST', `/api/requests/${id}/cancel`),
  // contacts
  contacts: () => request('GET', '/api/contacts'),
  addContact: (identifier, nickname) => request('POST', '/api/contacts', { body: { identifier, nickname: nickname || undefined } }),
  removeContact: (id) => request('DELETE', `/api/contacts/${id}`),
  // admin
  adminStats: () => request('GET', '/api/admin/stats'),
  adminUsers: (params) => request('GET', '/api/admin/users', { query: params }),
  freezeUser: (id) => request('POST', `/api/admin/users/${id}/freeze`),
  unfreezeUser: (id) => request('POST', `/api/admin/users/${id}/unfreeze`),
  adminTransactions: (params) => request('GET', '/api/admin/transactions', { query: params }),
  reverse: (reference, reason) => request('POST', `/api/admin/transactions/${encodeURIComponent(reference)}/reverse`, { body: { reason } }),
}

/** Demo builds only: wipe the in-browser data and start again from the sample data. */
export async function resetDemoData() {
  if (!DEMO) return
  const { resetDemo } = await import('../demo/server.js')
  resetDemo()
  tokenStore.set(null)
}

/** Downloads a month's statement as a CSV file (uses the auth header, so it can't be a plain link). */
export async function downloadStatementCsv(month) {
  const blob = await api.statementCsv(month)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `paylite-statement-${month}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
