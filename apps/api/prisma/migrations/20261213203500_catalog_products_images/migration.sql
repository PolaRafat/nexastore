-- Phase 3: the product catalog.
--
-- Two changes to the shape the API reads:
--   1. ProductImage stops naming Cloudinary. Images are local files for now, and
--      storageKey/url describe whatever storage sits behind the ImageStorage
--      interface. The columns are renamed, not dropped and re-added, so the rows
--      that already exist keep their values.
--   2. Product carries the cheapest and dearest price of its active variants, so
--      the storefront can sort and filter by price against an index instead of
--      joining every variant on every listing request.

-- 1. Image storage
ALTER TABLE "ProductImage" RENAME COLUMN "cloudinaryPublicId" TO "storageKey";
ALTER TABLE "ProductImage" RENAME COLUMN "secureUrl" TO "url";
ALTER INDEX "ProductImage_cloudinaryPublicId_key" RENAME TO "ProductImage_storageKey_key";

-- 2. Price range on the product
ALTER TABLE "Product"
  ADD COLUMN "minPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "maxPrice" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- Backfill from the variants that already exist, so a catalog seeded before this
-- migration still has correct prices.
UPDATE "Product" p
SET "minPrice" = price_range."min", "maxPrice" = price_range."max"
FROM (
  SELECT "productId",
         MIN(COALESCE("salePrice", "price")) AS "min",
         MAX(COALESCE("salePrice", "price")) AS "max"
  FROM "ProductVariant"
  WHERE "isActive" = true
  GROUP BY "productId"
) AS price_range
WHERE p."id" = price_range."productId";

CREATE INDEX "Product_status_minPrice_idx" ON "Product"("status", "minPrice");
CREATE INDEX "Product_status_isFeatured_idx" ON "Product"("status", "isFeatured");

-- 3. Search
-- The storefront search is a case-insensitive "contains" across name, description
-- and sku. A trigram index is what keeps that from becoming a sequential scan of
-- the whole catalog. pg_trgm is a trusted extension, so the database owner can
-- create it without superuser rights.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Product_search_trgm_idx" ON "Product"
  USING GIN (("name" || ' ' || "description" || ' ' || "sku") gin_trgm_ops);
