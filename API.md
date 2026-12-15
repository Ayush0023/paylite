# PayLite REST API

Base URL: `/api`. JSON in and out. Send `Authorization: Bearer <token>` on every call except register and login.
Money is in Indian rupees as numbers with 2 decimals (e.g. `1250.50`). Money is simulated: no real gateway.
Interactive docs when the backend runs: `/swagger-ui.html`.

## Errors
Every error is `{ "status": 400, "error": "Bad Request", "code": "INSUFFICIENT_FUNDS", "message": "Not enough balance", "fieldErrors": { "amount": "must be at least 1" } }`
(`fieldErrors` only for validation). Codes used: `VALIDATION_FAILED`, `BAD_CREDENTIALS`, `EMAIL_TAKEN`, `PHONE_TAKEN`, `NOT_FOUND`,
`INSUFFICIENT_FUNDS`, `LIMIT_EXCEEDED`, `WALLET_FROZEN`, `INVALID_PIN`, `PIN_LOCKED` (HTTP 423), `SELF_TRANSFER`,
`INVALID_STATE`, `FORBIDDEN` (403), `UNAUTHORIZED` (401), `TOO_MANY_REQUESTS` (429).

## Rules
- Per transaction: min ₹1, max ₹50,000 (top-up, transfer, withdraw, request).
- Daily outgoing limit (transfers + withdrawals + paid requests): ₹1,00,000.
- Wallet balance cap: ₹2,00,000 (a top-up or incoming transfer that would cross it is refused with `LIMIT_EXCEEDED`).
- Transfer, withdraw and paying a request need the 4-digit PIN. 3 wrong PINs lock the PIN for 15 minutes (`PIN_LOCKED`).
- A frozen wallet can't send, receive, top up or withdraw (`WALLET_FROZEN`).
- `Idempotency-Key` header (any string up to 64 chars) on top-up and transfer: repeating the same key returns the first result instead of moving money twice.

## Types
```
UserLite     { id, fullName, handle, maskedPhone }            handle like "ayush@paylite", maskedPhone like "******3210"
Wallet       { id, balance, currency: "INR", status: "ACTIVE"|"FROZEN", dailyLimit, spentToday, balanceCap }
User         { id, fullName, email, phone, handle, role: "USER"|"ADMIN", createdAt, wallet: Wallet }
AuthResponse { token, expiresAt, user: User }
Transaction  { id, reference, type: "TOPUP"|"TRANSFER"|"WITHDRAWAL"|"REVERSAL", direction: "IN"|"OUT",
               amount, status: "SUCCESS"|"REVERSED", note, category, method, counterparty: UserLite|null,
               balanceAfter, createdAt }
               direction and balanceAfter are from the signed-in user's side.
               category: "FOOD"|"SHOPPING"|"BILLS"|"RENT"|"TRAVEL"|"ENTERTAINMENT"|"OTHER" (transfers; null otherwise)
               method: "UPI"|"CARD"|"NETBANKING" for top-ups, "BANK" for withdrawals, "WALLET" for transfers
Page<T>      { content: T[], page, size, totalElements, totalPages }
MoneyRequest { id, amount, note, status: "PENDING"|"PAID"|"DECLINED"|"CANCELLED", requester: UserLite, payer: UserLite,
               createdAt, transactionReference|null }
Contact      { id, nickname, user: UserLite }
```

## Auth
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /api/auth/register | `{ fullName, email, phone (10 digits), password (8+ chars, a letter and a digit), pin (4 digits) }` | 201 AuthResponse |
| POST | /api/auth/login | `{ identifier (email or phone), password }` | AuthResponse |

## Profile
| GET | /api/me | | User |
| PUT | /api/me | `{ fullName }` | User |
| POST | /api/me/password | `{ currentPassword, newPassword }` | 204 |
| POST | /api/me/pin | `{ password, newPin }` | 204 |

## Wallet and payments
| GET | /api/wallet | | Wallet |
| POST | /api/wallet/topup | `{ amount, method }` | 201 Transaction |
| POST | /api/wallet/withdraw | `{ amount, pin }` | 201 Transaction |
| POST | /api/transfers | `{ recipient (email, phone or handle), amount, note?, category?, pin }` | 201 Transaction |
| GET | /api/users/lookup?q= | | UserLite[] (max 8, never yourself; matches name, email, phone, handle) |
| GET | /api/dashboard | | `{ balance, monthIn, monthOut, months: [{ month: "2026-07", in, out }] (last 6), categories: [{ category, amount }] (this month's spending), recent: Transaction[] (5), recentContacts: UserLite[] (up to 5) }` |

## Transactions and statements
| GET | /api/transactions?q=&type=&direction=&from=&to=&minAmount=&maxAmount=&page=0&size=20 | | Page<Transaction>, newest first. q matches reference, note and the other person's name or handle. from/to are dates (YYYY-MM-DD, inclusive). |
| GET | /api/transactions/{reference} | | Transaction |
| GET | /api/statements?month=2026-12 | | `{ month, openingBalance, closingBalance, totalIn, totalOut, count, transactions: Transaction[] }` (oldest first) |
| GET | /api/statements/csv?month=2026-12 | | text/csv file download |

## Money requests
| POST | /api/requests | `{ payer (email, phone or handle), amount, note? }` | 201 MoneyRequest |
| GET | /api/requests?box=incoming\|outgoing | | MoneyRequest[] newest first |
| POST | /api/requests/{id}/pay | `{ pin }` | MoneyRequest (payer only) |
| POST | /api/requests/{id}/decline | | MoneyRequest (payer only) |
| POST | /api/requests/{id}/cancel | | MoneyRequest (requester only) |

## Saved contacts
| GET | /api/contacts | | Contact[] |
| POST | /api/contacts | `{ identifier, nickname? }` | 201 Contact |
| DELETE | /api/contacts/{id} | | 204 |

## Admin (role ADMIN only, others get 403)
| GET | /api/admin/stats | | `{ users, activeWallets, frozenWallets, totalBalance, todayVolume, todayCount, days: [{ date, volume, count }] (last 7) }` |
| GET | /api/admin/users?q=&page=&size= | | Page<{ id, fullName, email, phone, handle, role, createdAt, balance, walletStatus }> |
| POST | /api/admin/users/{id}/freeze | | that user row |
| POST | /api/admin/users/{id}/unfreeze | | that user row |
| GET | /api/admin/transactions?q=&type=&status=&page=&size= | | Page<{ id, reference, type, amount, status, from: UserLite\|null, to: UserLite\|null, note, method, createdAt }> |
| POST | /api/admin/transactions/{reference}/reverse | `{ reason }` | that admin row; only a SUCCESS TRANSFER; money goes back to the sender, original becomes REVERSED and a REVERSAL transaction is added |

## Demo data (profile `demo`)
- ayush@paylite.dev / Demo@1234, PIN 1234 (main demo user, ~3 months of history)
- neha@paylite.dev, rahul@paylite.dev, priya@paylite.dev / Demo@1234, PIN 1234
- admin@paylite.dev / Admin@1234 (admin)
