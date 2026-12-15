// Builds the starting data for the in-browser demo API.
// Dates are relative to "now", so the dashboard always shows the last three months of activity.
// A fixed random seed keeps the story the same on every fresh start.

export const DEMO_PASSWORD = 'Demo@1234'
export const ADMIN_PASSWORD = 'Admin@1234'
export const DEMO_PIN = '1234'

function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PEOPLE = [
  { key: 'ayush', fullName: 'Ayush Singh', email: 'ayush@paylite.dev', phone: '9876543210', handle: 'ayush@paylite', topup: 0 },
  { key: 'neha', fullName: 'Neha Kapoor', email: 'neha@paylite.dev', phone: '9812345678', handle: 'neha@paylite', topup: 30000 },
  { key: 'rahul', fullName: 'Rahul Verma', email: 'rahul@paylite.dev', phone: '9898012345', handle: 'rahul@paylite', topup: 25000 },
  { key: 'priya', fullName: 'Priya Sharma', email: 'priya@paylite.dev', phone: '9765432109', handle: 'priya@paylite', topup: 28000 },
  // Small businesses that Ayush pays, so bills, rent and food have someone on the other side.
  { key: 'mehta', fullName: 'Raj Mehta', email: 'raj.mehta@paylite.dev', phone: '9810011223', handle: 'rajmehta@paylite', topup: 5000 },
  { key: 'spice', fullName: 'Spice Route Kitchen', email: 'orders@spiceroute.example', phone: '9871100220', handle: 'spiceroute@paylite', topup: 0 },
  { key: 'urja', fullName: 'Urja Power & Gas', email: 'pay@urjapower.example', phone: '9871100330', handle: 'urjapower@paylite', topup: 0 },
  { key: 'mart', fullName: 'Nukkad Mart', email: 'hello@nukkadmart.example', phone: '9871100440', handle: 'nukkadmart@paylite', topup: 0 },
  { key: 'safar', fullName: 'Safar Cabs', email: 'ride@safarcabs.example', phone: '9871100550', handle: 'safarcabs@paylite', topup: 0 },
  { key: 'admin', fullName: 'PayLite Admin', email: 'admin@paylite.dev', phone: '9000000001', handle: 'admin@paylite', topup: 0, role: 'ADMIN' },
]

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeReference(date, rnd = Math.random) {
  const d = new Date(date)
  const y = String(d.getFullYear()).slice(2)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  let tail = ''
  for (let i = 0; i < 6; i++) tail += REF_CHARS[Math.floor(rnd() * REF_CHARS.length)]
  return `PL${y}${m}${day}${tail}`
}

/** Returns a fresh demo database: users, transactions, requests, contacts. */
export function buildSeed(now = new Date()) {
  const rnd = mulberry32(20261215)
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
  const between = (lo, hi, step = 10) => Math.round((lo + rnd() * (hi - lo)) / step) * step

  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const start = new Date(today)
  start.setDate(start.getDate() - 92)

  const users = PEOPLE.map((p, i) => ({
    id: i + 1,
    key: p.key,
    fullName: p.fullName,
    email: p.email,
    phone: p.phone,
    handle: p.handle,
    role: p.role || 'USER',
    createdAt: new Date(start.getTime() - (10 - i) * 86400000).toISOString(),
    password: p.role === 'ADMIN' ? ADMIN_PASSWORD : DEMO_PASSWORD,
    pin: DEMO_PIN,
    pinFails: 0,
    pinLockedUntil: null,
    wallet: { id: 101 + i, balance: 0, status: 'ACTIVE' },
  }))
  const U = Object.fromEntries(users.map((u) => [u.key, u]))

  // ---- plan events (day offset from start, hour, minute) ----
  const events = []
  const at = (dayOffset, hour, minute = Math.floor(rnd() * 60)) => {
    const d = new Date(start)
    d.setDate(d.getDate() + dayOffset)
    d.setHours(hour, minute, Math.floor(rnd() * 60), 0)
    return d
  }
  const add = (e) => events.push(e)
  const days = Math.round((today - start) / 86400000) // about 92

  // Opening top-ups for everyone except Ayush (he starts with one too, on day 0).
  for (const p of PEOPLE) if (p.topup) add({ type: 'TOPUP', to: p.key, amount: p.topup, method: 'NETBANKING', when: at(0, 9) })
  add({ type: 'TOPUP', to: 'ayush', amount: 25000, method: 'UPI', when: at(0, 10, 12), note: 'Salary credit top-up' })

  // Ayush's regular top-ups every 9 to 12 days.
  for (let d = 10; d < days; d += 9 + Math.floor(rnd() * 4)) {
    add({ type: 'TOPUP', to: 'ayush', amount: between(4000, 15000, 500), method: pick(['UPI', 'UPI', 'CARD', 'NETBANKING']), when: at(d, 8 + Math.floor(rnd() * 3)) })
  }

  // Monthly: rent, electricity, mobile recharge, broadband.
  for (let m = 0; m < 4; m++) {
    const monthStart = new Date(start.getFullYear(), start.getMonth() + m, 1)
    const base = Math.round((monthStart - start) / 86400000)
    const rentDay = base + 2
    if (rentDay > 0 && rentDay < days) add({ type: 'TRANSFER', from: 'ayush', to: 'mehta', amount: 14000, category: 'RENT', note: `Rent for ${monthStart.toLocaleString('en-IN', { month: 'long' })}`, when: at(rentDay, 10) })
    const bill = base + 7
    if (bill > 0 && bill < days) add({ type: 'TRANSFER', from: 'ayush', to: 'urja', amount: between(1100, 2200, 10), category: 'BILLS', note: 'Electricity bill', when: at(bill, 19) })
    const gas = base + 12
    if (gas > 0 && gas < days) add({ type: 'TRANSFER', from: 'ayush', to: 'urja', amount: between(780, 1050, 5), category: 'BILLS', note: 'Piped gas bill', when: at(gas, 20) })
    const recharge = base + 15
    if (recharge > 0 && recharge < days) add({ type: 'TRANSFER', from: 'ayush', to: 'urja', amount: pick([299, 719, 999]), category: 'BILLS', note: pick(['Mobile recharge', 'Broadband bill']), when: at(recharge, 21) })
  }

  // Food orders, about twice a week.
  for (let d = 1; d < days; d += 4 + Math.floor(rnd() * 3)) {
    add({ type: 'TRANSFER', from: 'ayush', to: 'spice', amount: between(160, 640, 10), category: 'FOOD', note: pick(['Lunch thali', 'Dinner order', 'Paneer roll combo', 'Biryani for two', 'Weekend brunch', 'Chai and samosa']), when: at(d, pick([13, 14, 20, 21])) })
  }

  // Shopping and travel.
  for (let d = 6; d < days; d += 11 + Math.floor(rnd() * 6)) {
    add({ type: 'TRANSFER', from: 'ayush', to: 'mart', amount: between(450, 2800, 10), category: 'SHOPPING', note: pick(['Groceries', 'Monthly groceries', 'Household items', 'Kurta for Diwali']), when: at(d, 18) })
  }
  for (let d = 4; d < days; d += 14 + Math.floor(rnd() * 6)) {
    add({ type: 'TRANSFER', from: 'ayush', to: 'safar', amount: between(220, 900, 10), category: 'TRAVEL', note: pick(['Cab to office', 'Airport drop', 'Cab home']), when: at(d, 9) })
  }

  // Friends: splits both ways.
  const friendNotes = {
    FOOD: ['Dinner split', 'Pizza night share', 'Momos treat', 'Cafe bill share'],
    ENTERTAINMENT: ['Movie tickets', 'Cricket match tickets', 'Bowling night'],
    TRAVEL: ['Goa trip share', 'Train tickets', 'Cab share'],
    OTHER: ['Birthday gift pool', 'Returning the loan', 'Thanks for covering me'],
  }
  const friends = ['neha', 'rahul', 'priya']
  for (let d = 3; d < days; d += 4 + Math.floor(rnd() * 4)) {
    const f = pick(friends)
    const cat = pick(['FOOD', 'FOOD', 'ENTERTAINMENT', 'TRAVEL', 'OTHER'])
    const incoming = rnd() < 0.45
    add({
      type: 'TRANSFER', from: incoming ? f : 'ayush', to: incoming ? 'ayush' : f,
      amount: between(200, 2400, 10), category: cat, note: pick(friendNotes[cat]), when: at(d, pick([12, 17, 22])),
    })
  }

  // Friends paying each other (gives the admin chart some volume).
  for (let d = 1; d <= days; d += 1 + Math.floor(rnd() * 2)) {
    const [a, b] = pick([['neha', 'priya'], ['priya', 'rahul'], ['rahul', 'neha'], ['neha', 'spice'], ['priya', 'mart']])
    add({ type: 'TRANSFER', from: a, to: b, amount: between(150, 1800, 10), category: pick(['FOOD', 'SHOPPING', 'OTHER']), note: pick(['Split', 'Snacks', 'Shared cab', 'Gift']), when: at(d, 16) })
  }

  // Two withdrawals to bank.
  add({ type: 'WITHDRAWAL', from: 'ayush', amount: 5000, when: at(Math.round(days * 0.35), 11) })
  add({ type: 'WITHDRAWAL', from: 'ayush', amount: 3000, when: at(Math.round(days * 0.75), 11) })

  // A double charge at the restaurant, reversed by the admin the next day.
  const dupDay = Math.round(days * 0.55)
  add({ type: 'TRANSFER', from: 'ayush', to: 'spice', amount: 540, category: 'FOOD', note: 'Party order #4471', when: at(dupDay, 20, 5) })
  add({ type: 'TRANSFER', from: 'ayush', to: 'spice', amount: 540, category: 'FOOD', note: 'Party order #4471 (charged twice)', when: at(dupDay, 20, 7), tag: 'dup' })
  add({ type: 'REVERSE', tag: 'dup', reason: 'Duplicate payment for the same order', when: at(dupDay + 1, 11, 40) })

  // Money requests that were paid.
  add({ type: 'REQUEST_PAID', requester: 'neha', payer: 'ayush', amount: 650, note: 'Concert tickets', when: at(Math.round(days * 0.3), 15) })
  add({ type: 'REQUEST_PAID', requester: 'ayush', payer: 'rahul', amount: 1200, note: 'Your share of the Goa hotel', when: at(Math.round(days * 0.6), 18) })

  // A few things today so the dashboard feels alive.
  const todayOffset = days
  const nowHour = now.getHours()
  if (nowHour >= 1) {
    const h = Math.max(0, nowHour - 1)
    add({ type: 'TRANSFER', from: 'ayush', to: 'spice', amount: 240, category: 'FOOD', note: 'Morning chai and poha', when: at(todayOffset, Math.min(h, 9), 5) })
  }

  events.sort((a, b) => a.when - b.when)

  // ---- play the events, keeping balances consistent ----
  const transactions = []
  const requests = []
  let txnId = 1
  let reqId = 1
  const post = ({ type, from, to, amount, note = null, category = null, method, when, status = 'SUCCESS' }) => {
    const fromU = from ? U[from] : null
    const toU = to ? U[to] : null
    if (fromU) fromU.wallet.balance = round2(fromU.wallet.balance - amount)
    if (toU) toU.wallet.balance = round2(toU.wallet.balance + amount)
    const t = {
      id: txnId++,
      reference: makeReference(when, rnd),
      type,
      amount: round2(amount),
      status,
      note,
      category,
      method: method || (type === 'TRANSFER' || type === 'REVERSAL' ? 'WALLET' : type === 'WITHDRAWAL' ? 'BANK' : 'UPI'),
      fromUserId: fromU ? fromU.id : null,
      toUserId: toU ? toU.id : null,
      fromBalanceAfter: fromU ? fromU.wallet.balance : null,
      toBalanceAfter: toU ? toU.wallet.balance : null,
      createdAt: when.toISOString(),
      reversalReason: null,
      reversedReference: null,
    }
    transactions.push(t)
    lastTime = when.getTime()
    return t
  }

  let lastTime = 0
  const topUpIfNeeded = (key, amount, when) => {
    const u = U[key]
    if (u.wallet.balance - amount < 500) {
      const need = Math.ceil((amount + 2000 - u.wallet.balance) / 1000) * 1000
      const t = Math.max(lastTime + 1000, when.getTime() - 30000)
      post({ type: 'TOPUP', to: key, amount: need, method: 'UPI', when: new Date(Math.min(t, when.getTime() - 1)) })
    }
  }
  const tagged = {}

  for (const e of events) {
    if (e.type === 'TOPUP') {
      post(e)
    } else if (e.type === 'WITHDRAWAL') {
      topUpIfNeeded(e.from, e.amount, e.when)
      post(e)
    } else if (e.type === 'TRANSFER') {
      topUpIfNeeded(e.from, e.amount, e.when)
      const t = post(e)
      if (e.tag) tagged[e.tag] = t
    } else if (e.type === 'REVERSE') {
      const orig = tagged[e.tag]
      const from = users.find((u) => u.id === orig.toUserId).key
      const to = users.find((u) => u.id === orig.fromUserId).key
      const r = post({ type: 'REVERSAL', from, to, amount: orig.amount, note: `Reversal of ${orig.reference}: ${e.reason}`, when: e.when })
      orig.status = 'REVERSED'
      orig.reversalReason = e.reason
      r.reversedReference = orig.reference
    } else if (e.type === 'REQUEST_PAID') {
      topUpIfNeeded(e.payer, e.amount, e.when)
      const created = new Date(e.when.getTime() - 5 * 3600000)
      const t = post({ type: 'TRANSFER', from: e.payer, to: e.requester, amount: e.amount, note: e.note, category: 'OTHER', when: e.when })
      requests.push({ id: reqId++, amount: e.amount, note: e.note, status: 'PAID', requesterId: U[e.requester].id, payerId: U[e.payer].id, createdAt: created.toISOString(), transactionReference: t.reference })
    }
  }

  // Open, declined and cancelled requests.
  const ago = (h) => new Date(now.getTime() - h * 3600000).toISOString()
  requests.push(
    { id: reqId++, amount: 450, note: 'Dinner at Saravana Bhavan', status: 'PENDING', requesterId: U.neha.id, payerId: U.ayush.id, createdAt: ago(5), transactionReference: null },
    { id: reqId++, amount: 1500, note: 'Cricket match tickets', status: 'PENDING', requesterId: U.priya.id, payerId: U.ayush.id, createdAt: ago(30), transactionReference: null },
    { id: reqId++, amount: 800, note: 'Cab share from the airport', status: 'PENDING', requesterId: U.ayush.id, payerId: U.rahul.id, createdAt: ago(20), transactionReference: null },
    { id: reqId++, amount: 300, note: 'Chai sutta bill', status: 'DECLINED', requesterId: U.rahul.id, payerId: U.ayush.id, createdAt: ago(24 * 9), transactionReference: null },
    { id: reqId++, amount: 2000, note: 'Weekend trip advance', status: 'CANCELLED', requesterId: U.ayush.id, payerId: U.priya.id, createdAt: ago(24 * 14), transactionReference: null },
  )

  const contacts = [
    { id: 1, ownerId: U.ayush.id, userId: U.neha.id, nickname: 'Neha', createdAt: start.toISOString() },
    { id: 2, ownerId: U.ayush.id, userId: U.rahul.id, nickname: 'Rahul (college)', createdAt: start.toISOString() },
    { id: 3, ownerId: U.ayush.id, userId: U.priya.id, nickname: 'Priya', createdAt: start.toISOString() },
    { id: 4, ownerId: U.ayush.id, userId: U.mehta.id, nickname: 'Landlord', createdAt: start.toISOString() },
  ]

  for (const u of users) delete u.key
  return {
    version: 1,
    users,
    transactions,
    requests,
    contacts,
    sessions: {},
    idempotency: {},
    nextIds: { user: users.length + 1, txn: txnId, request: reqId, contact: contacts.length + 1 },
  }
}

export function round2(n) {
  return Math.round(n * 100) / 100
}
