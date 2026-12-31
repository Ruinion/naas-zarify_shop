-- AlterEnum: add CNY value to Currency enum.
-- BEFORE 'RUB' so the enum index stays predictable for downstream consumers.
ALTER TYPE "Currency" ADD VALUE 'CNY' BEFORE 'RUB';
