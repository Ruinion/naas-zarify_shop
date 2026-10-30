// ─── «Написать»: the messengers buyers can reach the shop in ───
//
// The storefronts' floating «Написать» button offers the in-app chat plus
// whichever of these the owner filled in (admin → Contacts); an empty one is
// not offered. One set for the whole store, guests included.
//
// Values are stored in canonical form, so the clients only build links:
//   telegram  — a username without @ ("naas_zarify") or a phone "+79991234567"
//   whatsapp  — a phone "+79991234567"
//   wechatId  — a WeChat ID ("naas-zarify") or a phone; WeChat has no link that
//               opens a chat, so buyers copy the ID or scan the QR picture.
// Phones must carry their country code: "8 999…" is a Russian habit, but 86…
// is China, so a leading 8 cannot be rewritten safely.

/** What GET /contacts returns. */
export interface ContactChannels {
  telegram: string | null;
  whatsapp: string | null;
  wechatId: string | null;
  wechatQrUrl: string | null;
}

export type ContactField = 'telegram' | 'whatsapp' | 'wechatId';

export const CONTACT_INPUT_MAX = 100;

// E.164: a country code and up to 15 digits in all.
const PHONE_DIGITS = /^\d{7,15}$/;
const PHONE_SEPARATORS = /[\s().-]/g;
// Telegram: 5–32 characters, a letter first, letters, digits and underscores.
const TELEGRAM_USERNAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const TELEGRAM_LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\//i;
// WeChat: 6–20 characters, a letter first, letters, digits, _ and -.
const WECHAT_ID = /^[A-Za-z][A-Za-z0-9_-]{5,19}$/;

/** Persian (۰–۹) and Arabic-Indic (٠–٩) digits, as a Persian keyboard types them, → 0–9. */
function asciiDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * "+7 (999) 123-45-67" → "+79991234567"; null without a "+" country code.
 * Any country, unlike sign-up's normalizePhone (registration.ts), which knows RU/BY.
 */
export function normalizeIntlPhone(input: string): string | null {
  const value = asciiDigits(input.trim());
  if (!value.startsWith('+')) return null;
  const digits = value.slice(1).replace(PHONE_SEPARATORS, '');
  return PHONE_DIGITS.test(digits) ? `+${digits}` : null;
}

/** "@naas_zarify", "t.me/naas_zarify" or a +phone → canonical form; null when it is none of those. */
export function normalizeTelegram(input: string): string | null {
  const value = input.trim().replace(TELEGRAM_LINK, '').replace(/^@/, '').replace(/\/+$/, '');
  if (value.startsWith('+')) return normalizeIntlPhone(value);
  return TELEGRAM_USERNAME.test(value) ? value : null;
}

/** A WeChat ID or a +phone; null otherwise. */
export function normalizeWechatId(input: string): string | null {
  const value = input.trim();
  if (value.startsWith('+')) return normalizeIntlPhone(value);
  return WECHAT_ID.test(value) ? value : null;
}

export function normalizeContact(field: ContactField, input: string): string | null {
  switch (field) {
    case 'telegram':
      return normalizeTelegram(input);
    case 'whatsapp':
      return normalizeIntlPhone(input);
    case 'wechatId':
      return normalizeWechatId(input);
  }
}

/** Opens the chat in the Telegram app (or its web page). A phone works when its owner allows it. */
export function telegramUrl(telegram: string): string {
  return `https://t.me/${telegram}`;
}

/** Opens a WhatsApp chat with the number, with `text` typed in when given. */
export function whatsappUrl(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/^\+/, '')}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
