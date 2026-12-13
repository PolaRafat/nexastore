-- Phase 4: customer features.
--
--   1. Product carries a normalized search text, so "هودى" finds "هودي" and
--      "احمر" finds "أحمر". The folding rules live in one SQL function, used to
--      fill the column and to reindex it; the API applies the same rules to the
--      term the shopper types.
--   2. A cart can belong to a guest, not only to a signed-in customer, because
--      shopping before signing in is the normal path.

-- 1. Arabic-aware search text ------------------------------------------------

-- Folds the letters shoppers type differently: hamza forms of alef, alef maqsura
-- and hamza on ya, ta marbuta and hamza on waw, plus diacritics and tatweel.
-- Latin text is lowercased. Whitespace is collapsed. IMMUTABLE so it can be used
-- inside an index expression and inside a generated value without surprises.
CREATE OR REPLACE FUNCTION nexastore_search_normalize(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT btrim(
    regexp_replace(
      lower(
        translate(
          regexp_replace(coalesce(input, ''), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
          'أإآٱىئةؤ',
          'ااااييهو'
        )
      ),
      '\s+', ' ', 'g'
    )
  );
$$;

ALTER TABLE "Product" ADD COLUMN "searchText" TEXT NOT NULL DEFAULT '';

-- Backfill the products that already exist, variants included, so a catalog
-- seeded before this migration is searchable immediately.
UPDATE "Product" p
SET "searchText" = nexastore_search_normalize(
  p."name" || ' ' || p."description" || ' ' || p."sku" || ' ' ||
  coalesce(
    (SELECT string_agg(v."sku", ' ') FROM "ProductVariant" v WHERE v."productId" = p."id"),
    ''
  )
);

-- The old index was on the raw concatenation, which no query uses any more.
DROP INDEX IF EXISTS "Product_search_trgm_idx";
CREATE INDEX "Product_searchText_trgm_idx" ON "Product" USING GIN ("searchText" gin_trgm_ops);

-- 2. Carts that a guest can own ----------------------------------------------

ALTER TABLE "Cart" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Cart" ADD COLUMN "guestKey" TEXT;
ALTER TABLE "Cart" ADD COLUMN "expiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Cart_guestKey_key" ON "Cart"("guestKey");
CREATE INDEX "Cart_expiresAt_idx" ON "Cart"("expiresAt");

-- Exactly one owner. A cart with neither is unreachable, and a cart with both is
-- ambiguous the moment the guest signs in.
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_exactly_one_owner" CHECK (
  (("userId" IS NOT NULL)::int + ("guestKey" IS NOT NULL)::int) = 1
);
