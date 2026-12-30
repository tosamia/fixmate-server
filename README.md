# FixMate Server

Backend API for **FixMate** — Smart Device & Home Appliance Repair Service Platform.

[Live FixMate](https://fixmate-client-jet-zeta.vercel.app) | [API health](https://fixmate-server-pxy3.onrender.com/api/health) | [Client source](https://github.com/tosamia/fixmate-client) | [Server source](https://github.com/tosamia/fixmate-server)

## Public preview

[Browse repairs](https://fixmate-client-jet-zeta.vercel.app/services) | [About FixMate](https://fixmate-client-jet-zeta.vercel.app/about) | [Sign in](https://fixmate-client-jet-zeta.vercel.app/sign-in)

No account is needed to browse. Demo passwords are shared privately with authorized reviewers. Authenticated dashboard checks and an end-to-end Stripe sandbox transaction remain unverified.

## Features

- Customers browse approved repairs, request a service, track progress, cancel eligible requests and pay after completion.
- Technicians manage listings and availability, respond to assigned requests and record the final repair amount.
- Administrators manage users, review services and monitor bookings, transactions and revenue.
- Better Auth sessions protect role-specific dashboards. Stripe Checkout supports one-time test payments in USD.

## Local setup

Use Node.js 24 and npm. Run these commands from the repository root after cloning.

Copy `.env.example` to `.env`. Set a private development MongoDB URI, use database `fixmate`, and generate separate random values of at least 32 characters each for `BETTER_AUTH_SECRET` and `JWT_SECRET`. Leave both seed flags disabled for normal use. Omit optional keys until testing the corresponding integrations.

```sh
npm ci
npm run dev
```

Check [local health](http://localhost:5000/api/health). Run the [web client](https://github.com/tosamia/fixmate-client) on port 3000.

## Stack

- Node.js (>=20.9; developed on Node 24) + Express 5 + TypeScript 5.9 (**ESM / NodeNext**)
- MongoDB native driver (`7.10.1`, patched security release) — no Mongoose / duplicate models
- BetterAuth (`1.7.32`, pinned to match client) with `mongodbAdapter`
- `jsonwebtoken`, `stripe`, `zod`, `dotenv`, `cors`, `helmet`, `cookie-parser`
- `tsx` for development

> Why ESM? `better-auth@1.7.32` ships ESM-only (`.mjs`) exports, so the server compiles to native ES modules (`"type": "module"`, `moduleResolution: "NodeNext"`). All relative imports use `.js` extensions.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server with `tsx watch src/server.ts` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production server (`node dist/server.js`) |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run seed` | Idempotent demo seed from TypeScript source (`tsx src/scripts/seed.ts`) |
| `npm run seed:prod` | Idempotent demo seed from compiled `dist/scripts/seed.js` (run `npm run build` first) |

## Environment Variables

Copy `.env.example` to `.env` locally (never commit `.env`). All variables are validated at startup with Zod in `src/config/env.ts`.

| Variable | Required | Notes |
| --- | --- | --- |
| `PORT` | Default `5000` | HTTP listen port. Render injects its own `PORT`; do not set it manually there. |
| `HOST` | Default `0.0.0.0` | Listen address. Keep `0.0.0.0` on Render/containers so platform routing works. |
| `NODE_ENV` | Default `development` | `development` \| `test` \| `production` (set `production` on Render). |
| `MONGODB_URI` | Yes | `mongodb://` or `mongodb+srv://` URI (Atlas uses `mongodb+srv://`). |
| `DB_NAME` | Default `fixmate` | Database name; set `fixmate` on Atlas/Render. |
| `BETTER_AUTH_SECRET` | Yes (min 32 chars) | BetterAuth secret; generate a unique random value per environment. |
| `BETTER_AUTH_URL` | Default `http://localhost:5000` | Exact public API origin (scheme + host, no `/api`, no trailing slash). Normalized to origin at startup. |
| `JWT_SECRET` | Yes (min 32 chars) | JWT signing secret; must be a separate random value from `BETTER_AUTH_SECRET`. |
| `CLIENT_URL` | Default `http://localhost:3000` | Exact public client origin used for CORS and BetterAuth `trustedOrigins`. Normalized to origin at startup. |
| `IMGBB_API_KEY` | Optional | ImgBB upload key; without it image uploads return `503 IMGBB_NOT_CONFIGURED`. |
| `STRIPE_SECRET_KEY` | Optional at boot; required for Stripe Checkout | **Test mode only** (`sk_test_...`). Missing keys return `503 STRIPE_NOT_CONFIGURED`; live keys return `503 STRIPE_TEST_MODE_REQUIRED`. |
| `STRIPE_WEBHOOK_SECRET` | Optional at boot; required for webhook | Test-mode signing secret (`whsec_...`) for `POST /api/payments/webhook`. |

In HTTPS deployments (`BETTER_AUTH_URL=https://...`) BetterAuth sets the session cookie as `__Secure-better-auth.session_token` with `HttpOnly; Secure; SameSite=None; Path=/` so the Vercel frontend can send it on credentialed cross-origin API requests. Local HTTP keeps `SameSite=Lax` without `Secure`.

## Folder Structure

- `src/config/` — validated env config and lazy Stripe factory
- `src/auth/` — BetterAuth server instance with MongoDB adapter, `role` additional field, sign-up role guard
- `src/database/` — shared `MongoClient` lifecycle, health ping, `APP_COLLECTIONS` registry
- `src/modules/` — domain modules (`services`, `bookings`, `payments`, `users`) — business endpoints deferred to later phases
- `src/routes/` — API route aggregator mounted at `/api`, plus JWT issuance route
- `src/controllers/` — HTTP handlers (`health`, `auth`, `user`)
- `src/services/` — business services (`health`, `user`)
- `src/middlewares/` — auth (`requireAuth`, `requireSession`, `requireRole`), error handler, 404 handler, Zod request validator
- `src/utils/` — `ApiError`, response formatter, `asyncHandler`, JWT sign/verify helpers
- `src/types/` — shared domain types (+ Express `req.user` augmentation)
- `src/validation/` — reusable Zod schemas (common, user)
- `src/constants/` — confirmed roles, job status pipeline, payment rule

## Endpoints

### BetterAuth (mounted before `express.json()` at `/api/auth/{*splat}`)
- `POST /api/auth/sign-up/email` — register with `{ name, email, password, role? }`; role is limited to `customer` (default) or `technician`
- `POST /api/auth/sign-in/email` — sign in and set the session cookie
- `POST /api/auth/sign-out` — clear the session
- `GET /api/auth/get-session` — current BetterAuth session

### JWT
- `POST /api/auth/token` — requires a valid BetterAuth session cookie; returns `{ token, tokenType: "Bearer", expiresIn: "7d", user }`

### Protected API routes (cookie session OR `Authorization: Bearer <jwt>`)
- `GET /api/users/me` — any authenticated user
- `GET /api/users?page=&limit=&role=&search=` — admin only
- `PATCH /api/users/:id/role` — admin only, body `{ role: "customer" | "technician" | "admin" }` (admins cannot demote themselves)

### Public
- `GET /api/health` — returns `{ success: true, message, data: { status: "ok", database: "connected" | "disconnected", ... } }`
- Unknown routes return standardized JSON `404`.

Auth errors: `401 UNAUTHORIZED` (missing/invalid JWT or session), `403 FORBIDDEN` (role not allowed), `400 VALIDATION_ERROR` (invalid body/query/params).

## Stripe Checkout (Test Mode Only)

Run `npm run build` followed by `node --test tests/checkout.test.mjs` for an isolated checkout and signed webhook regression test.

FixMate integrates Stripe Checkout in **test mode only**. The API rejects live-mode webhook events and accepts only one-time test Checkout sessions for payment fulfillment. Keep Stripe secrets on the server.

### Setup

The deployed webhook URL is `https://fixmate-server-pxy3.onrender.com/api/payments/webhook`. Use the signing secret for that specific sandbox endpoint.

1. Use an authorized Stripe account in **test mode** and copy the test secret key (`sk_test_...`) into `fixmate-server/.env` as `STRIPE_SECRET_KEY`.
2. Ensure `CLIENT_URL` matches the running Next.js client (default `http://localhost:3000`). Stripe redirects back to:
   - Success: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`
   - Cancel: `${CLIENT_URL}/payment/cancel?session_id={CHECKOUT_SESSION_ID}&booking_id=<bookingId>`
3. Forward test webhooks locally with the Stripe CLI and copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`:

   ```bash
   stripe listen --forward-to localhost:5000/api/payments/webhook
   ```

   For a deployed test environment, add a test-mode webhook endpoint pointing at `/api/payments/webhook` and subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `checkout.session.expired`.
4. Start the server (`npm run dev`) and client (`npm run dev`). Test card numbers from Stripe's test docs can be used on the hosted Checkout page. Automated tests use mocked Stripe clients and signed synthetic webhook events only.

### Payment Endpoints

- `POST /api/payments/create-checkout-session` — authenticated **customer**, body `{ "bookingId": "<id>" }` only. The booking must belong to the caller, be `completed`, and be unpaid (`paymentStatus: "unpaid"`). The amount is always read from MongoDB `finalAmount` (never from the client), charged in USD cents, with `metadata.bookingId`, `metadata.customerEmail`, `metadata.userId` and top-level `integration_identifier` set to `ph0011`. Stripe retries use a stable idempotency key per booking attempt. Pending payments block a new checkout until settlement or failure. An existing open session is reused to prevent duplicate charges; concurrent requests are serialized with a short booking-level lock.
- `GET /api/payments/verify-session?session_id=<id>` — authenticated **customer** who owns the booking. Retrieves the session from Stripe, verifies booking/user/metadata ownership, currency and amount, and only marks the booking paid when Stripe reports `payment_status === "paid"`. Unpaid sessions return `paid: false` without changes.
- `POST /api/payments/webhook` — raw-body route mounted **before** `express.json()`. Verifies `Stripe-Signature` with `STRIPE_WEBHOOK_SECRET`. Handles `checkout.session.completed`, `checkout.session.async_payment_succeeded` (paid sessions only), `checkout.session.async_payment_failed` and `checkout.session.expired` (clears stored checkout fields). Fulfillment is idempotent and concurrency-safe: unique indexes on `payments.bookingId` and `payments.stripeSessionId`, and retries repair a partial failure where a payment exists but the booking is still unpaid.

### Payment Record Fields

Payment documents store `bookingId`, `customerId`, `technicianId`, `serviceTitle`, `customerName`, `customerEmail`, `technicianName`, `technicianEmail`, `amount`, `currency: "usd"`, `transactionId` (Stripe PaymentIntent id when present), `stripeSessionId`, `paymentStatus: "paid"`, `paidAt`, and `createdAt`. Fulfillment updates the booking's `paymentStatus` to `"paid"` and clears temporary checkout fields.

### Configuration Errors

- Missing `STRIPE_SECRET_KEY` -> `503 STRIPE_NOT_CONFIGURED`
- Non-`sk_test_` key (e.g. live key) -> `503 STRIPE_TEST_MODE_REQUIRED`
- Missing `STRIPE_WEBHOOK_SECRET` -> `503 STRIPE_WEBHOOK_NOT_CONFIGURED`
- Invalid/missing webhook signature -> `400 INVALID_WEBHOOK_SIGNATURE` / `400 MISSING_WEBHOOK_SIGNATURE`

## Authorization Model

- Roles: `customer` (default), `technician`, `admin`.
- Public registration can self-assign only `customer` or `technician`; `admin` elevation is done by an existing admin via `PATCH /api/users/:id/role`.
- `requireAuth` accepts either a BetterAuth session cookie or a Bearer JWT. Bearer tokens are verified with `JWT_SECRET` (issuer `fixmate-server`, audience `fixmate-client`) and the user is re-loaded from the `user` collection on every request so role changes take effect immediately.
- `requireRole(...roles)` enforces role-based access after `requireAuth`.

## Database Collections Rule

Exactly four application collections:
1. `user` (BetterAuth-managed — **never** create a duplicate `users` collection)
2. `services`
3. `bookings`
4. `payments`

BetterAuth's own auth collections (`session`, `account`, `verification`) are managed by BetterAuth and excluded from this rule.

## Demo Seed Data

The seed script creates a realistic, idempotent demo dataset without resetting or deleting existing data. Every seeded document has a stable natural key (`email` for users, `seedKey` for services/bookings), so re-running the script leaves existing records unchanged.

```bash
# Supply SEED_DEMO_PASSWORD privately through the environment before running.
npm run seed
```

What is seeded:
- **5 BetterAuth-compatible users** (ObjectId `user` documents plus linked `credential` `account` documents using BetterAuth's `hashPassword`): 1 admin, 2 technicians, 2 customers.
- **19 services**: 16 `approved` + available services covering all 7 categories (Smartphone, Laptop & PC, AC, Refrigerator, TV, Washing Machine, Electrical), plus 2 `pending` and 1 `rejected` service for admin moderation demo.
- **8 bookings**: all supported statuses (`requested`, `accepted`, `in-progress`, `completed`, `rejected`, `cancelled`), including two **completed unpaid** bookings that can be used to test the real Stripe test-mode Checkout flow.
- **No payment records** are seeded. Paid payments are only created after verified Stripe Checkout verification/webhook fulfillment; the seed never fabricates a successful Stripe transaction.

Demo sign-in accounts (local/demo use only):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@fixmate.demo` | `<SEED_DEMO_PASSWORD>` |
| Technician | `daniel.tech@fixmate.demo` | `<SEED_DEMO_PASSWORD>` |
| Technician | `priya.tech@fixmate.demo` | `<SEED_DEMO_PASSWORD>` |
| Customer | `jordan.customer@fixmate.demo` | `<SEED_DEMO_PASSWORD>` |
| Customer | `sofia.customer@fixmate.demo` | `<SEED_DEMO_PASSWORD>` |

Security notes:
- Demo credentials are documented here only for local/testing use. Never reuse them for a real production deployment.
- `SEED_DEMO_PASSWORD` is required for every seed run (16-128 characters including uppercase, lowercase, a digit and a symbol). Generate a unique random value and inject it privately through the environment; no `.env` file is written by the seed script.
- Running the seed with `NODE_ENV=production` is refused unless `SEED_ALLOW_PRODUCTION=true` is explicitly set for an intentional demo environment.
- Existing users/accounts are not overwritten on re-run. The former default is publicly known. Never use it for production accounts or expose a database seeded with it. Use a fresh isolated database for hosted demos.

## Production Deployment: MongoDB Atlas + Render + Vercel

Target topology:

- **Database:** MongoDB Atlas (`MONGODB_URI` with `mongodb+srv://`).
- **API:** Render Web Service running `fixmate-server` (`https://fixmate-server-pxy3.onrender.com`).
- **Frontend:** Vercel Next.js project running `fixmate-client` (`https://fixmate-client-jet-zeta.vercel.app` or a custom domain).

Nothing is deployed automatically by these files. Do not push or trigger a deploy until intended.

### 1. MongoDB Atlas

1. Create an Atlas cluster and a database user with `readWrite` on `fixmate` (least privilege; do not use an admin user for the app).
2. In **Network Access**, allow Render egress. Render Free/Starter instances use dynamic outbound IPs, so `0.0.0.0/0` is the practical option unless a paid plan with static outbound IPs is used.
3. Copy the SRV connection string and URL-encode the password:
   `mongodb+srv://<user>:<password>@<cluster-host>/fixmate?retryWrites=true&w=majority`
4. Set `MONGODB_URI` and `DB_NAME=fixmate` on Render. TLS is enabled by default for Atlas.
5. Back up or restrict the database before running any seed/import.

### 2. Render Web Service (`fixmate-server`)

Either apply the checked-in `render.yaml` Blueprint (update the service name/region if desired) or configure manually:

| Setting | Value |
| --- | --- |
| Service type | Web Service |
| Runtime | Node |
| Branch | `main` |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | `24.18.0` (tested) or another supported version `>=20.9` |

`--include=dev` is required because `NODE_ENV=production` would otherwise omit TypeScript and build tooling. The server listens on `HOST=0.0.0.0` and the `PORT` injected by Render; do **not** set `PORT` manually on Render.

Render environment variables (exact names):

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `24.18.0` |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `DB_NAME` | `fixmate` |
| `MONGODB_URI` | Atlas SRV URI (secret; set in Render only) |
| `BETTER_AUTH_SECRET` | Unique random value, min 32 chars (Render can generate it) |
| `JWT_SECRET` | Separate unique random value, min 32 chars (Render can generate it) |
| `BETTER_AUTH_URL` | `https://fixmate-server-pxy3.onrender.com` (exact API origin, no `/api`, no trailing slash) |
| `CLIENT_URL` | `https://fixmate-client-jet-zeta.vercel.app` or chosen client origin (exact, no trailing slash) |
| `IMGBB_API_KEY` | Optional; set to enable real service/profile image uploads |
| `STRIPE_SECRET_KEY` | Optional; **test-mode** `sk_test_...` only |
| `STRIPE_WEBHOOK_SECRET` | Optional; test-mode webhook signing secret `whsec_...` |

To generate local-only secrets without writing them to disk:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Run it twice (once per secret) and paste directly into Render. Never commit the values.

Live origin/CORS behavior: `CLIENT_URL` is the exact allowed CORS origin and BetterAuth trusted origin. On HTTPS the API sets a host-only `__Secure-better-auth.session_token` cookie with `HttpOnly; Secure; SameSite=None; Path=/`, which works for credentialed cross-origin requests from Vercel. Because the cookie is host-only on the API origin, the client's Next.js proxy cannot read it across hostnames; the client skips that optimistic check when API and client hostnames differ, and the dashboard's `useSession()` guard performs the real redirect after calling the API.

### 3. Vercel Project (`fixmate-client`)

Import the `fixmate-client` repository with these settings:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | repository root (`./`) |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | default (`.next`) |
| Node.js version | `24.x` (tested on `24.18.0`; minimum `20.9`) |

Vercel environment variables (exact names, scope **Production**; add **Preview** only if `CLIENT_URL` on Render is changed to that preview origin):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://fixmate-server-pxy3.onrender.com/api` |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | `https://fixmate-server-pxy3.onrender.com` (API origin, no `/api`) |

`NEXT_PUBLIC_*` variables are inlined at build time: set them before building and redeploy after any change. Do not put any server secret in Vercel `NEXT_PUBLIC_*` variables.

### 4. Wiring order and verification

1. Create the Atlas cluster.
2. Create the Render web service with the variables above. `BETTER_AUTH_URL` must be its final HTTPS origin. Set `CLIENT_URL` once the Vercel production URL is known.
3. Create the Vercel project with the two `NEXT_PUBLIC_*` variables pointing at the Render URL.
4. Update Render `CLIENT_URL` to the exact Vercel production origin and redeploy Render. Update Vercel variables if the Render URL changed and redeploy Vercel.
5. Verify:
   - `GET https://fixmate-server-pxy3.onrender.com/api/health` returns `200` with `"database":"connected"`.
   - An unknown API path returns JSON `404`.
   - Sign in through the Vercel site; in browser devtools the `POST /api/auth/sign-in/email` response sets `__Secure-better-auth.session_token` with `HttpOnly; Secure; SameSite=None`.
   - Reload a private route such as `/dashboard/customer` and confirm the session persists.
   - Confirm the Vercel Preview URL is not used for auth unless its origin is explicitly trusted in Render `CLIENT_URL`.
6. **Stripe webhook (test mode only):** in the Stripe Dashboard create a test-mode webhook endpoint:
   - URL: `https://fixmate-server-pxy3.onrender.com/api/payments/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`
   - Put its signing secret in Render as `STRIPE_WEBHOOK_SECRET`, plus a test-mode `STRIPE_SECRET_KEY` (`sk_test_...`).
   - The webhook route is mounted before `express.json()` with `express.raw()` so signature verification uses the exact raw body. Live keys are deliberately rejected.

### 5. Production seed (demo environments only)

Use an isolated hosted demo database. Keep the Render start command as `npm start`.
For one startup, set `NODE_ENV=production`, `DB_NAME=fixmate`, `SEED_ON_STARTUP=true`
and `SEED_ALLOW_PRODUCTION=true`. Keep the existing FixMate Atlas SRV URI with
an empty path or `/fixmate`. Set `SEED_DEMO_PASSWORD` privately in Render using
a new 16-128 character value containing uppercase, lowercase, a digit and a symbol.

The API waits for the seed to verify 5 demo users, 19 services and 8 bookings by
email or seed key. An enabled run fails startup on invalid settings, errors or
missing/duplicate records. Existing records and passwords are preserved.
After `[seed] Demo records verified.`, remove all three `SEED_*` variables and
restart. Leaving them enabled repeats the checks and fills missing records on
every startup. No seed endpoint is exposed.

The standalone compiled command remains `npm run seed:prod`. It also requires
the demo password and explicit production permission.

### Deployment checks

- [ ] Check the deployed API health and database status after each push.
- [ ] Real Stripe test-mode Checkout + webhook delivery and a real ImgBB upload remain unverified until valid user-supplied test keys are provided.
- [ ] Vercel/Render default domains (`*.vercel.app` and `*.onrender.com`) are different sites, so browsers with strict third-party-cookie blocking (notably Safari ITP) may reject the `SameSite=None` session cookie. For reliable production auth, use custom domains under one registrable domain (for example `app.example.com` + `api.example.com`) and set `CLIENT_URL` / `BETTER_AUTH_URL` / `NEXT_PUBLIC_*` to those origins.
- [ ] `CLIENT_URL` must be updated if using a custom domain or a Vercel Preview URL; only one exact origin is trusted.
- [ ] Confirm `git check-ignore -v .env .env.local` matches and `.env.example` remains tracked before every deployment.
- [ ] Only **test-mode** Stripe keys are supported by the current implementation; do not advertise live payments.
