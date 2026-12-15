# PayLite: Windows laptop pe chalane ki guide

Step by step chalo. PostgreSQL ya Docker ke bina bhi poora project chal jata hai.

## 1. Zaroori software (ek baar)

1. **Java 21 (JDK)**: adoptium.net pe jao, "Temurin 21 (LTS)" Windows installer (.msi) download karo. Install karte waqt **"Set JAVA_HOME"** aur **"Add to PATH"** dono on rakhna.
2. **Node.js (LTS)**: nodejs.org se. Pehle ke projects ke liye ho chuka hai to chhod do.

Maven alag se install nahi karna. Project ke andar `mvnw.cmd` hai, wo pehli baar khud Maven download kar leta hai.

Nayi PowerShell window kholo aur check karo:

```powershell
java -version
node --version
```

`java -version` mein 21 dikhna chahiye.

## 2. Project folder laptop pe lao

`paylite` folder ko laptop pe copy karo, jaise `C:\Projects\paylite`.

## 3. Backend (Spring Boot) chalao

```powershell
cd C:\Projects\paylite\backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=h2,demo"
```

Pehli baar 3-5 minute lagenge (Maven aur libraries download hoti hain). Jab ye line dikhe tab ready hai:

`Demo data loaded: 10 users, 140 transactions`

`h2` ka matlab: database memory mein hai, PostgreSQL ki zaroorat nahi. App band karoge to data reset ho jayega aur agli baar phir se sample data aa jayega.

Browser mein **http://localhost:8080/swagger-ui.html** kholo. Saari APIs yahan dikhengi aur yahin se try kar sakte ho (upar **Authorize** mein login wala token daalna).

Ye PowerShell window khuli rehne do.

## 4. Frontend (React) chalao

Nayi PowerShell window kholo:

```powershell
cd C:\Projects\paylite\frontend
npm install
npm run dev
```

**http://localhost:5173** kholo.

| Login | Password | PIN |
|---|---|---|
| ayush@paylite.dev | Demo@1234 | 1234 |
| neha@paylite.dev (rahul, priya bhi) | Demo@1234 | 1234 |
| admin@paylite.dev | Admin@1234 | |

Try karo:
- **Send**: Neha ko ₹200 bhejo, PIN 1234. Galat PIN 3 baar daaloge to PIN 15 minute ke liye lock ho jayega.
- **Requests**: Priya ki pending request pay karo, ya kisi se paise maango.
- **History**: search aur filters, kisi bhi payment pe click karke receipt.
- **Statements**: mahina chuno, CSV download karo.
- Admin se login karo: users, wallet freeze/unfreeze, aur kisi galat payment ko reverse karna.
- Upar chaand/suraj wale button se dark aur light mode.

## 5. Tests chalao

```powershell
cd C:\Projects\paylite\backend
.\mvnw.cmd test
```

Last mein `Tests run: 51, Failures: 0` aana chahiye.

```powershell
cd C:\Projects\paylite\frontend
npm test
```

Yahan 40 tests pass hone chahiye.

## 6. (Optional) PostgreSQL ke saath

Interview mein "PostgreSQL use kiya" bologe to ek baar real Postgres pe chala ke dekh lena.

1. postgresql.org/download/windows se PostgreSQL 16 install karo. Install ke time jo password doge wo yaad rakhna.
2. pgAdmin kholo, `paylite` naam ka database banao.
3. Backend aise chalao (apna password daalo):

```powershell
cd C:\Projects\paylite\backend
$env:DATABASE_PASSWORD="tumhara_password"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=demo"
```

Tables Flyway khud banata hai. Data ab app band karne pe bhi rehta hai.

Docker Desktop hai to ek hi command se sab (Postgres + app) chal jata hai:

```powershell
cd C:\Projects\paylite
docker compose up --build
```

Phir **http://localhost:8080** kholo (yahan frontend bhi isi port pe hai).

## 7. Common problems

- **`java` not recognized**: JDK install ke baad PowerShell band karke nayi kholo. Phir bhi na chale to JDK dobara install karo aur "Add to PATH" on rakhna.
- **Port 8080 already in use**: koi purana backend chal raha hai. Us window mein Ctrl+C dabao, ya `"-Dspring-boot.run.arguments=--server.port=8081"` laga ke chalao (tab frontend ke `vite.config.js` mein bhi 8080 ko 8081 karna padega).
- **Frontend pe "Can't reach PayLite" ya "Something went wrong" aaye**: backend wali window check karo, wo chal rahi honi chahiye aur usme `Demo data loaded` aa chuka ho.
- **`npm install` mein error**: Node LTS version install karo aur dobara try karo.

## 8. Resume ke liye points

**PayLite: Digital Wallet & Payments Platform** | Java, Spring Boot, Spring Security, JWT, PostgreSQL, React

- Built a wallet and payments backend with Spring Boot 3 and PostgreSQL supporting sign-up, add money, peer-to-peer transfers, money requests, monthly statements and an admin console, with 25+ REST APIs documented in Swagger.
- Made transfers safe under concurrency with pessimistic row locks taken in a fixed order and idempotency keys, verified by tests that fire 20 simultaneous payments and confirm no money is created or lost.
- Secured the API with Spring Security and stateless JWT auth, BCrypt hashing, a separate transaction PIN with lockout after 3 wrong tries, login rate limiting and role-based admin access.
- Enforced per-transaction, daily and balance limits, managed the schema with Flyway, and wrote 51 integration and unit tests (JUnit 5, MockMvc) that run on H2 and PostgreSQL.
- Built a React frontend with dark and light themes, a dashboard with charts, filtered history, receipts and CSV statement export.

## 9. Interview mein ye samjhana aana chahiye

- **Do log ek saath paise bheje to kya hota hai?** Dono wallets ki rows `SELECT ... FOR UPDATE` se lock hoti hain, hamesha chhoti id pehle. Isse overspend nahi hota aur deadlock bhi nahi (`WalletService.move`, `lockPair`).
- **Idempotency key kya hai?** Client har payment ke saath ek unique key bhejta hai. Wahi key dobara aaye to naya payment nahi banta, purana receipt wapas milta hai. Database mein `(initiated_by, idempotency_key)` unique hai.
- **PIN check transaction ke bahar kyun?** Galat PIN ka count save hona chahiye, chahe payment fail ho. Isliye PIN apni alag transaction mein check hota hai, phir paisa move hota hai.
- **JWT kaise kaam karta hai?** Login pe server ek signed token deta hai (user id + role). Har request mein `Authorization: Bearer` header mein aata hai, `JwtAuthFilter` usko verify karta hai. Server pe session nahi rehta.
- **Reversal ek se zyada baar kyun nahi ho sakta?** Original transaction ki row bhi lock hoti hai aur uska status REVERSED ho jata hai. Test mein 4 admin ek saath reverse karte hain, sirf ek chalta hai.

Ye sab code mein khud padh lena. Interview mein jo bhi bolo wo tumhe khud samajh aana chahiye.
