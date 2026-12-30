# FixMate | Repair service API

**Expert repairs. Zero worries.**

![Node.js](https://img.shields.io/badge/Node.js-24-287A35) ![Express](https://img.shields.io/badge/Express-5-111827) ![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-00684A) ![Stripe](https://img.shields.io/badge/Stripe-Sandbox-635BFF)

FixMate coordinates smart device and appliance repairs between customers, technicians and administrators. The API keeps the listing, job status and final bill connected. Customers can see when work is complete, technicians can manage assigned repairs, and administrators can trace each recorded payment back to its booking.

**Contents** · [Live demo](#live-demo) · [Architecture](#architecture) · [Data model](#data-model) · [Security](#security) · [API reference](#api-reference) · [Stripe sandbox](#stripe-sandbox) · [Technology](#technology) · [Local setup](#local-setup) · [Deployment](#deployment)

## Live demo

[Live website](https://fixmate-client-jet-zeta.vercel.app) · [Browse services](https://fixmate-client-jet-zeta.vercel.app/services) · [About page](https://fixmate-client-jet-zeta.vercel.app/about) · [Login](https://fixmate-client-jet-zeta.vercel.app/sign-in) · [Register](https://fixmate-client-jet-zeta.vercel.app/sign-up)

[Live backend](https://fixmate-server-pxy3.onrender.com) · [API health check](https://fixmate-server-pxy3.onrender.com/api/health) · [Client GitHub](https://github.com/tosamia/fixmate-client) · [Server GitHub](https://github.com/tosamia/fixmate-server)

The backend link identifies the Render origin. Its root returns 404 because the API is mounted under `/api`. Use the health check to see the database connection status.

### Demo accounts and protected pages

**Demo passwords are provided privately in the assignment submission.** Sign in with the matching role before opening a dashboard.

| Role | Demo email | Protected dashboard and tasks |
| --- | --- | --- |
| Admin | [admin@fixmate.demo](mailto:admin@fixmate.demo) | [Admin dashboard](https://fixmate-client-jet-zeta.vercel.app/dashboard/admin) · Review listings, manage roles, monitor bookings and inspect transactions. |
| Technician | [daniel.tech@fixmate.demo](mailto:daniel.tech@fixmate.demo) | [Technician dashboard](https://fixmate-client-jet-zeta.vercel.app/dashboard/technician) · Manage services, toggle availability, respond to requests and set final charges. |
| Customer | [jordan.customer@fixmate.demo](mailto:jordan.customer@fixmate.demo) | [Customer dashboard](https://fixmate-client-jet-zeta.vercel.app/dashboard/customer) · Request repairs, track progress, cancel eligible requests and review payments. |

[Customer bookings](https://fixmate-client-jet-zeta.vercel.app/dashboard/customer/bookings) and [customer payments](https://fixmate-client-jet-zeta.vercel.app/dashboard/customer/payments) require a customer session. [Profile](https://fixmate-client-jet-zeta.vercel.app/dashboard/profile) is available to all signed-in roles.

## Architecture

```mermaid
flowchart LR
    Client[Next.js on Vercel] -->|HTTPS| API[Express on Render]
    API --> Auth[Better Auth]
    API --> Services[Domain services]
    Auth --> DB[(MongoDB Atlas)]
    Services --> DB
    Services --> ImgBB[ImgBB]
    Services -->|Checkout session| Stripe[Stripe sandbox]
    Stripe -->|Signed webhook| API
```

The TypeScript server runs as an ES module. Express routes apply authentication, role checks and Zod validation before controllers call the service layer. Better Auth and the application use the same MongoDB client.

```text
src/
  server.ts       Startup, optional demo seed and graceful shutdown
  app.ts          CORS, Helmet, body parsers and router mounting
  auth/           Better Auth and registration rules
  config/         Environment parsing, Stripe and ImgBB
  database/       MongoDB connection and collection names
  routes/         HTTP methods, paths and access policies
  controllers/    Request handling and response formatting
  services/       Business rules, queries and dashboard aggregation
  middlewares/    Authentication, authorization, validation and errors
  validation/     Zod request schemas
  constants/      Roles, categories and booking transitions
  scripts/        Demo seed
  types/          Shared TypeScript contracts
  utils/          JWT, API responses and error helpers
tests/            Isolated Checkout regression test
```

## Data model

| Application collection | Relationships and rules |
| --- | --- |
| `user` | Better Auth identity with a role and profile fields. The same collection represents customers, technicians and administrators. |
| `services` | `technicianId` identifies the owner. A listing must be approved and available to appear publicly. |
| `bookings` | `serviceId`, `customerId` and `technicianId` connect a request to its participants. A partial unique index limits each customer to one active booking per service. |
| `payments` | `bookingId` links a payment to the repair. Unique indexes protect the booking ID and, when present, the Stripe session ID. |

Better Auth also manages records such as `account`, `session` and `verification`. Those are separate from the four application collections.

```mermaid
stateDiagram-v2
    [*] --> requested
    requested --> accepted : Technician accepts
    requested --> rejected : Technician rejects
    requested --> cancelled : Customer cancels
    accepted --> inProgress : Work starts
    state "in-progress" as inProgress
    inProgress --> completed : Technician sets final amount
```

Completion, rejection and cancellation are terminal. Payment is a separate status. Only completed, unpaid bookings are eligible for Checkout.

## Security

- Better Auth handles email and password sign-in. Registration allows `customer` or `technician`. Admin access cannot be selected during registration or through profile edits.
- Protected application routes accept a valid session cookie or a bearer JWT. Issuing a JWT requires an existing session. The API checks both role and record ownership for customer and technician actions.
- The server uses Helmet, credentialed CORS for the configured client origin, Zod validation and centralized errors. Better Auth and the raw webhook handler are mounted before the general JSON parser.
- **ImgBB integration:** Authenticated uploads accept raw JPEG, PNG, WebP or GIF bytes up to 5 MB. The server checks the file signature against the declared MIME type before forwarding it to ImgBB. The API key stays on the server.

## API reference

Base URL: `https://fixmate-server-pxy3.onrender.com/api`. Paths below are relative to `/api`. Send JSON for application writes except image uploads and Stripe webhooks. Application responses use `success`, `message` and `data` on success, with a `code` on errors. Better Auth handles its own response format.

### Public, authentication and profile

| Method | Path | Access and purpose |
| --- | --- | --- |
| GET | [`/health`](https://fixmate-server-pxy3.onrender.com/api/health) | Public. API status, environment and database connectivity. |
| GET | [`/services`](https://fixmate-server-pxy3.onrender.com/api/services) | Public. Search and filter approved, available listings. |
| GET | `/services/:id` | Public. Service details and technician information. |
| POST | `/auth/sign-up/email` | Public. Register with `name`, `email`, `password` and an optional allowed role. |
| POST | `/auth/sign-in/email` | Public. Start an email and password session. |
| GET | `/auth/get-session` | Return the current session when signed in. |
| POST | `/auth/sign-out` | End the current session. |
| POST | `/auth/token` | Session cookie required. Issue a bearer access token. |
| GET | `/users/me` | Signed in. Read the current user. |
| PATCH | `/users/profile` | Signed in. Edit `name`, `phone`, `area`, `bio` or `image`. |
| POST | `/uploads/image` | Signed in. Send raw image bytes with `purpose=profile` or `purpose=service` in the query. |

Service queries support `page`, `limit`, `search`, `category`, `mode` or `serviceMode`, and `sort`. Sort options are `newest`, `oldest`, `price_asc` and `price_desc`.

### Customer

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard/customer/stats` | Personal dashboard summary. |
| POST | `/bookings` | Request a repair with `serviceId`, `customerPhone`, `address`, `preferredDate` and `problemDescription`. |
| GET | `/bookings/my` | Own bookings, optionally filtered by `status`. |
| PATCH | `/bookings/:id/cancel` | Cancel an owned request before acceptance. |
| POST | `/payments/create-checkout-session` | Create or reuse Checkout. The body accepts only `bookingId`. |
| GET | `/payments/verify-session?session_id=…` | Retrieve and verify an owned Checkout session. |
| GET | `/payments/my` | Own payment history. |

### Technician

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard/technician/stats` | Service and job summaries. |
| GET | `/services/my` | List owned services. |
| POST | `/services` | Submit a listing for approval. |
| PATCH | `/services/:id` | Edit an owned listing. |
| PATCH | `/services/:id/availability` | Set `isAvailable` for an owned listing. |
| DELETE | `/services/:id` | Delete an owned listing subject to service rules. |
| GET | `/bookings/technician` | Assigned requests, optionally filtered by `status`. |
| PATCH | `/bookings/:id/status` | Advance an assigned job. Completion requires a positive `finalAmount`. |

A new service requires `title`, `category`, `description`, `image`, `basePrice`, `estimatedDuration`, `serviceMode` and `serviceArea`. Supported modes are `Home Visit` and `Shop Drop-off`.

### Admin

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard/admin/stats` | Platform statistics for the dashboard. |
| GET | `/admin/users` or `/users` | List users with pagination, search and role filters. |
| PATCH | `/admin/users/:id/role` or `/users/:id/role` | Change a user's `role`. |
| GET | `/admin/services` | Review listings by approval status. |
| PATCH | `/admin/services/:id/approval` | Set `approvalStatus` to `approved` or `rejected`. |
| GET | `/admin/bookings` | Monitor bookings across customers and technicians. |
| GET | `/admin/payments` | Review payment records and revenue. |

The Next.js client uses these summaries for responsive dashboards with Recharts status and role charts, animated counters and reduced-motion support.

## Stripe sandbox

**Webhook:** `POST https://fixmate-server-pxy3.onrender.com/api/payments/webhook` requires a valid `Stripe-Signature` over the raw request body.

1. The API checks customer ownership, completion and payment status. It converts the stored final amount to USD cents and creates a one-time Checkout session with `integration_identifier` set to `ph0011`. Metadata includes `bookingId`, `userId` and `customerEmail`.
2. A booking lock, reusable open session and per-attempt Stripe idempotency key limit duplicate Checkout creation. A processing payment blocks replacement attempts.
3. The customer's return page requests server-side verification. Signed webhook delivery can also trigger fulfillment. The server checks the session mode, booking identity, amount and currency. Only a complete, paid session can fulfill a payment.
4. Fulfillment records the payment and updates the booking. A repeated delivery can repair an incomplete booking update without inserting a second payment.

| Subscribe to these sandbox events | Handling |
| --- | --- |
| `checkout.session.completed`, `checkout.session.async_payment_succeeded` | Fulfill only after payment is confirmed. |
| `checkout.session.expired`, `checkout.session.async_payment_failed` | Clear the matching unpaid Checkout attempt so the customer can retry. |

Use the sandbox endpoint's signing secret on Render. For local testing with an authorized sandbox, run `stripe listen --forward-to localhost:5000/api/payments/webhook` and use that listener's signing secret locally.

**Verification scope.** The [regression test](./tests/checkout.test.mjs) uses simulated Checkout sessions, generated webhook signatures and an in-memory database substitute. End-to-end Checkout and webhook delivery on the deployed sandbox remain unverified.

## Technology

Node.js 24, Express 5, TypeScript 5, MongoDB Atlas with the native driver, Better Auth, Stripe Checkout and ImgBB. Direct dependencies are listed in [package.json](./package.json).

| Area | npm packages |
| --- | --- |
| HTTP and configuration | `express`, `helmet`, `cors`, `cookie-parser`, `dotenv`, `zod` |
| Data, identity and payments | `mongodb`, `better-auth`, `jsonwebtoken`, `stripe` |
| Development | `tsx`, `typescript`, `@types/node`, `@types/express`, `@types/cors`, `@types/cookie-parser`, `@types/jsonwebtoken` |

## Local setup

Use Node.js 24, npm and a separate development MongoDB instance. Keep the development database isolated from the hosted demo.

```sh
git clone https://github.com/tosamia/fixmate-server.git
cd fixmate-server
npm ci
```

Copy [`.env.example`](./.env.example) to `.env`. Replace the required placeholders privately. Use separate randomly generated secrets of at least 32 characters each. Omit optional integration keys until needed.

```dotenv
NODE_ENV=development
HOST=0.0.0.0
PORT=5000
DB_NAME=fixmate
MONGODB_URI=<development-mongodb-uri>
BETTER_AUTH_SECRET=<private-random-auth-secret>
JWT_SECRET=<different-private-random-jwt-secret>
BETTER_AUTH_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000
SEED_ON_STARTUP=false
SEED_ALLOW_PRODUCTION=false
```

| Optional variable | Purpose |
| --- | --- |
| `IMGBB_API_KEY` | Service images and profile photos. |
| `STRIPE_SECRET_KEY` | Authorized Stripe sandbox secret for hosted Checkout. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the selected test endpoint or local listener. |
| `SEED_DEMO_PASSWORD` | Required only when explicitly seeding an isolated demo database. |

Run `npm run dev`, check [local health](http://localhost:5000/api/health) and start the [client](https://github.com/tosamia/fixmate-client#local-setup) separately. Never commit local environment files.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the TypeScript server in watch mode. |
| `npm run typecheck` | Check types without emitting JavaScript. |
| `npm run build` | Compile to `dist/`. |
| `npm start` | Run `dist/server.js` after building. |
| `node --test tests/checkout.test.mjs` | Run the isolated payment regression test after building. |
| `npm run seed` / `npm run seed:prod` | Optional demo setup from source or compiled JavaScript. Neither command is required to start the API. |

## Deployment

The [Render blueprint](./render.yaml) uses `npm ci --include=dev && npm run build`, starts with `npm start` and monitors `/api/health`. Render supplies `PORT`. Set `NODE_ENV` to `production`, `BETTER_AUTH_URL` to `https://fixmate-server-pxy3.onrender.com` and `CLIENT_URL` to `https://fixmate-client-jet-zeta.vercel.app`. Use the Atlas connection string and private keys from the host's environment settings.

Leave startup seeding disabled for normal operation. The optional hosted demo seed requires both `SEED_ON_STARTUP` and `SEED_ALLOW_PRODUCTION` set to `true`, the configured FixMate Atlas target, `DB_NAME=fixmate` and a private `SEED_DEMO_PASSWORD`. It checks the expected demo records and preserves existing passwords. Never seed a database serving real customers.
