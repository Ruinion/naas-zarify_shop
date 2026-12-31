import { telegramUrl, whatsappUrl, type ContactChannels } from '@zarify/shared-types';

/** One row of the «Написать» sheet (shared-types/contacts.ts). */
export type ContactOption =
  | { kind: 'chat' }
  | { kind: 'telegram'; url: string; handle: string }
  | { kind: 'whatsapp'; url: string; phone: string }
  | { kind: 'wechat'; id: string | null; qrUrl: string | null };

/**
 * The in-app chat first, then each messenger the owner filled in. WhatsApp
 * opens with `firstMessage` typed in; WeChat has no link, only an ID and a QR.
 */
export function contactOptions(
  channels: ContactChannels | null | undefined,
  firstMessage: string,
): ContactOption[] {
  const options: ContactOption[] = [{ kind: 'chat' }];
  if (channels?.telegram) {
    const handle = channels.telegram.startsWith('+') ? channels.telegram : `@${channels.telegram}`;
    options.push({ kind: 'telegram', url: telegramUrl(channels.telegram), handle });
  }
  if (channels?.whatsapp) {
    options.push({ kind: 'whatsapp', url: whatsappUrl(channels.whatsapp, firstMessage), phone: channels.whatsapp });
  }
  if (channels?.wechatId || channels?.wechatQrUrl) {
    options.push({ kind: 'wechat', id: channels.wechatId, qrUrl: channels.wechatQrUrl });
  }
  return options;
}
