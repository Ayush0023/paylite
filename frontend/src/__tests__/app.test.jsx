import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { call, loginToken, money, renderApp, signIn, typePin } from './helpers.jsx'
import { _demoState } from '../demo/server.js'
import { tokenStore } from '../lib/api.js'

const T = { timeout: 3000 }
const walletBalance = (token) => call('GET', '/api/wallet', { token }).data.balance

describe('login and access', () => {
  it('logs in with the demo account and shows the balance', async () => {
    const { user } = renderApp('/login')
    expect(screen.getByText('demo@paylite.dev / Demo@1234 · PIN 1234')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use demo account' }))
    const bal = await screen.findByTestId('balance', {}, T)
    const expected = walletBalance(loginToken())
    expect(bal).toHaveTextContent(money(expected))
    expect(tokenStore.get()).toMatch(/^demo\./)
    expect(screen.getByRole('heading', { name: 'Demo' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Recent activity' })).toBeInTheDocument()
  })

  it('shows a friendly message and field errors for bad logins', async () => {
    const { user } = renderApp('/login')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(screen.getByText('Enter your email or phone number')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Email or phone'), '9876543210')
    await user.type(screen.getByLabelText('Password'), 'wrong-pass1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email/phone or password')
  })

  it('sends signed-out visitors to login, and a 401 clears the token', async () => {
    const first = renderApp('/transactions')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    first.unmount()
    tokenStore.set('demo.1.expired')
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Welcome back' }, T)).toBeInTheDocument()
    expect(tokenStore.get()).toBeNull()
  })

  it('registers a new account that starts at ₹0', async () => {
    const { user } = renderApp('/register')
    await user.type(screen.getByLabelText('Full name'), 'Kavya Iyer')
    await user.type(screen.getByLabelText('Email'), 'kavya@example.com')
    await user.type(screen.getByLabelText('Mobile number'), '9123456780')
    await user.type(screen.getByLabelText('Password'), 'Kavya2026')
    expect(screen.getByText(/Password strength/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('4-digit PIN'), '4321')
    await user.type(screen.getByLabelText('Confirm PIN'), '4320')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText("PINs don't match")).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Confirm PIN'))
    await user.type(screen.getByLabelText('Confirm PIN'), '4321')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByTestId('balance', {}, T)).toHaveTextContent('₹0.00')
    expect(screen.getByText('kavya@paylite')).toBeInTheDocument()
  })

  it('hides Admin from regular users and blocks the page', async () => {
    signIn()
    renderApp('/admin')
    expect(await screen.findByText('Admins only')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('shows Admin to the admin', async () => {
    signIn('admin@paylite.dev', 'Admin@1234')
    renderApp('/admin')
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument()
    const users = _demoState().users.filter((u) => u.role === 'USER').length
    expect(await screen.findByTestId('admin-users', {}, T)).toHaveTextContent(String(users))
    expect(screen.getByRole('heading', { name: 'Volume, last 7 days' })).toBeInTheDocument()
  })
})

describe('sending money', () => {
  it('looks up a person, reviews, asks for the PIN and shows success; balance drops', async () => {
    const token = signIn()
    const before = walletBalance(token)
    const { user } = renderApp('/send')
    await user.type(await screen.findByLabelText('Send to'), 'neha')
    await user.click(await screen.findByRole('button', { name: /Neha Kapoor/ }, T))
    await user.type(screen.getByLabelText('Amount'), '250')
    await user.click(screen.getByRole('button', { name: '₹500' }))
    await user.type(screen.getByLabelText(/Note/), 'Movie night')
    await user.selectOptions(screen.getByLabelText('Category'), 'ENTERTAINMENT')
    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByText('Movie night')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay ₹500.00' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Pay ₹500.00 to Neha Kapoor')).toBeInTheDocument()
    await typePin(user, '1234')
    expect(await screen.findByRole('heading', { name: 'Money sent' }, T)).toBeInTheDocument()
    expect(screen.getByText(/^PL\d{6}[A-Z0-9]{6}$/)).toBeInTheDocument()
    expect(walletBalance(token)).toBeCloseTo(before - 500, 2)
    const last = call('GET', '/api/transactions?size=1', { token }).data.content[0]
    expect(last).toMatchObject({ amount: 500, note: 'Movie night', category: 'ENTERTAINMENT', direction: 'OUT' })
  })

  it('accepts the PIN from the keyboard too', async () => {
    const token = signIn()
    const before = walletBalance(token)
    const { user } = renderApp('/send?to=rahul%40paylite')
    expect(await screen.findByText('rahul@paylite · ******2345', {}, T)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount'), '75')
    await user.click(screen.getByRole('button', { name: 'Review' }))
    await user.click(screen.getByRole('button', { name: 'Pay ₹75.00' }))
    await screen.findByRole('dialog')
    await user.keyboard('1234')
    expect(await screen.findByRole('heading', { name: 'Money sent' }, T)).toBeInTheDocument()
    expect(walletBalance(token)).toBeCloseTo(before - 75, 2)
  })

  it('locks after 3 wrong PINs', async () => {
    const token = signIn()
    const before = walletBalance(token)
    const { user } = renderApp('/send?to=priya%40paylite')
    await screen.findByText('Priya Sharma', {}, T)
    await user.type(screen.getByLabelText('Amount'), '100')
    await user.click(screen.getByRole('button', { name: 'Review' }))
    await user.click(screen.getByRole('button', { name: 'Pay ₹100.00' }))
    await typePin(user, '9999')
    expect(await within(screen.getByRole('dialog')).findByText('Wrong PIN. 2 tries left')).toBeInTheDocument()
    await typePin(user, '8888')
    expect(await within(screen.getByRole('dialog')).findByText('Wrong PIN. 1 try left')).toBeInTheDocument()
    await typePin(user, '7777')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent('Too many wrong PINs. Try again in 15 minutes')
    expect(walletBalance(token)).toBe(before)
  })

  it('says "Not enough balance" when the amount is more than the wallet holds', async () => {
    const token = signIn()
    // Leave only ₹50 in the wallet.
    const bal = walletBalance(token)
    call('POST', '/api/wallet/withdraw', { token, body: { amount: Math.round((bal - 50) * 100) / 100, pin: '1234' } })
    const { user } = renderApp('/send?to=neha%40paylite')
    await screen.findByText('Neha Kapoor', {}, T)
    await user.type(screen.getByLabelText('Amount'), '100')
    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByText('Not enough balance')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
  })

  it('a frozen wallet cannot send', async () => {
    const admin = loginToken('admin@paylite.dev', 'Admin@1234')
    const demoId = _demoState().users.find((u) => u.email === 'demo@paylite.dev').id
    call('POST', `/api/admin/users/${demoId}/freeze`, { token: admin })
    signIn()
    renderApp('/send')
    expect(await screen.findByText(/Your wallet is frozen, so you can't send money/, {}, T)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled()
  })
})

describe('wallet pages', () => {
  it('adds money (simulated) and shows the success state', async () => {
    const token = signIn()
    const before = walletBalance(token)
    const { user } = renderApp('/add-money')
    expect(await screen.findByText(/Simulated, no real money moves/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '₹5,000' }))
    await user.click(screen.getByLabelText(/Net banking/))
    await user.click(screen.getByRole('button', { name: 'Add ₹5,000.00' }))
    expect(await screen.findByRole('heading', { name: 'Money added' }, T)).toBeInTheDocument()
    expect(walletBalance(token)).toBeCloseTo(before + 5000, 2)
    const t = call('GET', '/api/transactions?type=TOPUP&size=1', { token }).data.content[0]
    expect(t.method).toBe('NETBANKING')
  })

  it('searches and filters transactions, and opens the detail drawer', async () => {
    signIn()
    const { user } = renderApp('/transactions')
    await screen.findAllByRole('button', { name: /Neha Kapoor|Spice Route|Added money|Raj Mehta|Urja|Nukkad|Safar|Rahul|Priya/ }, T)
    await user.type(screen.getByLabelText('Search transactions'), 'rent for')
    await waitFor(() => {
      const rows = screen.getAllByRole('button', { name: /Raj Mehta/ })
      expect(rows.length).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: /Spice Route Kitchen/ })).not.toBeInTheDocument()
    }, T)
    await user.clear(screen.getByLabelText('Search transactions'))
    await user.click(screen.getByRole('button', { name: /Filters/ }))
    await user.selectOptions(screen.getByLabelText('Type'), 'TOPUP')
    await waitFor(() => {
      const list = screen.getByRole('region', { name: 'Transaction list' })
      const rows = within(list).getAllByRole('button', { name: /Added money/ })
      expect(rows.length).toBeGreaterThan(3)
      expect(within(list).queryByRole('button', { name: /Raj Mehta/ })).not.toBeInTheDocument()
    }, T)
    await user.click(screen.getByRole('button', { name: 'Out' }))
    expect(await screen.findByText('No transactions match', {}, T)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'In' }))
    const list = screen.getByRole('region', { name: 'Transaction list' })
    const first = (await within(list).findAllByRole('button', { name: /Added money/ }, T))[0]
    await user.click(first)
    const drawer = await screen.findByRole('dialog', { name: 'Transaction details' })
    expect(within(drawer).getByText('Reference')).toBeInTheDocument()
    expect(within(drawer).getByText('Balance after')).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: /Copy PL/ })).toBeInTheDocument()
  })

  it('shows a statement whose numbers add up and downloads it as CSV', async () => {
    const token = signIn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { user } = renderApp('/statements')
    const months = await screen.findByLabelText('Month', {}, T)
    const prev = months.options[1].value
    await user.selectOptions(months, prev)
    const s = call('GET', `/api/statements?month=${prev}`, { token }).data
    expect(await screen.findByTestId('stmt-opening-balance', {}, T)).toHaveTextContent(money(s.openingBalance))
    await waitFor(() => expect(screen.getByTestId('stmt-closing-balance')).toHaveTextContent(money(s.closingBalance)))
    expect(screen.getByTestId('stmt-money-in')).toHaveTextContent(money(s.totalIn))
    expect(screen.getByTestId('stmt-money-out')).toHaveTextContent(money(s.totalOut))
    expect(Math.round((s.openingBalance + s.totalIn - s.totalOut) * 100)).toBe(Math.round(s.closingBalance * 100))
    expect(screen.getByText(`${s.count} transactions`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download CSV' }))
    await waitFor(() => expect(clickSpy).toHaveBeenCalled())
    expect(await screen.findByText(/downloaded/)).toBeInTheDocument()
    clickSpy.mockRestore()
  })
})

describe('requests and contacts', () => {
  it('pays an incoming request with the PIN and declines another', async () => {
    const token = signIn()
    const before = walletBalance(token)
    const { user } = renderApp('/requests')
    const nehaRow = (await screen.findByText(/Dinner at Saravana Bhavan/, {}, T)).closest('li')
    expect(within(nehaRow).getByText('Neha Kapoor requested')).toBeInTheDocument()
    await user.click(within(nehaRow).getByRole('button', { name: 'Pay' }))
    await typePin(user, '1234')
    expect(await screen.findByText('Paid ₹450.00 to Neha Kapoor', {}, T)).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByText(/Dinner at Saravana Bhavan/).closest('li')).getByText('Paid')).toBeInTheDocument())
    expect(walletBalance(token)).toBeCloseTo(before - 450, 2)

    const priyaRow = screen.getByText(/Cricket match tickets/).closest('li')
    await user.click(within(priyaRow).getByRole('button', { name: 'Decline' }))
    const confirm = await screen.findByRole('dialog', { name: 'Decline this request?' })
    await user.click(within(confirm).getByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(within(screen.getByText(/Cricket match tickets/).closest('li')).getByText('Declined')).toBeInTheDocument(), T)
  })

  it('creates a request and can cancel it', async () => {
    signIn()
    const { user } = renderApp('/requests?new=1')
    const dialog = await screen.findByRole('dialog', { name: 'Request money' })
    await user.type(within(dialog).getByLabelText('Ask from'), 'priya')
    await user.click(await within(dialog).findByRole('button', { name: /Priya Sharma/ }, T))
    await user.type(within(dialog).getByLabelText('Amount'), '640')
    await user.type(within(dialog).getByLabelText(/Note/), 'Concert tickets')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Requested ₹640.00 from Priya Sharma', {}, T)).toBeInTheDocument()
    const row = (await screen.findByText(/Concert tickets/, {}, T)).closest('li')
    await user.click(within(row).getByRole('button', { name: 'Cancel request' }))
    const confirm = await screen.findByRole('dialog', { name: 'Cancel this request?' })
    await user.click(within(confirm).getByRole('button', { name: 'Cancel request' }))
    await waitFor(() => expect(within(screen.getByText(/Concert tickets/).closest('li')).getByText('Cancelled')).toBeInTheDocument(), T)
  })

  it('adds and removes a contact (with a confirm dialog)', async () => {
    const token = signIn()
    call('DELETE', `/api/contacts/${call('GET', '/api/contacts', { token }).data.find((c) => c.user.fullName === 'Priya Sharma').id}`, { token })
    const { user } = renderApp('/contacts')
    await screen.findByText('Neha', {}, T)
    await user.type(screen.getByLabelText('Email, phone or handle'), 'priya@paylite.dev')
    await user.type(screen.getByLabelText(/Nickname/), 'Priya (office)')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('Priya (office)', {}, T)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Email, phone or handle'), 'nobody@nowhere.in')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('No PayLite user with that email, phone or handle')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Priya (office)' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove contact?' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByText('Priya (office)')).not.toBeInTheDocument())
  })
})

describe('admin and preferences', () => {
  it('admin freezes a wallet after confirming, which blocks that user from sending', async () => {
    signIn('admin@paylite.dev', 'Admin@1234')
    const { user } = renderApp('/admin')
    await user.click(await screen.findByRole('button', { name: 'Freeze Demo User' }, T))
    const dialog = await screen.findByRole('dialog', { name: "Freeze Demo User's wallet?" })
    await user.click(within(dialog).getByRole('button', { name: 'Freeze wallet' }))
    expect(await screen.findByRole('button', { name: 'Unfreeze Demo User' }, T)).toBeInTheDocument()
    const demoUser = loginToken()
    const res = call('POST', '/api/transfers', { token: demoUser, body: { recipient: 'neha@paylite', amount: 10, pin: '1234' }, allowError: true })
    expect(res.data.code).toBe('WALLET_FROZEN')
    await waitFor(() => expect(screen.getByTestId('admin-frozen-wallets')).toHaveTextContent('1'), T)
  })

  it('admin reverses a transfer with a reason', async () => {
    const demoUser = loginToken()
    const t = call('POST', '/api/transfers', { token: demoUser, body: { recipient: 'neha@paylite', amount: 321, pin: '1234', note: 'Oops wrong person' } }).data
    signIn('admin@paylite.dev', 'Admin@1234')
    const { user } = renderApp('/admin')
    await user.click(await screen.findByRole('tab', { name: 'Transactions' }))
    await user.click(await screen.findByRole('button', { name: `Reverse ${t.reference}` }, T))
    const dialog = await screen.findByRole('dialog', { name: 'Reverse this transfer?' })
    await user.click(within(dialog).getByRole('button', { name: 'Reverse transfer' }))
    expect(within(dialog).getByText(/Give a short reason/)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), 'Sent to the wrong person')
    await user.click(within(dialog).getByRole('button', { name: 'Reverse transfer' }))
    expect(await screen.findByText(`${t.reference} reversed`, {}, T)).toBeInTheDocument()
    expect(call('GET', `/api/transactions/${t.reference}`, { token: demoUser }).data.status).toBe('REVERSED')
  })

  it('theme toggle switches mode and remembers it', async () => {
    signIn()
    const { user, unmount } = renderApp('/')
    const toggle = await screen.findByRole('button', { name: /Switch to (dark|light) mode/ })
    const next = toggle.getAttribute('aria-label').includes('dark') ? 'dark' : 'light'
    await user.click(toggle)
    expect(document.documentElement.dataset.theme).toBe(next)
    expect(localStorage.getItem('paylite.theme')).toBe(next)
    unmount()
    document.documentElement.removeAttribute('data-theme')
    renderApp('/profile')
    await screen.findByRole('heading', { name: 'Profile' }, T)
    expect(document.documentElement.dataset.theme).toBe(next)
    expect(screen.getByRole('radio', { name: next === 'dark' ? 'Dark' : 'Light' })).toHaveAttribute('aria-checked', 'true')
  })

  it('changes the PIN only with the right password, then the new PIN works', async () => {
    const token = signIn()
    const { user } = renderApp('/profile')
    await screen.findByRole('heading', { name: 'Change PIN' }, T)
    await user.type(screen.getByLabelText('Account password'), 'nope12345')
    await user.type(screen.getByLabelText('New PIN'), '5678')
    await user.type(screen.getByLabelText('Confirm PIN'), '5678')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))
    expect(await screen.findByText('Password is wrong', {}, T)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Account password'))
    await user.type(screen.getByLabelText('Account password'), 'Demo@1234')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))
    expect(await screen.findByText('PIN changed', {}, T)).toBeInTheDocument()
    const res = call('POST', '/api/wallet/withdraw', { token, body: { amount: 10, pin: '5678' } })
    expect(res.status).toBe(201)
    // Still logged in: a wrong password on a form is not a dead session.
    expect(tokenStore.get()).toBe(token)
  })
})
