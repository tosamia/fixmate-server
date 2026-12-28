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
| `STRIPE_SECRET_KEY` | Optional (payments phase) | Lazy `getStripe()` enforces when used |
| `STRIPE_WEBHOOK_SECRET` | Optional (payments phase) | Stripe webhook signature secret |

## Folder Structure

- `src/config/` — validated env config and lazy Stripe factory
- `src/auth/` — BetterAuth server instance with MongoDB adapter (auth route mounting deferred to auth phase)
- `src/database/` — shared `MongoClient` lifecycle, health ping, `APP_COLLECTIONS` registry
- `src/modules/` — domain modules (`services`, `bookings`, `payments`, `users`) — business endpoints deferred to later phases
- `src/routes/` — API route aggregator mounted at `/api`
- `src/controllers/` — HTTP handlers (currently `health.controller.ts`)
- `src/services/` — business/health services
- `src/middlewares/` — error handler, 404 handler, Zod request validator
- `src/utils/` — `ApiError`, response formatter, `asyncHandler`
- `src/types/` — shared domain types
- `src/validation/` — reusable Zod schemas
- `src/constants/` — confirmed roles, job status pipeline, payment rule

## Endpoints (Phase 1)

- `GET /api/health` — returns `{ success: true, message, data: { status: "ok", database: "connected" | "disconnected", ... } }`
- Unknown routes return standardized JSON `404`.

## Database Collections Rule

Exactly four application collections:
1. `user` (BetterAuth-managed — **never** create a duplicate `users` collection)
2. `services`
3. `bookings`
4. `payments`

BetterAuth's own auth collections (`session`, `account`, `verification`) are managed by BetterAuth and excluded from this rule.
