# NexaStore API

Backend for the NexaStore storefront: Node.js + Express 5 + TypeScript, PostgreSQL
through Prisma, JWT sessions, Zod validation.

Arabic quick start lives in the repository root `README.md`. This file documents the
API itself.

## Status

Phase 5 (orders and payments) is complete: checkout turns a priced cart into an
order in one transaction, with the stock reserved through the ledger, prices and
the delivery address snapshotted, the whole status set with tracking, and two ways
to pay — cash on delivery, and cards through Stripe in test mode behind a payment
provider interface. On top of the phase 4 customer features (cart, wishlist,
coupons, addresses, reviews, profile) and the phase 3 catalog.

The React storefront lives in `apps/web` and talks to this API; the admin dashboard is
a later phase.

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

### Cart (`/api/v1/cart`) — a guest cart or a customer cart

The cart is the one part of the API that works without a token. A request with a
valid access token uses that account's cart; a request without one uses the cart
its cookie points at, and the first write sets the cookie.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/cart` | the cart, or an empty one; never creates a row. `totals` carries `subtotal`, `discount`, `shipping`, `total`, plus `freeShipping` and `freeShippingThreshold` so the storefront can show what delivery will cost before checkout |
| POST | `/cart/items` | `{ variantId, quantity }`; prices come from the catalog, not the body |
| PATCH | `/cart/items/:itemId` | `{ quantity }` |
| DELETE | `/cart/items/:itemId` | removes the line |
| DELETE | `/cart` | empties it and drops the coupon |
| PUT | `/cart/coupon` | `{ code }`; replaces any coupon already there |
| DELETE | `/cart/coupon` | removes the coupon |
| POST | `/cart/merge` | bearer token; moves the guest cart onto the account |

### Wishlist, addresses and the profile (bearer token)

| Method | Path | Notes |
| --- | --- | --- |
| GET/POST | `/wishlist`, `/wishlist/items` | `{ productId }`; adding twice adds once |
| DELETE | `/wishlist/items/:productId` | |
| GET/POST | `/addresses` | a customer's delivery addresses |
| PATCH/DELETE | `/addresses/:addressId` | |
| PUT | `/addresses/:addressId/default` | exactly one default, enforced by the database |
| GET | `/me` | the signed-in user |
| PATCH | `/me` | `name`, `phone`; nothing else is writable |
| POST | `/me/password` | `{ currentPassword, newPassword }`, ends every session |
| GET | `/me/reviews` | the reviews this customer wrote |
| DELETE | `/me/reviews/:reviewId` | |

### Reviews (`/api/v1/products/:slug/reviews`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/products/:slug/reviews` | published reviews only, with a summary and a 1–5 distribution |
| POST | `/products/:slug/reviews` | bearer token; `{ rating, body }`; needs a delivered order of that product |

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
| GET/POST | `/api/v1/admin/coupons` | list with a redemption count / create |
| PATCH/DELETE | `/api/v1/admin/coupons/:id` | update / deactivate |
| GET | `/api/v1/admin/reviews` | `?state=PENDING|PUBLISHED|HIDDEN`, paged |
| PATCH | `/api/v1/admin/reviews/:reviewId` | `{ state }`; recomputes the product rating |
| GET | `/api/v1/admin/orders` | every order: `?status=&q=&from=&to=&page=&limit=` |
| GET | `/api/v1/admin/orders/:id` | one order with its whole history |
| POST | `/api/v1/admin/orders/:id/status` | `{ status, reason?, trackingCarrier?, trackingNumber?, collectionProofRef? }` |
| POST | `/api/v1/admin/orders/:id/refund` | `{ amount?, reason }`; full refund when `amount` is absent |
| POST | `/api/v1/admin/orders/expire-holds` | releases unpaid card orders whose hold ran out; the hook for a cron |

### Orders (`/api/v1/orders`) — bearer token

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/orders` | checkout. Needs `Idempotency-Key`; `{ paymentMethod, addressId \| address, customerName?, phone?, couponCode? }` |
| GET | `/orders` | the customer's own orders: `?status=&page=&limit=` |
| GET | `/orders/:id` | one order with items, payment, tracking and history |
| POST | `/orders/:id/cancel` | `{ reason? }`; unpaid orders that have not shipped |
| POST | `/orders/:id/payment` | a new card attempt, or the same checkout page if it is still open |
| POST | `/orders/:id/payment/sync` | asks the provider what happened, for a webhook that is late |

### Payments (public)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/payments/stripe/webhook` | Stripe only. Verified by signature over the raw body; no token |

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

## The cart

- **The cart has exactly one owner.** A row belongs to a customer (`userId`) or to
  a guest (`guestKey`, the SHA-256 of the cookie value), never both and never
  neither; a CHECK constraint in the migration enforces it.
- **Guest carts expire** after `GUEST_CART_TTL_DAYS` (30). An expired cart is
  deleted the next time its cookie is used, and a fresh one takes its place.
- **Prices are never taken from the client.** A cart line stores a variant and a
  quantity, nothing else. Every response prices the line from the variant's
  current price and sale price, so a price change in the catalog is what the
  shopper sees next time, and a request that sends `unitPrice` is ignored.
- **Stock is checked on every write**, against `stockOnHand - stockReserved`, and
  a line is capped at `MAX_LINE_QUANTITY` (20) as well. Whichever of the two
  limits is tighter is the one the error names: `INSUFFICIENT_STOCK` with the
  available number, or `MAX_QUANTITY`.
- **A cart line is never silently corrected.** If stock drops below a quantity
  already in the cart, the line stays and comes back with `issue:
  "INSUFFICIENT_STOCK"` and the `available` number, so the storefront can show it
  and the checkout can refuse it.
- **The cart does not reserve stock.** A line is an intention, not a hold; the
  reservation happens when an order is placed (phase 5). Two carts can hold the
  last unit, and the first checkout gets it.
- **Signing in merges the guest cart into the account.** It runs on login,
  registration and refresh: quantities are added together and capped by stock,
  lines that can no longer be bought are dropped, the account's own coupon wins
  over the guest's, and the guest cart is deleted so its cookie cannot bring it
  back.

## Coupons

A coupon is checked by `coupon-rules.ts`, a pure function with no database in it,
so every reason a code is refused has a name and a test:

| Rule | Error code |
| --- | --- |
| switched off | `COUPON_INACTIVE` |
| not started yet | `COUPON_NOT_STARTED` |
| ended | `COUPON_EXPIRED` |
| cart below `minSubtotal` | `COUPON_MIN_SUBTOTAL` |
| `globalLimit` redemptions already held or used | `COUPON_LIMIT_REACHED` |
| this customer's `perUserLimit` reached | `COUPON_USER_LIMIT_REACHED` |
| empty cart | `COUPON_EMPTY_CART` |

- A percentage is `percentBps / 10000` of the subtotal, rounded to piasters, then
  capped by `maxDiscount`. A fixed amount is capped at the subtotal. Nothing is
  ever negative and nothing ever exceeds the cart.
- Limits are counted from `CouponRedemption` rows in `HELD` or `USED`, not from a
  counter on the coupon, so the number cannot drift. The hold itself is written at
  checkout (phase 5); this phase only prices the cart and refuses what is already
  used up.
- A guest can apply a coupon, but a `perUserLimit` cannot be checked without an
  identity, so it is only enforced for a signed-in customer (and again at
  checkout).
- A coupon that stops applying stays on the cart and comes back as
  `applicable: false` with the reason, instead of vanishing between two requests.

## Reviews

- **A review needs a delivered order line.** `Review.verifiedOrderItemId` is
  required and unique in the schema, so "I bought this" is a row in the database,
  not a claim from the client. One review per customer per product, enforced by a
  unique index.
- **The product rating is derived, not stored by hand.** `ratingAvg` and
  `reviewCount` are recomputed from published reviews in the same transaction as
  any review write, publish, hide or delete.
- **Moderation is a setting.** `REVIEWS_REQUIRE_MODERATION=false` publishes a
  review immediately; `true` leaves it `PENDING` until an admin publishes it, and
  it does not touch the rating until then. The admin endpoint is the same either
  way.
- A customer can delete their own review; nobody else can.

## Search

`GET /products?q=` matches one folded column, `Product.searchText`, which holds the
name, the description, the product sku and every variant sku.

- The folding rules live in one SQL function, `nexastore_search_normalize()`:
  أ/إ/آ/ٱ → ا, ى/ئ → ي, ة → ه, ؤ → و, diacritics and tatweel removed, Latin
  lowercased, whitespace collapsed.
- The same rules are applied to the term the shopper types
  (`src/shared/arabic.ts`), so "هودى" finds "هودي" and "احمر" finds "أحمر".
- The column is rewritten by the database function in the same transaction as
  every catalog write that can change it (product created, renamed, re-described,
  variant added), and the migration backfills the products that already existed.
- `test/integration/search.test.ts` compares the two implementations on the same
  inputs, so they cannot drift apart without a failing test.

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

## Orders

Checkout is one database transaction. Everything that has to agree with the order
agrees with it inside that transaction, so there is no window where the shop has an
order it cannot ship or stock it cannot explain.

```
POST /orders   (Idempotency-Key: <one per attempt>)
  1. read the cart, re-price every line from the variant        (never from the cart)
  2. check each line against stockOnHand - stockReserved
  3. count and check the coupon, under an advisory lock per coupon
  4. order row: number, snapshots of price, name, sku, category and address
  5. one RESERVE movement per line + stockReserved += quantity  (conditional UPDATE)
  6. coupon redemption HELD (card) or USED (cash)
  7. payment attempt 1: PENDING (card) or PENDING (cash on delivery)
  8. empty the cart
commit
  9. card only: open the provider's checkout page, store its id, return the redirect
```

- **The price is never the client's.** A cart line stores a variant and a quantity;
  checkout prices it again from the variant. A request that sends `unitPrice` or
  `total` is ignored.
- **`Idempotency-Key` is required.** The same key with the same body returns the
  order it already created (`200`), the same key with a different body is a `409
  IDEMPOTENCY_KEY_REUSED`. The unique index `(userId, idempotencyKey)` is what makes
  a simultaneous double submit impossible, not just unlikely.
- **Stock moves through the ledger.** `RESERVE` on checkout, `RELEASE` on cancel,
  `SHIP` when the order ships, `RESTOCK` on a refund after shipping. Each row has a
  unique `operationKey` (`order:<id>:reserve:<itemId>`), so a retried request cannot
  move the same units twice. `stockReserved <= stockOnHand` is a CHECK constraint.
- **The order keeps what it sold.** `OrderItem` copies the product name, variant
  label, sku, category and unit price; the delivery address is a JSON snapshot. An
  address edited later, or a product renamed, does not rewrite an old receipt.
- **The cart is emptied in the same transaction**, so the same lines can never be in
  both places at once.
- **Delivery is one flat fee, and a big enough order ships free.**
  `SHIPPING_FLAT_FEE` (50 EGP) is charged on every order, and an order whose goods
  total reaches `SHIPPING_FREE_OVER` (1000 EGP) pays nothing for delivery. The
  decision is made on the goods total **after** the coupon, which is what the
  customer is actually paying for what is in the box. The cart prices delivery with
  the same function the checkout charges with (`src/shared/shipping.ts`), so the
  cart's total and the order's total cannot disagree.
- **Order numbers** come from a database sequence: `NX-20260714-001000`, dated in
  `STORE_TIMEZONE` so "today's orders" means the shop's today. A rolled-back
  checkout burns a number; a gap is normal, two orders sharing a number is not.
- **The money has to add up in the database**: `total = subtotal - discount +
  shipping`, `discount <= subtotal`, `refundedAmount <= amount`, all CHECK constraints.

### The status set

| From | May become |
| --- | --- |
| `PENDING` | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | `PROCESSING`, `SHIPPED`, `CANCELLED` |
| `PROCESSING` | `SHIPPED`, `CANCELLED` |
| `SHIPPED` | `DELIVERED` |
| `DELIVERED`, `CANCELLED`, `REFUNDED` | nothing: the end of the line |

- **Every order starts `PENDING`.** A cash-on-delivery order waits for a person at
  the shop to confirm it (`POST /admin/orders/:id/status` with `CONFIRMED`), because
  cash is collected at the door and an unconfirmed order is a claim, not a sale. A
  card order confirms itself when the money arrives. The one exception is a card
  order with nothing to pay (a coupon covering the whole total): it is `CONFIRMED`
  the moment it is placed.
- `SHIPPED` needs a carrier and a tracking number, which the customer sees on their
  own order page. Shipping is also when the units leave the shelf (`SHIP`) and when
  the product's `unitsSold` goes up.
- `REFUNDED` is not reachable from the status endpoint on purpose: it moves money and
  stock, so it only happens through `POST /admin/orders/:id/refund`.
- A customer may cancel their own order while it is `PENDING` or `CONFIRMED` and
  unpaid. A paid order has to go through a refund.
- Every change writes an `OrderStatusEvent` with who did it, why, and any tracking
  number. The customer's timeline is that table, read in order.

### Refunds

`POST /admin/orders/:id/refund` takes an optional `amount` (a full refund when it is
absent) and a required `reason`.

- Cards: `gateway.refund()` is called first, with an idempotency key built from the
  payment and the amount, so a retried refund cannot return the money twice. The
  reference is stored on the payment.
- Cash: there is nothing to call, so the shop records a `cod-refund:` reference and
  the reason; the money left in the real world.
- A full refund sets the payment `REFUNDED`, the order `REFUNDED`, and puts the units
  back where they belong: `RESTOCK` (and `unitsSold` down) if the order had shipped,
  `RELEASE` if it had not. A partial refund leaves the order open and only records
  `refundedAmount`, because part of the money is still the shop's.

## Card payments (Stripe)

Stripe sits behind `PaymentGateway`, exactly like product images behind
`ImageStorage`. Everything above it — checkout, the webhook, retries, refunds —
talks about orders and money, and knows nothing about Stripe's vocabulary.

```
PaymentGateway (src/shared/payments/payment-gateway.ts)
  start(order)          -> hosted checkout page (Stripe Checkout Session)
  fetch(payment)        -> PENDING | PAID | FAILED | EXPIRED, plus a live url
  refund(payment, amount)
  parseWebhook(raw, sig)-> a verified ProviderEvent, in our words
  implemented by createStripeGateway()  (src/shared/payments/stripe-gateway.ts)
```

- **The shopper pays on Stripe's page**, not on ours, so no card data touches this
  API. `start()` creates a Checkout Session for the order total, with our order id in
  the metadata and an idempotency key of `checkout-session:<paymentId>`.
- **Money is counted in piastres.** `1299.90 EGP` is `129990` in the request; the
  amount is read from the order, never from the request body.
- **The webhook is the source of truth.** `POST /api/v1/payments/stripe/webhook`
  reads the raw body (mounted before the JSON parser), verifies the signature with
  the SDK, then applies the event in one transaction: `payment_intent.succeeded` and
  `checkout.session.completed` settle the payment, confirm the order, use the coupon
  hold and clear `holdUntil`; `payment_failed` marks the attempt failed and leaves the
  order payable; `checkout.session.expired` cancels the order and releases its stock.
- **Every event is applied once.** `PaymentEvent.providerEventId` is unique, so a
  replay is answered `200 { duplicate: true }` and changes nothing. An event about a
  payment that is not ours is stored as `IGNORED` and also answered `200`, so Stripe
  stops retrying.
- **A late payment is never dropped.** If money arrives for an attempt that was
  already failed or cancelled, the payment is recorded as `PAID` and a status note
  tells the shop to refund or reopen it. The money is real; the order is not silently
  left closed.
- **Unpaid card orders hold stock for `ORDER_HOLD_MINUTES` (30).** After that the
  order is cancelled and the units go back on sale. `POST
  /admin/orders/expire-holds` is the sweep; point a cron at it until the project has
  a job runner.
- **A retry never opens a second payable page.** `POST /orders/:id/payment` asks the
  provider first: if the page is still open the same link comes back, if it was paid
  the order is confirmed, and only a dead attempt is closed before a new one opens.
- **The webhook being late is not a stuck order.** `POST /orders/:id/payment/sync`
  asks the provider directly and applies the same transitions.

### What needs test keys

With `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` empty, card checkout answers
`503 PAYMENT_PROVIDER_UNAVAILABLE` with a message a person can act on, and cash on
delivery is unaffected. Nothing pretends to charge.

Verified without keys (see `test/unit/stripe-gateway.test.ts`, which runs the real
SDK against a fake transport, and the integration tests, which run the whole flow
through a fake gateway):

- the exact request sent for a Checkout Session (amount in piastres, currency,
  metadata, idempotency key, return urls);
- how a session's status and a payment intent's status are read back;
- the refund request and its idempotency key;
- webhook signature verification (valid, wrong secret, tampered body) and the
  translation of every event type this store handles;
- checkout, confirm, retry, hold expiry, refund and every stock movement around them.

Still only provable with his own test keys:

- that Stripe accepts the account, currency (EGP) and these parameters on his account;
- a real card payment through the hosted page, end to end;
- the real webhook arriving from Stripe (locally: `stripe listen --forward-to
  localhost:4000/api/v1/payments/stripe/webhook`);
- a real refund settling, and its timing;
- the storefront redirect back to `/orders/:id`.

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
migrations, and truncates every table between tests. 213 tests.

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
- `test/integration/cart.test.ts` – the guest cart and its cookie, prices from the
  server, stock and per-line caps, a line whose stock dropped, merging on login,
  the merge cap, and a broken token being a 401 rather than a guest cart.
- `test/integration/coupons.test.ts` – every refusal reason through HTTP, the
  discount arithmetic, a coupon that stops applying, and the admin coupon routes.
- `test/integration/reviews.test.ts` – purchase verification, one review per
  product, the rating recomputation on publish / hide / delete, moderation mode,
  and who may delete a review.
- `test/integration/addresses.test.ts` – the single default, promotion on delete,
  and one customer never reaching another's address.
- `test/integration/profile.test.ts` – editing the profile, and a password change
  that ends every session.
- `test/integration/wishlist.test.ts` – a wishlist as a set, private per customer.
- `test/integration/search.test.ts` – the Arabic folding end to end, a rename, and
  the SQL and TypeScript rules agreeing.
- `test/integration/checkout.test.ts` – the checkout transaction: snapshots, stock
  reservation, cart emptied, prices from the server, coupons held, idempotent replay,
  a stock shortage, and a card order when Stripe is not set up.
- `test/integration/orders.test.ts` – the customer's order list, the receipt, another
  customer's order staying invisible, and cancelling (stock and coupon released,
  second cancel refused, shipped order refused).
- `test/integration/payments.test.ts` – the card flow through a fake gateway: pending
  order and redirect, webhook settlement, replay, a forged signature, a declined card
  and a retry, a still-open page, hold expiry, a provider outage, and a zero-total
  order.
- `test/integration/admin-orders.test.ts` – role enforcement, the order list and its
  filters, every allowed and refused status step, tracking, cash collected on
  delivery, and refunds (full, partial, too large, unpaid).
- `test/unit/*` – tokens, the role guard, config, slugs, pagination, the list filter
  and sort builders, the variant option key, the Arabic folding, the coupon rules,
  the status machine, order numbers, and the Stripe adapter (real SDK, fake
  transport).

## Next (phase 6)

The admin dashboard and the React storefront. The order endpoints the dashboard will
call already exist (`/admin/orders`, status changes, refunds); what is missing is the
screens, plus a cron for `POST /admin/orders/expire-holds` and a job runner for the
`OutboxJob` table, which nothing writes to yet.
