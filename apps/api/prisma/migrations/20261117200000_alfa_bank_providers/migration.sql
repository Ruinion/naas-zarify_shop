-- Alfa-Bank RU/BY acquiring adapters (RBS hosted page). Methods stay hidden
-- until ALFA_BANK_*_USERNAME + PASSWORD are set in the environment.

ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'ALFA_BANK_RU';
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'ALFA_BANK_BY';

-- Availability also requires the adapter to be registered and configured, so:
--   alfa_bank_ru → only offered once ALFA_BANK_RU_* credentials exist
--   alfa_bank_by → only offered once ALFA_BANK_BY_* credentials exist
INSERT INTO "payment_methods" (
  "id", "code", "provider", "countries", "account_types", "purposes",
  "is_enabled", "sort_order",
  "name", "name_en", "name_tr", "name_fa", "name_es",
  "description", "description_en", "description_tr", "description_fa", "description_es",
  "updated_at"
) VALUES
(
  gen_random_uuid()::text, 'alfa_bank_ru', 'ALFA_BANK_RU', ARRAY['RU']::"Country"[], ARRAY[]::"AccountType"[], ARRAY[]::"PaymentPurpose"[],
  true, 15,
  'Альфа-Банк (карта, СБП)', 'Alfa-Bank (card, SBP)', 'Alfa-Bank (kart, SBP)', 'آلفا بانک (کارت، SBP)', 'Alfa-Bank (tarjeta, SBP)',
  'Оплата через эквайринг Альфа-Банка', 'Paid via Alfa-Bank acquiring', 'Alfa-Bank üzerinden güvenli ödeme', 'پرداخت از طریق آلفا بانک', 'Pago a través de Alfa-Bank',
  CURRENT_TIMESTAMP
),
(
  gen_random_uuid()::text, 'alfa_bank_by', 'ALFA_BANK_BY', ARRAY['BY']::"Country"[], ARRAY[]::"AccountType"[], ARRAY[]::"PaymentPurpose"[],
  true, 15,
  'Альфа-Банк Беларусь', 'Alfa-Bank Belarus', 'Alfa-Bank Belarus', 'آلفا بانک بلاروس', 'Alfa-Bank Bielorrusia',
  'Оплата через эквайринг Альфа-Банка Беларусь', 'Paid via Alfa-Bank Belarus acquiring', 'Alfa-Bank Belarus üzerinden ödeme', 'پرداخت از طریق آلفا بانک بلاروس', 'Pago a través de Alfa-Bank Bielorrusia',
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;
