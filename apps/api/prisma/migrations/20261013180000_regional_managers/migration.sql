-- Regional managers: each manager works with a set of countries (set by the
-- owner); orders, buyers and chats outside them are hidden from the manager.
ALTER TABLE "users"
  ADD COLUMN "managed_countries" "Country"[] NOT NULL DEFAULT ARRAY[]::"Country"[];

-- Regional chats: every message belongs to one buyer's conversation with the
-- shop, which all managers of the buyer's region share.
ALTER TABLE "chat_messages" ADD COLUMN "buyer_id" TEXT;

-- Existing messages were person to person: the buyer is whichever side is one.
UPDATE "chat_messages" AS m
SET "buyer_id" = CASE
  WHEN (SELECT u."role" FROM "users" u WHERE u."id" = m."sender_id") = 'BUYER' THEN m."sender_id"
  ELSE m."receiver_id"
END;

-- A staff-to-staff message (if any) has no buyer conversation to live in, and
-- a buyer-to-buyer one was never a conversation with the shop: staff must not
-- read text one customer addressed to another.
DELETE FROM "chat_messages" AS m
WHERE m."buyer_id" IS NULL
   OR NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = m."buyer_id" AND u."role" = 'BUYER')
   OR (
     EXISTS (SELECT 1 FROM "users" s WHERE s."id" = m."sender_id" AND s."role" = 'BUYER')
     AND EXISTS (SELECT 1 FROM "users" r WHERE r."id" = m."receiver_id" AND r."role" = 'BUYER')
   );

ALTER TABLE "chat_messages" ALTER COLUMN "buyer_id" SET NOT NULL;
-- A buyer writes to the shop, not to one person: their messages have no
-- receiver (staff messages keep the buyer as theirs). Old ones follow suit.
ALTER TABLE "chat_messages" ALTER COLUMN "receiver_id" DROP NOT NULL;
UPDATE "chat_messages" SET "receiver_id" = NULL WHERE "sender_id" = "buyer_id";

CREATE INDEX "chat_messages_buyer_id_created_at_idx" ON "chat_messages"("buyer_id", "created_at");

ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_buyer_id_fkey"
  FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
