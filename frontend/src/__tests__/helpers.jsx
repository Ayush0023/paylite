import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router-dom'
import App, { routes } from '../App.jsx'
import { handleDemoRequest } from '../demo/server.js'
import { tokenStore } from '../lib/api.js'

/** Calls the demo API directly (no UI). Throws if the status is not 2xx unless `allowError`. */
export function call(method, path, { body, token, headers = {}, allowError = false } = {}) {
  const h = { ...headers }
  if (token) h.Authorization = `Bearer ${token}`
  const res = handleDemoRequest(method, path, { body, headers: h })
  if (!allowError && (res.status < 200 || res.status >= 300)) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(res.data)}`)
  return res
}

export function loginToken(identifier = 'ayush@paylite.dev', password = 'Demo@1234') {
  return call('POST', '/api/auth/login', { body: { identifier, password } }).data.token
}

/** Signs in through the API and stores the token, as if the user had logged in earlier. */
export function signIn(identifier, password) {
  const token = loginToken(identifier, password)
  tokenStore.set(token)
  return token
}

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path], future: { v7_relativeSplatPath: true } })
  const user = userEvent.setup()
  const utils = render(<App router={router} />)
  return { ...utils, user, router }
}

/** Type a PIN on the on-screen pad. */
export async function typePin(user, pin) {
  for (const d of pin) {
    await user.click(screen.getByRole('button', { name: `Digit ${d}` }))
  }
}

export const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(n)
