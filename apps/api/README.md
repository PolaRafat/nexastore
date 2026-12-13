# NexaStore API

Backend for the NexaStore storefront: Node.js + Express 5 + TypeScript, PostgreSQL
through Prisma, JWT sessions, Zod validation.

Arabic quick start lives in the repository root `README.md`. This file documents the
API itself.

## Status

Phase 3 (catalog) is complete: categories, brands, products with options and
variants, product images from local files, search, filters, sorting, pagination,
featured / best sellers / related products, and the admin endpoints that manage all
of it. Cart, wishlist, coupons, orders, payments, reviews and the admin dashboard
are later phases; no route for them exists yet.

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
| `npm run db:seed` | load the development catalog, its placeholder images and demo accounts |
| `npm run db:studio` | browse the data in Prisma Studio |

## Endpoints

All JSON. Errors always share one envelope: `{ "error": { "code", "message", "details?" }, "requestId" }`.
Money is always a string with two decimals (`"1299.90"`), never a float.

### Public (no token)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health/live`, `/health/ready` | process up / database reachable |
| GET | `/api/v1/products` | the catalog list, filtered, sorted and paged (below) |
| GET | `/api/v1/products/featured` | `?limit=8`, products marked featured |
| GET | `/api/v1/products/best-sellers` | `?limit=8`, by units sold |
| GET | `/api/v1/products/:slug` | full product: options, variants, images |
| GET | `/api/v1/products/:slug/related` | `?limit=8`, same category, best rated first |
| GET | `/api/v1/categories` | active categories with a live product count |
| GET | `/api/v1/categories/:slug` | one category |
| GET | `/api/v1/brands` | active brands with a live product count |
| GET | `/api/v1/brands/:slug` | one brand |
| GET | `/uploads/**` | uploaded product images |
| POST | `/api/v1/auth/register` | `name, email, password, phone?` → 201 `{ user }` |
| POST | `/api/v1/auth/login` | → 200 `{ user, accessToken, expiresIn }` + refresh cookie |
| POST | `/api/v1/auth/refresh` | rotates the cookie |
| POST | `/api/v1/auth/logout` | 204 |
| POST | `/api/v1/auth/logout-all` | bearer token, ends every session |
| GET | `/api/v1/me` | bearer token, the signed-in user |

### Admin (`Authorization: Bearer <accessToken>`, role `ADMIN`)

Every route under `/api/v1/admin` runs the same two checks before it: a valid access
token, then the role. A route added under that router cannot forget them.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/admin/products` | same filters as the storefront, plus drafts and archived rows (`?status=`) |
| POST | `/api/v1/admin/products` | product + options + variants in one transaction |
| GET | `/api/v1/admin/products/:id` | any status |
| PATCH | `/api/v1/admin/products/:id` | name, slug, description, category, brand, status, featured |
| DELETE | `/api/v1/admin/products/:id` | archives it; never deletes the row |
| PUT | `/api/v1/admin/products/:id/options` | replaces the option set, refuses to orphan a variant |
| POST | `/api/v1/admin/products/:id/variants` | adds one combination |
| PATCH | `/api/v1/admin/products/:id/variants/:variantId` | price, sale price, active flag, image, combination |
| POST | `/api/v1/admin/products/:id/variants/:variantId/stock` | `{ delta, reason? }`, one signed movement |
| POST | `/api/v1/admin/products/:id/images` | `multipart/form-data`, field `images`, up to 8 files, `?alt=` |
| PATCH | `/api/v1/admin/products/:id/images/order` | `{ imageIds: [...] }`, every image exactly once |
| DELETE | `/api/v1/admin/products/:id/images/:imageId` | removes the row and the file |
| GET/POST | `/api/v1/admin/categories` | list (including inactive) / create |
| PATCH/DELETE | `/api/v1/admin/categories/:id` | update / deactivate |
| GET/POST | `/api/v1/admin/brands` | list (including inactive) / create |
| PATCH/DELETE | `/api/v1/admin/brands/:id` | update / deactivate |

### The product list query

```
GET /api/v1/products?q=هودي&category=clothing&brand=oryx
    &minPrice=200&maxPrice=900&minRating=4&inStock=true&featured=true
    &sort=price_asc&page=2&limit=20
```

| Parameter | Meaning |
| --- | --- |
| `q` | case-insensitive contains over name, description, product sku and variant skus |
| `category`, `brand` | slugs, not ids, so a link stays readable |
| `minPrice`, `maxPrice` | matches when the product's own price range overlaps the asked range |
| `minRating` | `ratingAvg >= value` (0 to 5) |
| `inStock` | `true` keeps products where some active variant has units |
| `featured` | `true` keeps featured products |
| `sort` | `newest` (default), `price_asc`, `price_desc`, `rating`, `best_selling`, `name` |
| `page`, `limit` | page starts at 1, limit is 1 to 60, default 20 |

An unknown `sort` is a 422, not a silent fallback. The response is
`{ items, page, limit, total, totalPages }`, and every sort ends with the id so two
pages of the same listing cannot repeat or skip a product.

## Catalog rules

- **A variant is the sellable unit.** `ProductVariant` holds the price, the sale
  price and the stock of one combination of option values. A product with three
  colours and three sizes has nine variants, each with its own price.
- **One combination, once.** Each variant stores a canonical `optionKey`
  (`اللون=أحمر|المقاس=M`, sorted), and `(productId, optionKey)` is unique in the
  database. The API checks first and returns `409 VARIANT_EXISTS`; the index is what
  makes it impossible.
- **Prices sort and filter on the product row.** `minPrice`/`maxPrice` hold the
  cheapest and dearest *effective* price (sale price when set) of the active
  variants, and every variant write refreshes them in the same transaction. This is
  the cost of sorting by price without a join, and it is paid in exactly one place:
  `refreshPriceRange`.
- **Stock is never written directly.** `POST .../stock` takes a delta and writes an
  `InventoryTransaction` with a reason and a unique `operationKey`. Stock cannot go
  below zero, or below what open carts and orders already reserved.
- **Products are archived, not deleted.** `OrderItem` points at products, and an old
  order has to keep naming what was bought. Archiving clears `isFeatured` and hides
  the product from every storefront route.
- **Categories and brands are deactivated, not deleted**, for the same reason.
- **Slugs are generated from the name** when the admin does not send one. Arabic
  letters are kept (`تيشيرت-قطن-أساسي`), a duplicate auto-generated slug gets a
  number, and a duplicate slug the admin typed is a `409 SLUG_TAKEN`.

## Images

Uploads are **local files** for now: the user chose to defer Cloudinary until before
deploy. The rest of the API does not know that.

```
ImageStorage (src/shared/storage/image-storage.ts)
  save(folder, file) -> { storageKey, url, width, height }
  remove(storageKey)
  implemented today by createImageStorage() writing under UPLOAD_DIR
```

- Files land in `<UPLOAD_DIR>/products/<productId>/<uuid>.<ext>`; the row keeps the
  relative `storageKey` and the public `url` (`/uploads/...`).
- The declared content type is checked against a short allow-list (JPEG, PNG, WebP),
  then the real file header is read with `image-size`. A text file renamed `.png` is
  rejected with `422 UNSUPPORTED_IMAGE_TYPE`, and the width and height stored in the
  database are the real ones.
- Size limit is `MAX_UPLOAD_MB` (5 by default, `413 IMAGE_TOO_LARGE`), at most 8
  images per request and 8 per product.
- Uploads are held in memory until the row can be written, so a rejected request
  leaves no orphan files. Deleting an image deletes the file after the row commits.
- URLs are relative unless `PUBLIC_ASSET_BASE_URL` is set; the storefront prefixes
  them with its API origin.
- `helmet` runs with `Cross-Origin-Resource-Policy: cross-origin` on purpose:
  images are loaded by the storefront from another origin.

**Before deploy:** implement `ImageStorage` on Cloudinary (`storageKey` becomes the
public id, `url` the secure URL, and Cloudinary does the resizing and compression the
local implementation does not), set `PUBLIC_ASSET_BASE_URL`, and move the files out
of the container. Nothing above `ImageStorage` changes.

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
| Role checks | server-side `authorize('ADMIN')` on the whole `/admin` router, not a hidden button |
| Uploads | mime allow-list, real header check, size cap, generated file names, files written outside the served tree's traversal reach, no directory listing |
| Data integrity | CHECK constraints, partial unique indexes and the variant `optionKey` unique index in SQL |
| Leaking internals | one error handler; 5xx responses carry a generic message and a request id |
| Headers | `helmet` defaults, `x-powered-by` off, CORS limited to `CORS_ORIGINS` |

## Layout

```
src/
├─ app.ts                 builds the app and wires every dependency
├─ server.ts              listen, graceful shutdown, crash logging
├─ config/env.ts          Zod-validated environment; the process refuses to start on bad config
├─ db/prisma.ts           one PrismaClient per process
├─ middleware/            request id, logger, validate, authenticate, authorize,
│                         origin guard, rate limits, 404, the single error handler
├─ modules/
│  ├─ auth/               validators, repository, service, controller, routes, tokens, password, cookie
│  ├─ users/              presenter (the safe user shape), service, routes
│  ├─ health/             live and ready probes
│  ├─ catalog/            products, categories, brands: validators, services, presenters, routes
│  └─ admin/              the admin router, its validators, product management service, upload middleware
└─ shared/                AppError, error codes, logger, slug, pagination, storage/image-storage
```

Rules that keep it readable: the service owns the transaction and the rules, the
controller only maps HTTP to the service, the presenter owns the response shape, and
`res.locals.validated` is the single typed handoff from validation to controller.

## Data model notes

- 28 tables. `Product` holds the catalog facts and the price range; `ProductVariant`
  holds price, sale price and stock per combination, with `optionKey` unique per
  product.
- `OrderItem` copies the product name, variant label, SKU, unit price and category
  at sale time, so editing a product later never rewrites history.
- `InventoryTransaction.operationKey` is unique, which makes a retried stock move
  impossible to apply twice.
- `ProductImage.storageKey` is unique; `(productId, position)` is unique so the first
  image on a card is unambiguous.
- Partial unique indexes and CHECK constraints live in
  `prisma/migrations/20261213182100_integrity_rules`; the phase 3 changes (image
  columns renamed, price range added and backfilled, trigram search index) live in
  `prisma/migrations/20261213203500_catalog_products_images`.

## Tests

`npm test` runs against a real PostgreSQL database (`TEST_DATABASE_URL`, default
`postgresql://nexastore:nexastore@localhost:5432/nexastore_test`), applies the
migrations, and truncates every table between tests. 113 tests.

- `test/integration/auth.test.ts` – the auth flows end to end through HTTP.
- `test/integration/catalog.test.ts` – the storefront: what is listed, every filter,
  sorting, pagination without repeats, search by name/description/sku, featured,
  best sellers, related, product detail with variant labels, drafts staying hidden,
  categories and brands with counts.
- `test/integration/admin-catalog.test.ts` – role enforcement, category and brand
  CRUD, product creation with options and variants, the rules that reject a bad
  combination or a sale price above the price, SKU and slug conflicts, variant price
  changes refreshing the product range, the stock ledger and its limits, options that
  cannot be dropped while in use, image upload / serving / reorder / delete, and
  archiving.
- `test/unit/*` – tokens, the role guard, config, slugs, pagination, the list filter
  and sort builders, and the variant option key.

## Next (phase 4)

Cart and wishlist on top of the variant model, then coupons, orders and checkout with
Stripe in test mode. The schema for all of it is already in place; no route exists yet.
