# PayLite

**Live demo:** https://paylite-vube.onrender.com  
Demo login: `ayush@paylite.dev` / `Demo@1234` (PIN `1234`)

A digital wallet and payments app, like a small Paytm or PhonePe wallet. People sign up, add money, send money to each other with a PIN, request money, and download monthly statements. An admin can freeze wallets and reverse a wrong payment.

Built with **Java 21, Spring Boot 3, Spring Security (JWT), Spring Data JPA, PostgreSQL, Flyway** and a **React 18** frontend. Money is simulated: there is no real payment gateway, so it costs nothing to run.

## What it shows

**Money safety**
- Every transfer runs in one database transaction. Both wallet rows are locked with `SELECT ... FOR UPDATE`, always in the same order, so two payments at the same moment can never overspend or deadlock.
- Idempotency keys: if the app sends the same payment twice (double click, retry on a slow network), the money moves once and both calls get the same receipt.
- A 4-digit transaction PIN, separate from the password. Three wrong PINs lock it for 15 minutes.
- Limits: ₹1 to ₹50,000 per payment, ₹1,00,000 sent per day, ₹2,00,000 maximum balance. Balances can never go below zero (checked in code and by a database constraint).
- Every transaction stores the balance after it on both sides, so statements and the audit trail always add up.

**For users**
- Sign up and log in with email or phone. JWT tokens, BCrypt passwords, login rate limiting.
- Home dashboard: balance, money in and out this month, a 6-month chart, spending by category, recent people.
- Add money (UPI, card or net banking, all simulated) and withdraw to bank.
- Send money by email, phone or handle (`neha@paylite`), with a note and a category.
- Request money from someone; they can pay or decline, and you can cancel.
- Saved contacts.
- History with search, type, direction, amount and date filters, and a receipt for every payment.
- Monthly statement with opening and closing balance, downloadable as CSV (safe to open in Excel).
- Profile: change name, password and PIN. Dark and light mode.

**For the admin**
- Stats: users, wallets, total money held, today's payments, a 7-day chart.
- Search users, freeze and unfreeze wallets.
- Search all transactions and reverse a wrong transfer, with a reason. A transfer can be reversed only once.

## Run it locally

You need Java 21 and Node 20+. PostgreSQL is optional.

```bash
# backend, without PostgreSQL (in-memory database with sample data)
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=h2,demo     # Windows: mvnw.cmd ...

# frontend, in a second terminal
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

| Login | Password | PIN |
|---|---|---|
| ayush@paylite.dev | Demo@1234 | 1234 |
| neha@paylite.dev, rahul@paylite.dev, priya@paylite.dev | Demo@1234 | 1234 |
| admin@paylite.dev (admin) | Admin@1234 | |

API docs (Swagger): http://localhost:8080/swagger-ui.html

### With PostgreSQL

Create a database called `paylite`, then:

```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=demo
```

It connects to `localhost:5432` as `postgres` / `postgres` by default. Change it with `DATABASE_URL`, `DATABASE_USER` and `DATABASE_PASSWORD` (see `backend/.env.example`). Flyway creates the tables. The `demo` profile adds sample data only when the database is empty.

### With Docker

```bash
docker compose up --build
```

Open http://localhost:8080. This runs PostgreSQL and one app container with the React build inside the Spring Boot jar.

## Deploy for free (Render + Neon)

One Render web service runs the API and the React app; the data lives in a free Neon PostgreSQL database.

1. **Neon:** create a project at neon.tech and copy its connection string (`postgresql://user:pass@host/db?sslmode=require&channel_binding=require`). Paste it exactly as Neon gives it; the app turns it into a JDBC URL itself. Prefer the direct (non-pooled) string.
2. **Render:** New → Web Service → connect the repo → Runtime **Docker** → Instance type **Free**.
   - Dockerfile path: `./Dockerfile` (repo root). Docker Command: **leave empty**.
   - Health Check Path: `/actuator/health`
3. **Environment variables:**

| Name | Value |
|---|---|
| `DATABASE_URL` | the Neon connection string |
| `JWT_SECRET` | a random string of 32+ characters (use Render's "Generate") |
| `SPRING_PROFILES_ACTIVE` | `demo` (optional: adds sample people and payments to an empty database) |

Render sets `PORT` itself and the app listens on it. Flyway creates the tables on start. Without Neon you can try it with `SPRING_PROFILES_ACTIVE=h2,demo` (in-memory database, wiped on every restart). The JVM is sized for the 512 MB free instance. Free services sleep when idle, so the first request after a while takes a minute or so.

## Tests

```bash
cd backend && ./mvnw test        # 51 tests
cd frontend && npm test          # 40 tests
```

The backend tests start the whole app and call it over HTTP. They cover sign-up and login, every payment rule, PIN lockout, idempotency, statements that add up, requests, contacts, admin actions, and the demo data (every wallet matches its history). The concurrency tests fire 20 payments at once from a wallet that can afford only 10, pay in both directions at once, and have two admins reverse the same payment at once, and check that no money is created or lost.

They run on H2 by default. To run them on PostgreSQL:

```bash
./mvnw test -Dspring.datasource.url=jdbc:postgresql://localhost:5432/paylite_test \
  -Dspring.datasource.username=postgres -Dspring.datasource.password=postgres
```

## API overview

Full details in [API.md](API.md). All endpoints are under `/api` and need `Authorization: Bearer <token>` except register and login.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login` |
| Profile | `GET/PUT /me`, `POST /me/password`, `POST /me/pin`, `GET /users/lookup?q=` |
| Wallet | `GET /wallet`, `POST /wallet/topup`, `POST /wallet/withdraw`, `POST /transfers` |
| History | `GET /dashboard`, `GET /transactions`, `GET /transactions/{ref}`, `GET /statements?month=`, `GET /statements/csv?month=` |
| Requests | `GET/POST /requests`, `POST /requests/{id}/pay`, `/decline`, `/cancel` |
| Contacts | `GET/POST /contacts`, `DELETE /contacts/{id}` |
| Admin | `GET /admin/stats`, `GET /admin/users`, `POST /admin/users/{id}/freeze`, `/unfreeze`, `GET /admin/transactions`, `POST /admin/transactions/{ref}/reverse` |

Errors always look like `{"status":400,"code":"INSUFFICIENT_FUNDS","message":"...","fieldErrors":{}}`.

## Project layout

```
backend/
  src/main/java/com/paylite/
    user/          sign-up, login, profile, PIN
    wallet/        balance, add money, withdraw, transfers, reversal (the locking lives here)
    transaction/   history, filters, statements, CSV, dashboard
    request/       money requests
    contact/       saved contacts
    admin/         admin stats, users, freeze, reversal
    security/      JWT, filters, rate limit
    demo/          sample data for the demo profile
  src/main/resources/db/migration/   Flyway SQL
  src/test/        51 tests
frontend/
  src/pages/       one file per screen
  src/lib/         API client, auth, theme
  src/demo/        in-browser fake API used by the preview build and the tests
design/            the three design options (Graphite Mint was picked)
```

## Preview build

`npm run build:demo` builds the frontend with an in-browser fake API, so it runs with no backend at all. The online preview uses this build.
