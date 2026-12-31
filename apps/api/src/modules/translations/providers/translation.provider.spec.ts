import { ServiceUnavailableException } from '@nestjs/common';
import { TranslationProvider } from './translation.provider';

const ENV_KEYS = ['TRANSLATE_PROVIDER', 'TRANSLATE_API_KEY', 'YANDEX_FOLDER_ID', 'LIBRETRANSLATE_URL'];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('TranslationProvider', () => {
  const saved: Record<string, string | undefined> = {};
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fetchMock.mockRestore();
  });

  describe('configuration', () => {
    it('is off with nothing set', () => {
      expect(new TranslationProvider().describe()).toEqual({ configured: false, provider: null });
    });

    it('treats an unknown provider name as off', () => {
      process.env.TRANSLATE_PROVIDER = 'deepl';
      process.env.TRANSLATE_API_KEY = 'k';

      expect(new TranslationProvider().isConfigured()).toBe(false);
    });

    it('needs only a URL for libretranslate, no key', () => {
      process.env.TRANSLATE_PROVIDER = 'LibreTranslate';
      process.env.LIBRETRANSLATE_URL = 'http://translator:5000';

      expect(new TranslationProvider().describe()).toEqual({
        configured: true,
        provider: 'libretranslate',
      });
    });

    it('is off for libretranslate without a URL', () => {
      process.env.TRANSLATE_PROVIDER = 'libretranslate';
      process.env.TRANSLATE_API_KEY = 'k';

      expect(new TranslationProvider().isConfigured()).toBe(false);
    });

    it('still needs a folder for yandex', () => {
      process.env.TRANSLATE_PROVIDER = 'yandex';
      process.env.TRANSLATE_API_KEY = 'k';

      expect(new TranslationProvider().isConfigured()).toBe(false);
      process.env.YANDEX_FOLDER_ID = 'f';
      expect(new TranslationProvider().isConfigured()).toBe(true);
    });
  });

  describe('libretranslate', () => {
    beforeEach(() => {
      process.env.TRANSLATE_PROVIDER = 'libretranslate';
      process.env.LIBRETRANSLATE_URL = 'http://translator:5000/';
    });

    it('sends the non-blank texts as one batch and keeps the original order', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ translatedText: ['Black', 'Red'] }));

      const out = await new TranslationProvider().translate(['Черный', ' ', 'Красный'], 'en');

      expect(out).toEqual(['Black', '', 'Red']);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://translator:5000/translate');
      expect(JSON.parse(init.body as string)).toEqual({
        q: ['Черный', 'Красный'],
        source: 'ru',
        target: 'en',
        format: 'text',
      });
    });

    it('passes the API key only when one is set', async () => {
      process.env.TRANSLATE_API_KEY = 'secret';
      fetchMock.mockResolvedValue(jsonResponse({ translatedText: ['سیاه'] }));

      await new TranslationProvider().translate(['Черный'], 'fa');

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string).api_key).toBe('secret');
    });

    it('accepts a single string answer for a single text', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ translatedText: 'Siyah' }));

      await expect(new TranslationProvider().translate(['Черный'], 'tr')).resolves.toEqual(['Siyah']);
    });

    it('does not call the server when every text is blank', async () => {
      await expect(new TranslationProvider().translate(['', '  '], 'en')).resolves.toEqual(['', '']);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('reports a server error as unavailable', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ error: 'boom' }, 500));

      await expect(new TranslationProvider().translate(['Черный'], 'en')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it('reports an unreachable server as unavailable', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));

      await expect(new TranslationProvider().translate(['Черный'], 'en')).rejects.toThrow(
        'Translation provider unreachable: fetch failed',
      );
    });

    it('rejects an answer with the wrong number of results', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ translatedText: ['Black'] }));

      await expect(new TranslationProvider().translate(['Черный', 'Красный'], 'en')).rejects.toThrow(
        'returned 1 results for 2 inputs',
      );
    });
  });

  it('refuses to translate when nothing is configured', async () => {
    await expect(new TranslationProvider().translate(['Черный'], 'en')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
