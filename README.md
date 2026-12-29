# FixMate Server

Backend API for **FixMate** — Smart Device & Home Appliance Repair Service Platform.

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

## Environment Variables

Copy `.env.example` to `.env` locally (never commit `.env`). All variables are validated at startup with Zod in `src/config/env.ts`.

| Variable | Required in Phase 1 | Notes |
| --- | --- | --- |
| `PORT` | Default `5000` | HTTP listen port |
| `NODE_ENV` | Default `development` | `development` \| `test` \| `production` |
| `MONGODB_URI` | Yes | `mongodb://` or `mongodb+srv://` URI |
| `DB_NAME` | Default `fixmate` | Database name |
| `BETTER_AUTH_SECRET` | Yes (min 32 chars) | BetterAuth secret |
| `BETTER_AUTH_URL` | Default `http://localhost:5000` | Auth base URL |
| `JWT_SECRET` | Yes (min 32 chars) | JWT signing secret |
| `CLIENT_URL` | Default `http://localhost:3000` | Allowed CORS / trusted origin |
| `IMGBB_API_KEY` | Optional (later phase) | ImgBB upload key |
| `STRIPE_SECRET_KEY` | Optional at boot; required for Stripe Checkout | **Test mode only** (`sk_test_...`). Missing keys return `503 STRIPE_NOT_CONFIGURED`; live keys return `503 STRIPE_TEST_MODE_REQUIRED` |
| `STRIPE_WEBHOOK_SECRET` | Optional at boot; required for webhook | Test-mode signing secret (`whsec_...`) for `POST /api/payments/webhook` |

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

## Endpoints (Phase 2)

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

FixMate integrates Stripe Checkout in **test mode only**. No live-mode charges are supported, and no Stripe secret ever reaches the client.

### Setup

1. Create/use a Stripe account in **test mode** and copy the test secret key (`sk_test_...`) into `fixmate-server/.env` as `STRIPE_SECRET_KEY`.
2. Ensure `CLIENT_URL` matches the running Next.js client (default `http://localhost:3000`). Stripe redirects back to:
   - Success: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`
   - Cancel: `${CLIENT_URL}/payment/cancel?session_id={CHECKOUT_SESSION_ID}&booking_id=<bookingId>`
3. Forward test webhooks locally with the Stripe CLI and copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`:

   ```bash
   stripe listen --forward-to localhost:5000/api/payments/webhook
   ```

   For a deployed test environment, add a test-mode webhook endpoint pointing at `/api/payments/webhook` and subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.expired`.
4. Start the server (`npm run dev`) and client (`npm run dev`). Test card numbers from Stripe's test docs can be used on the hosted Checkout page. Automated tests use mocked Stripe clients and signed synthetic webhook events only.

### Payment Endpoints

- `POST /api/payments/create-checkout-session` — authenticated **customer**, body `{ "bookingId": "<id>" }` only. The booking must belong to the caller, be `completed`, and be unpaid (`paymentStatus: "unpaid"`). The amount is always read from MongoDB `finalAmount` (never from the client), charged in USD cents, with `metadata.bookingId` / `metadata.customerEmail`. An existing open session is reused to prevent duplicate charges; concurrent requests are serialized with a short booking-level lock.
- `GET /api/payments/verify-session?session_id=<id>` — authenticated **customer** who owns the booking. Retrieves the session from Stripe, verifies booking/user/metadata ownership, currency and amount, and only marks the booking paid when Stripe reports `payment_status === "paid"`. Unpaid sessions return `paid: false` without changes.
- `POST /api/payments/webhook` — raw-body route mounted **before** `express.json()`. Verifies `Stripe-Signature` with `STRIPE_WEBHOOK_SECRET`. Handles `checkout.session.completed`, `checkout.session.async_payment_succeeded` (paid sessions only), and `checkout.session.expired` (clears stored checkout fields). Fulfillment is idempotent and concurrency-safe: unique indexes on `payments.bookingId` and `payments.stripeSessionId`, and retries repair a partial failure where a payment exists but the booking is still unpaid.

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
