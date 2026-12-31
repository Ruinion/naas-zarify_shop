import '../helpers/disable-expo-lazy-fetch';
import { contactOptions } from '@/lib/contactOptions';

const none = {
  telegram: null,
  whatsapp: null,
  wechatId: null,
  wechatQrUrl: null,
  instagram: null,
  facebook: null,
  telegramChannel: null,
  vkontakte: null,
};

describe('contactOptions — the rows of the «Написать» sheet', () => {
  test('with nothing filled in (or not loaded yet), only the in-app chat', () => {
    expect(contactOptions(undefined, 'Hi')).toEqual([{ kind: 'chat' }]);
    expect(contactOptions(none, 'Hi')).toEqual([{ kind: 'chat' }]);
  });

  test('every filled-in messenger follows the chat, in a fixed order', () => {
    const options = contactOptions(
      {
        ...none,
        telegram: 'naas_zarify',
        whatsapp: '+79991234567',
        wechatId: 'naas-zarify',
        wechatQrUrl: 'https://cdn/qr.webp',
      },
      'Здравствуйте!',
    );
    expect(options.map((o) => o.kind)).toEqual(['chat', 'telegram', 'whatsapp', 'wechat']);
    expect(options[1]).toEqual({ kind: 'telegram', url: 'https://t.me/naas_zarify', handle: '@naas_zarify' });
    expect(options[2]).toMatchObject({ kind: 'whatsapp', phone: '+79991234567' });
    expect(options[2].kind === 'whatsapp' && decodeURIComponent(options[2].url)).toBe(
      'https://wa.me/79991234567?text=Здравствуйте!',
    );
    expect(options[3]).toEqual({ kind: 'wechat', id: 'naas-zarify', qrUrl: 'https://cdn/qr.webp' });
  });

  test('a Telegram phone shows as itself; WeChat with only a QR still shows', () => {
    const options = contactOptions({ ...none, telegram: '+79991234567', wechatQrUrl: 'https://cdn/qr.webp' }, 'Hi');
    expect(options[1]).toMatchObject({ handle: '+79991234567', url: 'https://t.me/+79991234567' });
    expect(options[2]).toEqual({ kind: 'wechat', id: null, qrUrl: 'https://cdn/qr.webp' });
  });
});
