-- Rules the database enforces itself, so a bug in one endpoint cannot corrupt data.
-- Prisma's schema language cannot express partial unique indexes or CHECK
-- constraints, so they live here as raw SQL and are applied with the schema.

-- One default address per customer.
CREATE UNIQUE INDEX "Address_one_default_per_user"
  ON "Address" ("userId")
  WHERE "isDefault" = true;

-- At most one open payment attempt per order.
CREATE UNIQUE INDEX "Payment_one_open_attempt_per_order"
  ON "Payment" ("orderId")
  WHERE "state" IN ('PENDING', 'AUTHORIZED');

-- Quantities and money are never negative.
ALTER TABLE "CartItem"
  ADD CONSTRAINT "CartItem_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_money_nonnegative" CHECK ("unitPrice" >= 0 AND "lineSubtotal" >= 0);

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_money_nonnegative"
  CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "shipping" >= 0 AND "total" >= 0);

-- A variant's sale price must be a real discount, and stock can never go negative.
ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_price_nonnegative"
  CHECK ("price" >= 0 AND ("salePrice" IS NULL OR ("salePrice" >= 0 AND "salePrice" <= "price")));

ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_stock_nonnegative"
  CHECK ("stockOnHand" >= 0 AND "stockReserved" >= 0 AND "stockReserved" <= "stockOnHand");

ALTER TABLE "Review"
  ADD CONSTRAINT "Review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_percent_range"
  CHECK ("percentBps" IS NULL OR ("percentBps" BETWEEN 1 AND 10000));
