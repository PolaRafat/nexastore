-- A REVIEWER reads the admin panel and changes nothing: the account the public
-- README documents. IF NOT EXISTS so the statement is safe on a database where
-- the label was added by hand before this migration existed.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'REVIEWER';
