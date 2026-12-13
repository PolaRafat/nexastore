# NexaStore API

Backend for the NexaStore storefront: Node.js + Express 5 + TypeScript, PostgreSQL
through Prisma, JWT sessions, Zod validation.

Arabic quick start lives in the repository root `README.md`. This file documents the
API itself.

## Status

Phase 2 (backend foundation) is complete: the database schema, migrations, seed,
error handling, validation, authentication and sessions all run and are tested.
Catalog, cart, orders, payments and the admin dashboard are later phases; no route
for them exists yet.

## Running

```bash
cp .env.example .env      # fill in DATABASE_URL and JWT_ACCESS_SECRET
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev               # tsx watch, http://localhost:4000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | start with reload on change |
| `npm run build` | `prisma generate` then compile to `dist/` |
| `npm start` | run the compiled build |
| `npm run typecheck` | `tsc --noEmit` over source and tests |
| `npm test` | Vitest: unit tests plus integration tests against a real PostgreSQL |
| `npm run db:migrate` | create and apply a migration during development |
| `npm run db:deploy` | apply existing migrations (deploy, CI) |
| `npm run db:seed` | load the development catalog and demo accounts |
| `npm run db:studio` | browse the data in Prisma Studio |

## Endpoints

All JSON. Errors always share one envelope: `{ "error": { "code", "message", "details?" }, "requestId" }`.

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/health/live` | none | – | 200 process is up |
| GET | `/health/ready` | none | – | 200 database reachable, 503 if not |
| POST | `/api/v1/auth/register` | none | `name, email, password, phone?` | 201 `{ user }` |
| POST | `/api/v1/auth/login` | none | `email, password` | 200 `{ user, accessToken, expiresIn }` + refresh cookie |
| POST | `/api/v1/auth/refresh` | refresh cookie | – | 200 same shape, rotated cookie |
| POST | `/api/v1/auth/logout` | refresh cookie | – | 204, cookie cleared |
| POST | `/api/v1/auth/logout-all` | bearer token | – | 204, every session of the user ends |
| GET | `/api/v1/me` | bearer token | – | 200 `{ user }` |

A user object never contains the password hash or any token.

## How sessions work

1. `register` creates a customer with a bcrypt hash (cost 12 by default). Public
   sign-up can only create `CUSTOMER`; admins come from the seed or another admin.
2. `login` checks the password, then issues:
   - an **access token**: JWT, HS256, 15 minutes, sent in `Authorization: Bearer`.
     It carries `sub` (user id), `role` and `sid` (the session).
   - a **refresh token**: 48 random bytes in an `httpOnly`, `SameSite=Lax` cookie
     scoped to `/api/v1/auth`. The database stores only its SHA-256 hash.
3. `refresh` rotates: the presented token is marked spent and a new one is issued
   in the same family, linked through `parentId`. One token, one use.
4. Presenting a token that was already spent means two parties hold it, so the
   whole family is revoked and every device in that session must sign in again.
5. `authenticate` re-reads the account on each request, so suspending a user takes
   effect immediately instead of when the token expires.

`GET /me` is how a client asks "is this session still valid, and who am I".

## Security decisions

| Concern | What is done |
| --- | --- |
| Password storage | bcrypt, cost 12, 72-byte limit enforced in validation |
| Account enumeration | same 401 and same timing for unknown email and wrong password (a decoy hash is compared) |
| Token theft | short access tokens, refresh rotation, reuse detection revokes the family |
| Refresh token at rest | only a SHA-256 hash is stored |
| XSS reading the session | refresh token is `httpOnly`; access token lives in memory on the client |
| CSRF on cookie routes | `SameSite=Lax`, cookie path limited to `/api/v1/auth`, `Origin` checked on refresh/logout |
| Brute force | per-IP rate limits: tight on register/login, looser on refresh |
| Role checks | server-side `authorize('ADMIN')` middleware, not a hidden button |
| Data integrity | CHECK constraints and partial unique indexes in SQL (one default address per user, one open payment per order) |
| Leaking internals | one error handler; 5xx responses carry a generic message and a request id |
| Headers | `helmet` defaults, `x-powered-by` off, CORS limited to `CORS_ORIGINS` |

## Layout

```
src/
├─ app.ts                 builds the app and wires every dependency
├─ server.ts              listen, graceful shutdown, crash logging
├─ config/env.ts          Zod-validated environment; the process refuses to start on bad config
├─ db/prisma.ts           one PrismaClient per process
├─ middleware/
│  ├─ request-id.ts       correlation id, echoed in X-Request-Id
│  ├─ request-logger.ts   pino-http, with passwords and cookies redacted
│  ├─ validate.ts         Zod parsing; parsed values land on res.locals
│  ├─ authenticate.ts     bearer token → req.auth
│  ├─ authorize.ts        role guard
│  ├─ origin-guard.ts     Origin allow-list for cookie routes
│  ├─ rate-limit.ts       global, auth and refresh limiters
│  ├─ not-found.ts        404 for unknown routes
│  └─ error-handler.ts    the only place an error becomes a response
├─ modules/
│  ├─ auth/               validators, repository, service, controller, routes, tokens, password, cookie
│  ├─ users/              presenter (the safe user shape), service, routes
│  └─ health/             live and ready probes
└─ shared/                AppError, error codes, logger
```

Rules that keep it readable: the service owns the transaction and the rules, the
controller only maps HTTP to the service, the repository owns Prisma queries, and
`res.locals.validated` is the single typed handoff from validation to controller.

## Data model notes

- 28 tables. `Product` holds the catalog facts; `ProductVariant` holds price, sale
  price and stock, one row per combination of option values, with a canonical
  `optionKey` unique per product so the same combination cannot exist twice.
- `OrderItem` copies the product name, variant label, SKU, unit price and category
  at sale time, so editing a product later never rewrites history.
- `InventoryTransaction.operationKey` is unique, which makes a retried stock move
  impossible to apply twice.
- Partial unique indexes and CHECK constraints live in
  `prisma/migrations/20261213182100_integrity_rules`.

## Tests

`npm test` runs against a real PostgreSQL database (`TEST_DATABASE_URL`, default
`postgresql://nexastore:nexastore@localhost:5432/nexastore_test`), applies the
migrations, and truncates every table between tests.

- `test/integration/auth.test.ts` – the auth flows end to end through HTTP:
  registration and its validation, login, cookie flags, hashed token storage,
  rotation, reuse detection, logout, logout-all, `/me`, suspension taking effect,
  error envelope, rate limiting, CORS and security headers.
- `test/unit/tokens.test.ts` – JWT claims, wrong secret, wrong audience, refresh
  token randomness and hashing.
- `test/unit/authorize.test.ts` – the role guard in isolation.

## Next (phase 3)

Catalog: categories, brands, products with options and variants, image upload to
Cloudinary, search and filters, plus the OpenAPI document. The schema and the seed
for it are already in place.
