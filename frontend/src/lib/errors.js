// Turns API error codes into short, friendly messages for people.

const FRIENDLY = {
  VALIDATION_FAILED: 'Please check the highlighted fields',
  BAD_CREDENTIALS: 'Wrong email/phone or password',
  EMAIL_TAKEN: 'This email is already registered. Try logging in instead',
  PHONE_TAKEN: 'This phone number is already registered',
  NOT_FOUND: "We couldn't find that",
  INSUFFICIENT_FUNDS: 'Not enough balance',
  LIMIT_EXCEEDED: 'This goes over a wallet limit',
  WALLET_FROZEN: 'This wallet is frozen. Please contact support',
  INVALID_PIN: 'Wrong PIN. Please try again',
  PIN_LOCKED: 'Too many wrong PINs. Try again in 15 minutes',
  SELF_TRANSFER: "You can't send money to yourself",
  INVALID_STATE: 'This was already handled. Refresh to see the latest',
  FORBIDDEN: "You don't have access to this",
  UNAUTHORIZED: 'Your session ended. Please log in again',
  TOO_MANY_REQUESTS: 'Too many attempts. Please wait a minute and try again',
  NETWORK: "Can't reach PayLite right now. Check your connection and try again",
}

// For these the server's own message carries useful detail (which limit, how many PIN tries are left, whose wallet).
const SERVER_DETAIL = new Set(['LIMIT_EXCEEDED', 'INVALID_PIN', 'WALLET_FROZEN', 'NOT_FOUND', 'INVALID_STATE', 'BAD_CREDENTIALS', 'NETWORK'])

export function friendlyError(err) {
  if (!err) return 'Something went wrong'
  const code = err.code
  if (code && SERVER_DETAIL.has(code) && err.message && !/^Request failed/.test(err.message)) return err.message
  if (code && FRIENDLY[code]) return FRIENDLY[code]
  return err.message || 'Something went wrong. Please try again'
}

/** "must be at least 1" -> "Must be at least 1". */
export function fieldMessage(msg) {
  if (!msg) return ''
  const s = Array.isArray(msg) ? msg[0] : String(msg)
  return s.charAt(0).toUpperCase() + s.slice(1)
}
