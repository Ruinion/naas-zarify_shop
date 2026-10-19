-- In-app account deletion: when a buyer with past orders deletes the account,
-- the row stays (orders must keep a buyer for accounting) with the personal
-- data erased and this timestamp set. Buyers without orders are deleted outright.
ALTER TABLE "users" ADD COLUMN "deleted_at" TIMESTAMP(3);
