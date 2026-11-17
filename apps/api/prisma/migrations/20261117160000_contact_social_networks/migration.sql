-- Public social network badges (Instagram, Facebook, Telegram channel, VK)
-- alongside the existing chat messengers on contact_settings.
ALTER TABLE "contact_settings" ADD COLUMN "instagram" TEXT;
ALTER TABLE "contact_settings" ADD COLUMN "facebook" TEXT;
ALTER TABLE "contact_settings" ADD COLUMN "telegram_channel" TEXT;
ALTER TABLE "contact_settings" ADD COLUMN "vkontakte" TEXT;
