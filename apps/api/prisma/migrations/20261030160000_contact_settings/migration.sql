-- The messengers behind the storefronts' «Написать» button (Telegram,
-- WhatsApp, WeChat ID + QR). One row, written by the owner on first save.
-- CreateTable
CREATE TABLE "contact_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "telegram" TEXT,
    "whatsapp" TEXT,
    "wechat_id" TEXT,
    "wechat_qr_url" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_settings_pkey" PRIMARY KEY ("id")
);
