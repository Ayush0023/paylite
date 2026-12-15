import { describe, expect, it } from 'vitest'
import { call, loginToken } from './helpers.jsx'
import { lastMonths } from '../lib/format.js'
import { _demoState } from '../demo/server.js'

const send = (token, body, headers) => call('POST', '/api/transfers', { token, body: { pin: '1234', ...body }, headers, allowError: true })
const balance = (token) => call('GET', '/api/wallet', { token }).data.balance

describe('demo API: seed data', () => {
  it('gives Demo User about three months of believable history', () => {
    const token = loginToken()
    const page = call('GET', '/api/transactions?size=100', { token }).data
    expect(page.totalElements).toBeGreaterThanOrEqual(60)
    expect(page.totalElements).toBeLessThanOrEqual(90)
    const types = new Set(page.content.map((t) => t.type))
    expect([...types].sort()).toEqual(['REVERSAL', 'TOPUP', 'TRANSFER', 'WITHDRAWAL'])
    expect(page.content.some((t) => t.status === 'REVERSED')).toBe(true)
    const names = new Set(page.content.map((t) => t.counterparty?.fullName).filter(Boolean))
    for (const n of ['Neha Kapoor', 'Rahul Verma', 'Priya Sharma']) expect(names.has(n)).toBe(true)
  })

  it('statements add up: opening + in − out = closing, and months chain together', () => {
    const token = loginToken()
    let prevClosing = null
    for (const month of lastMonths(12).reverse()) {
      const s = call('GET', `/api/statements?month=${month}`, { token }).data
      expect(Math.round((s.openingBalance + s.totalIn - s.totalOut) * 100)).toBe(Math.round(s.closingBalance * 100))
      expect(s.count).toBe(s.transactions.length)
      if (prevClosing !== null) expect(s.openingBalance).toBe(prevClosing)
      prevClosing = s.closingBalance
    }
    expect(prevClosing).toBe(balance(token))
  })

  it('exports a statement as CSV with a header row', () => {
    const token = loginToken()
    const month = lastMonths(1)[0]
    const res = call('GET', `/api/statements/csv?month=${month}`, { token })
    expect(res.contentType).toBe('text/csv')
    const lines = res.data.trim().split('\r\n')
    expect(lines[0]).toBe('Date,Reference,Type,Direction,Counterparty,Note,Category,Method,Amount,Status,Balance after')
    const st = call('GET', `/api/statements?month=${month}`, { token }).data
    expect(lines).toHaveLength(st.count + 1)
  })
})

describe('demo API: money rules', () => {
  it('moves money between two wallets', () => {
    const demoUser = loginToken()
    const neha = loginToken('neha@paylite.dev')
    const a0 = balance(demoUser)
    const n0 = balance(neha)
    const res = send(demoUser, { recipient: 'neha@paylite', amount: 250.5, note: 'Chai', category: 'FOOD' })
    expect(res.status).toBe(201)
    expect(res.data).toMatchObject({ type: 'TRANSFER', direction: 'OUT', amount: 250.5, status: 'SUCCESS', category: 'FOOD', method: 'WALLET' })
    expect(res.data.counterparty.fullName).toBe('Neha Kapoor')
    expect(balance(demoUser)).toBeCloseTo(a0 - 250.5, 2)
    expect(balance(neha)).toBeCloseTo(n0 + 250.5, 2)
    const nehaView = call('GET', `/api/transactions/${res.data.reference}`, { token: neha }).data
    expect(nehaView.direction).toBe('IN')
  })

  it('reusing an Idempotency-Key returns the same transaction instead of paying twice', () => {
    const token = loginToken()
    const before = balance(token)
    const headers = { 'Idempotency-Key': 'same-key-123' }
    const first = send(token, { recipient: 'rahul@paylite', amount: 300 }, headers)
    const second = send(token, { recipient: 'rahul@paylite', amount: 300 }, headers)
    expect(second.status).toBe(201)
    expect(second.data.reference).toBe(first.data.reference)
    expect(balance(token)).toBeCloseTo(before - 300, 2)
    // Top-ups honour the key too.
    const t1 = call('POST', '/api/wallet/topup', { token, body: { amount: 100, method: 'UPI' }, headers: { 'Idempotency-Key': 'tk' } }).data
    const t2 = call('POST', '/api/wallet/topup', { token, body: { amount: 100, method: 'UPI' }, headers: { 'Idempotency-Key': 'tk' } }).data
    expect(t2.id).toBe(t1.id)
  })

  it('locks the PIN for 15 minutes after 3 wrong tries', () => {
    const token = loginToken()
    const r1 = send(token, { recipient: 'neha@paylite', amount: 10, pin: '0000' })
    expect(r1.data).toMatchObject({ status: 400, code: 'INVALID_PIN' })
    expect(send(token, { recipient: 'neha@paylite', amount: 10, pin: '1111' }).data.code).toBe('INVALID_PIN')
    const r3 = send(token, { recipient: 'neha@paylite', amount: 10, pin: '2222' })
    expect(r3.status).toBe(423)
    expect(r3.data.code).toBe('PIN_LOCKED')
    // Even the right PIN is refused while locked.
    expect(send(token, { recipient: 'neha@paylite', amount: 10, pin: '1234' }).data.code).toBe('PIN_LOCKED')
    expect(call('POST', '/api/wallet/withdraw', { token, body: { amount: 10, pin: '1234' }, allowError: true }).status).toBe(423)
  })

  it('refuses transfers above the balance, the per-transaction max and the daily limit', () => {
    const token = loginToken()
    const bal = balance(token)
    const broke = send(token, { recipient: 'neha@paylite', amount: Math.min(50000, Math.floor(bal) + 100) })
    expect(broke.data).toMatchObject({ code: 'INSUFFICIENT_FUNDS', error: 'Bad Request' })
    const tooBig = send(token, { recipient: 'neha@paylite', amount: 50001 })
    expect(tooBig.data.code).toBe('VALIDATION_FAILED')
    expect(tooBig.data.fieldErrors.amount).toMatch(/at most 50000/)
    expect(send(token, { recipient: 'neha@paylite', amount: 0.5 }).data.fieldErrors.amount).toBe('must be at least 1')
    expect(send(token, { recipient: 'demo@paylite', amount: 10 }).data.code).toBe('SELF_TRANSFER')
    expect(send(token, { recipient: 'nobody@paylite', amount: 10 }).status).toBe(404)
    // Fill the wallet, then hit the ₹1,00,000 daily outgoing limit.
    for (let i = 0; i < 3; i++) call('POST', '/api/wallet/topup', { token, body: { amount: 50000, method: 'NETBANKING' } })
    const spent = call('GET', '/api/wallet', { token }).data.spentToday
    let left = 100000 - spent
    while (left > 0) {
      const amt = Math.min(50000, left)
      expect(call('POST', '/api/wallet/withdraw', { token, body: { amount: amt, pin: '1234' } }).status).toBe(201)
      left -= amt
    }
    const over = send(token, { recipient: 'neha@paylite', amount: 1 })
    expect(over.data.code).toBe('LIMIT_EXCEEDED')
  })

  it('refuses a top-up that would cross the ₹2,00,000 balance cap', () => {
    const token = loginToken()
    let res
    for (let i = 0; i < 6; i++) {
      res = call('POST', '/api/wallet/topup', { token, body: { amount: 50000, method: 'UPI' }, allowError: true })
      if (res.status !== 201) break
    }
    expect(res.data.code).toBe('LIMIT_EXCEEDED')
    expect(balance(token)).toBeLessThanOrEqual(200000)
  })

  it('a frozen wallet cannot send or receive, and admin can reverse a transfer', () => {
    const admin = loginToken('admin@paylite.dev', 'Admin@1234')
    const demoUser = loginToken()
    const rahulId = _demoState().users.find((u) => u.email === 'rahul@paylite.dev').id
    const demoId = _demoState().users.find((u) => u.email === 'demo@paylite.dev').id
    call('POST', `/api/admin/users/${rahulId}/freeze`, { token: admin })
    expect(send(demoUser, { recipient: 'rahul@paylite', amount: 10 }).data.code).toBe('WALLET_FROZEN')
    call('POST', `/api/admin/users/${rahulId}/unfreeze`, { token: admin })

    const row = call('POST', `/api/admin/users/${demoId}/freeze`, { token: admin }).data
    expect(row.walletStatus).toBe('FROZEN')
    expect(send(demoUser, { recipient: 'neha@paylite', amount: 10 }).data.code).toBe('WALLET_FROZEN')
    expect(call('POST', '/api/wallet/topup', { token: demoUser, body: { amount: 10, method: 'UPI' }, allowError: true }).data.code).toBe('WALLET_FROZEN')
    call('POST', `/api/admin/users/${demoId}/unfreeze`, { token: admin })

    const before = balance(demoUser)
    const t = send(demoUser, { recipient: 'priya@paylite', amount: 700 }).data
    const reversed = call('POST', `/api/admin/transactions/${t.reference}/reverse`, { token: admin, body: { reason: 'Sent by mistake' } }).data
    expect(reversed.status).toBe('REVERSED')
    expect(balance(demoUser)).toBeCloseTo(before, 2)
    const mine = call('GET', '/api/transactions?type=REVERSAL', { token: demoUser }).data.content
    expect(mine[0]).toMatchObject({ direction: 'IN', amount: 700 })
    const again = call('POST', `/api/admin/transactions/${t.reference}/reverse`, { token: admin, body: { reason: 'again' }, allowError: true })
    expect(again.data.code).toBe('INVALID_STATE')
  })

  it('keeps admin endpoints for admins and lookups away from yourself', () => {
    const token = loginToken()
    const res = call('GET', '/api/admin/stats', { token, allowError: true })
    expect(res.status).toBe(403)
    expect(res.data.code).toBe('FORBIDDEN')
    expect(call('GET', '/api/me', { allowError: true }).status).toBe(401)
    const found = call('GET', '/api/users/lookup?q=paylite', { token }).data
    expect(found.length).toBeLessThanOrEqual(8)
    expect(found.some((u) => u.handle === 'demo@paylite')).toBe(false)
    expect(found[0].maskedPhone).toMatch(/^\*{6}\d{4}$/)
  })

  it('registers new users and rejects taken emails with the error shape from API.md', () => {
    const bad = call('POST', '/api/auth/register', { body: { fullName: 'A', email: 'x', phone: '12', password: 'short', pin: '12' }, allowError: true })
    expect(bad.status).toBe(400)
    expect(Object.keys(bad.data.fieldErrors).sort()).toEqual(['email', 'fullName', 'password', 'phone', 'pin'])
    const ok = call('POST', '/api/auth/register', { body: { fullName: 'Kavya Iyer', email: 'kavya@example.com', phone: '9123456780', password: 'Kavya2026', pin: '4321' } })
    expect(ok.status).toBe(201)
    expect(ok.data.user).toMatchObject({ role: 'USER', handle: 'kavya@paylite', wallet: { balance: 0, currency: 'INR', status: 'ACTIVE', dailyLimit: 100000, balanceCap: 200000 } })
    const taken = call('POST', '/api/auth/register', { body: { fullName: 'Kavya Two', email: 'KAVYA@example.com', phone: '9123456781', password: 'Kavya2026', pin: '4321' }, allowError: true })
    expect(taken.data).toMatchObject({ status: 409, code: 'EMAIL_TAKEN' })
  })

  it('handles money requests: pay, decline and cancel with the right owners', () => {
    const demoUser = loginToken()
    const neha = loginToken('neha@paylite.dev')
    const r = call('POST', '/api/requests', { token: neha, body: { payer: 'demo@paylite.dev', amount: 120, note: 'Auto fare' } }).data
    expect(r.status).toBe('PENDING')
    expect(call('POST', `/api/requests/${r.id}/pay`, { token: neha, body: { pin: '1234' }, allowError: true }).status).toBe(403)
    const before = balance(demoUser)
    const paid = call('POST', `/api/requests/${r.id}/pay`, { token: demoUser, body: { pin: '1234' } }).data
    expect(paid.status).toBe('PAID')
    expect(paid.transactionReference).toMatch(/^PL/)
    expect(balance(demoUser)).toBeCloseTo(before - 120, 2)
    expect(call('POST', `/api/requests/${r.id}/decline`, { token: demoUser, allowError: true }).data.code).toBe('INVALID_STATE')
    const r2 = call('POST', '/api/requests', { token: demoUser, body: { payer: 'neha@paylite', amount: 50 } }).data
    expect(call('POST', `/api/requests/${r2.id}/cancel`, { token: demoUser }).data.status).toBe('CANCELLED')
  })
})
