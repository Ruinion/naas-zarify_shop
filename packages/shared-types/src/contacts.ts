// ─── Buyer contacts: chat messengers + public social networks ───
//
// Admin → Contacts configures two groups for the whole store (guests included):
//   1. Messengers behind «Написать» / in-app chat alternatives
//      (Telegram DM, WhatsApp, WeChat ID + QR)
//   2. Public social badges («Наши соцсети») on home + profile
//      (Instagram, Facebook, Telegram channel, VKontakte)
//
// Empty fields are not offered. Values are stored in canonical form so clients
// only build links. Phones must carry their country code: "8 999…" (Russia)
// and 86… (China) cannot be told apart without a leading "+".

/** What GET /contacts returns. */
export interface ContactChannels {
  // Chat messengers
  telegram: string | null;
  whatsapp: string | null;
  wechatId: string | null;
  wechatQrUrl: string | null;
  // Public social networks (handles / page slugs, no @)
  instagram: string | null;
  facebook: string | null;
  telegramChannel: string | null;
  vkontakte: string | null;
}

/** Editable text fields (QR is a separate upload). */
export type ContactField =
  | 'telegram'
  | 'whatsapp'
  | 'wechatId'
  | 'instagram'
  | 'facebook'
  | 'telegramChannel'
  | 'vkontakte';

export const MESSENGER_FIELDS: readonly ContactField[] = ['telegram', 'whatsapp', 'wechatId'];
export const SOCIAL_FIELDS: readonly ContactField[] = [
  'instagram',
  'facebook',
  'telegramChannel',
  'vkontakte',
];

export const CONTACT_INPUT_MAX = 100;

// E.164: a country code and up to 15 digits in all.
const PHONE_DIGITS = /^\d{7,15}$/;
const PHONE_SEPARATORS = /[\s().-]/g;
// Telegram: 5–32 characters, a letter first, letters, digits and underscores.
const TELEGRAM_USERNAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const TELEGRAM_LINK = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\//i;
// WeChat: 6–20 characters, a letter first, letters, digits, _ and -.
const WECHAT_ID = /^[A-Za-z][A-Za-z0-9_-]{5,19}$/;
// Instagram: 1–30 letters, digits, . and _; no consecutive dots; not ending with .
const INSTAGRAM_USER = /^(?!.*\.\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/;
const INSTAGRAM_LINK = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i;
// Facebook page slug: letters, digits, . and -
const FACEBOOK_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,49}$/;
const FACEBOOK_LINK = /^(?:https?:\/\/)?(?:www\.)?(?:facebook|fb)\.com\//i;
// VK page: short name or idNNNN / clubNNNN / publicNNNN
const VK_SLUG = /^(?:id\d+|club\d+|public\d+|[A-Za-z][A-Za-z0-9._]{1,31})$/;
const VK_LINK = /^(?:https?:\/\/)?(?:www\.)?vk\.com\//i;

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

/**
 * Public Telegram channel/username only — no phone (that belongs on the DM field).
 * "@channel", "t.me/channel" → "channel".
 */
export function normalizeTelegramChannel(input: string): string | null {
  const value = input
    .trim()
    .replace(TELEGRAM_LINK, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '')
    .split(/[?#]/)[0];
  return TELEGRAM_USERNAME.test(value) ? value : null;
}

/** A WeChat ID or a +phone; null otherwise. */
export function normalizeWechatId(input: string): string | null {
  const value = input.trim();
  if (value.startsWith('+')) return normalizeIntlPhone(value);
  return WECHAT_ID.test(value) ? value : null;
}

/** "@shop", "instagram.com/shop/" → "shop". */
export function normalizeInstagram(input: string): string | null {
  const value = input
    .trim()
    .replace(INSTAGRAM_LINK, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '')
    .split(/[?#]/)[0];
  return INSTAGRAM_USER.test(value) ? value : null;
}

/** "facebook.com/NaasZarify" or "NaasZarify" → page slug. */
export function normalizeFacebook(input: string): string | null {
  let value = input.trim().replace(FACEBOOK_LINK, '').replace(/\/+$/, '');
  value = value.split(/[?#]/)[0];
  // Drop profile.php?id=… — require a readable page slug instead.
  if (!value || value.startsWith('profile.php')) return null;
  return FACEBOOK_SLUG.test(value) ? value : null;
}

/** "vk.com/naas" or "club123" → slug. */
export function normalizeVkontakte(input: string): string | null {
  let value = input.trim().replace(VK_LINK, '').replace(/^@/, '').replace(/\/+$/, '');
  value = value.split(/[?#]/)[0];
  return VK_SLUG.test(value) ? value : null;
}

export function normalizeContact(field: ContactField, input: string): string | null {
  switch (field) {
    case 'telegram':
      return normalizeTelegram(input);
    case 'whatsapp':
      return normalizeIntlPhone(input);
    case 'wechatId':
      return normalizeWechatId(input);
    case 'instagram':
      return normalizeInstagram(input);
    case 'facebook':
      return normalizeFacebook(input);
    case 'telegramChannel':
      return normalizeTelegramChannel(input);
    case 'vkontakte':
      return normalizeVkontakte(input);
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

export function instagramUrl(username: string): string {
  return `https://instagram.com/${username}`;
}

export function facebookUrl(slug: string): string {
  return `https://facebook.com/${slug}`;
}

export function telegramChannelUrl(channel: string): string {
  return `https://t.me/${channel}`;
}

export function vkontakteUrl(slug: string): string {
  return `https://vk.com/${slug}`;
}

/** Public social badges («Наши соцсети»), separate from chat messengers. */
export type SocialNetworkKind = 'instagram' | 'facebook' | 'telegramChannel' | 'vkontakte';

export interface SocialNetworkLink {
  kind: SocialNetworkKind;
  url: string;
}

/** Filled-in public social links only, in a stable display order. */
export function socialNetworkLinks(
  channels: ContactChannels | null | undefined,
): SocialNetworkLink[] {
  if (!channels) return [];
  const links: SocialNetworkLink[] = [];
  if (channels.instagram) links.push({ kind: 'instagram', url: instagramUrl(channels.instagram) });
  if (channels.facebook) links.push({ kind: 'facebook', url: facebookUrl(channels.facebook) });
  if (channels.telegramChannel) {
    links.push({ kind: 'telegramChannel', url: telegramChannelUrl(channels.telegramChannel) });
  }
  if (channels.vkontakte) links.push({ kind: 'vkontakte', url: vkontakteUrl(channels.vkontakte) });
  return links;
}
