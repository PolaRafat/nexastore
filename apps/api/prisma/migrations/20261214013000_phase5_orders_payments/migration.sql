-- Phase 5: orders and payments.
--
--   1. Order numbers come from a sequence, so two checkouts arriving in the same
--      millisecond cannot be handed the same number.
--   2. The order's money has to add up. The service computes it once, and the
--      database refuses to store an order whose parts do not sum to its total.
--   3. A payment can never refund more than it collected.

-- 1. Order numbers -----------------------------------------------------------

-- Starts at 1000 so the first real order reads NX-20261214-001000 and not -000001.
-- A rolled-back checkout burns a number: sequences are not transactional, and a
-- gap in a shop's order numbers is normal, while two orders sharing one is not.
CREATE SEQUENCE "Order_number_seq" AS BIGINT START WITH 1000 INCREMENT BY 1;

-- 2. Order money -------------------------------------------------------------

ALTER TABLE "Order" ADD CONSTRAINT "Order_discount_within_subtotal"
  CHECK ("discount" <= "subtotal");

ALTER TABLE "Order" ADD CONSTRAINT "Order_totals_add_up"
  CHECK ("total" = "subtotal" - "discount" + "shipping");

-- 3. Payment money -----------------------------------------------------------

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_refund_within_amount"
  CHECK ("refundedAmount" >= 0 AND "refundedAmount" <= "amount");

-- Every attempt is a row, and the customer's history lists them by date.
CREATE INDEX "Payment_orderId_createdAt_idx" ON "Payment"("orderId", "createdAt");

-- 4. The order the customer saw ----------------------------------------------

-- Cart lines are listed oldest first, and a receipt should read the same way. The
-- column defaults to 0 so rows written before this migration stay valid.
ALTER TABLE "OrderItem" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
