-- Alfa-Bank RU/BY acquiring (RBS hosted page).
-- Enum values must be committed before any INSERT can reference them
-- (PostgreSQL 55P04), so method rows live in the next migration.

ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'ALFA_BANK_RU';
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'ALFA_BANK_BY';
