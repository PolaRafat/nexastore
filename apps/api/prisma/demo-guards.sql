-- Guards for the public demo build.
--
-- The admin panel is open to reviewers with a shared demo login. Everything the
-- panel offers is reversible by design (products archive, categories, brands and
-- coupons deactivate, delivered orders cannot change status), except moving money
-- back out of an order. These triggers close that last door so a reviewer can look
-- at every screen without being able to destroy the demo data.
--
-- Apply once against the demo database:
--   psql "$DATABASE_URL" -f prisma/demo-guards.sql
-- Remove them to run a real shop:
--   DROP TRIGGER demo_block_refund ON "Payment";
--   DROP TRIGGER demo_block_refunded_status ON "OrderStatusEvent";
--   DROP FUNCTION demo_block_refund();

CREATE OR REPLACE FUNCTION demo_block_refund() RETURNS trigger AS $$
BEGIN
  IF NEW.state = 'REFUNDED' THEN
    RAISE EXCEPTION 'demo build: refunds are disabled so the demo data stays intact';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS demo_block_refund ON "Payment";
CREATE TRIGGER demo_block_refund
  BEFORE INSERT OR UPDATE ON "Payment"
  FOR EACH ROW EXECUTE FUNCTION demo_block_refund();

DROP TRIGGER IF EXISTS demo_block_refunded_status ON "OrderStatusEvent";
CREATE TRIGGER demo_block_refunded_status
  BEFORE INSERT ON "OrderStatusEvent"
  FOR EACH ROW EXECUTE FUNCTION demo_block_refund();
