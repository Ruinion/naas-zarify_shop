import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { TargetLang } from '../dto/translation.dto';

const PROVIDERS = ['yandex', 'google', 'libretranslate'] as const;
type ProviderName = (typeof PROVIDERS)[number];

/** Cloud APIs answer a batch in seconds; a hung call must not pin a request thread. */
const CLOUD_TIMEOUT_MS = 30_000;
/**
 * The self-hosted server runs on the shop's own CPU and goes through English
 * for every target, so a batch of product descriptions is far slower.
 */
const LIBRETRANSLATE_TIMEOUT_MS = 120_000;

/**
 * Machine translation, Russian → en/tr/fa/es.
 *
 * Only providers that cover Persian: DeepL, the usual first choice for
 * quality, has no Persian at all and is therefore ruled out for this
 * catalogue. Yandex is the better fit for ru→fa and needs no billing account
 * outside Russia; Google is the fallback. LibreTranslate is the self-hosted
 * option (deploy/translator): no key and no bill, lower quality — its Argos
 * models have no direct ru→tr/fa/es pair, so it goes through English.
 *
 * All are off unless configured. With nothing configured the service reports
 * itself unavailable and every caller degrades to manual entry, which is the
 * only honest behaviour — silently returning the Russian source would write
 * Cyrillic into a Persian column and mark it translated.
 *
 * Configure with one of:
 *   TRANSLATE_PROVIDER=yandex          TRANSLATE_API_KEY=…  YANDEX_FOLDER_ID=…
 *   TRANSLATE_PROVIDER=google          TRANSLATE_API_KEY=…
 *   TRANSLATE_PROVIDER=libretranslate  LIBRETRANSLATE_URL=http://translator:5000
 *                                      (TRANSLATE_API_KEY only if that server requires one)
 */
@Injectable()
export class TranslationProvider {
  private readonly logger = new Logger(TranslationProvider.name);

  private get provider(): ProviderName | null {
    const name = (process.env.TRANSLATE_PROVIDER ?? '').trim().toLowerCase();
    return (PROVIDERS as readonly string[]).includes(name) ? (name as ProviderName) : null;
  }

  private get apiKey(): string {
    return (process.env.TRANSLATE_API_KEY ?? '').trim();
  }

  private get libreTranslateUrl(): string {
    return (process.env.LIBRETRANSLATE_URL ?? '').trim().replace(/\/+$/, '');
  }

  /** True when a provider is configured well enough to be worth calling. */
  isConfigured(): boolean {
    if (this.provider === 'libretranslate') return this.libreTranslateUrl !== '';
    if (!this.provider || !this.apiKey) return false;
    if (this.provider === 'yandex') return (process.env.YANDEX_FOLDER_ID ?? '').trim() !== '';
    return true;
  }

  /** Name of the configured provider, for the admin's status display. */
  describe(): { configured: boolean; provider: string | null } {
    return { configured: this.isConfigured(), provider: this.provider };
  }

  /**
   * Translates one batch of strings, preserving order. Blank entries come back
   * blank without being sent.
   */
  async translate(texts: string[], targetLang: TargetLang): Promise<string[]> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'No translation provider is configured. Set TRANSLATE_PROVIDER (with TRANSLATE_API_KEY or LIBRETRANSLATE_URL), or enter translations by hand.',
      );
    }

    const indexed = texts.map((text, index) => ({ text: text ?? '', index }));
    const sendable = indexed.filter((t) => t.text.trim() !== '');
    if (sendable.length === 0) return texts.map(() => '');

    const translated = await this.call(sendable.map((t) => t.text), targetLang);

    if (translated.length !== sendable.length) {
      throw new ServiceUnavailableException(
        `Translation provider returned ${translated.length} results for ${sendable.length} inputs`,
      );
    }

    const out = texts.map(() => '');
    sendable.forEach((t, i) => {
      out[t.index] = translated[i];
    });
    return out;
  }

  private call(texts: string[], targetLang: TargetLang): Promise<string[]> {
    switch (this.provider) {
      case 'yandex':
        return this.callYandex(texts, targetLang);
      case 'libretranslate':
        return this.callLibreTranslate(texts, targetLang);
      default:
        return this.callGoogle(texts, targetLang);
    }
  }

  private async callLibreTranslate(texts: string[], targetLang: TargetLang): Promise<string[]> {
    // An array `q` comes back as an array `translatedText`, in the same order.
    const json = await this.post<{ translatedText: string[] | string }>(
      `${this.libreTranslateUrl}/translate`,
      {},
      {
        q: texts,
        source: 'ru',
        target: targetLang,
        format: 'text',
        ...(this.apiKey !== '' && { api_key: this.apiKey }),
      },
      LIBRETRANSLATE_TIMEOUT_MS,
    );
    const out = json.translatedText ?? [];
    return Array.isArray(out) ? out : [out];
  }

  private async callYandex(texts: string[], targetLang: TargetLang): Promise<string[]> {
    const body = {
      folderId: (process.env.YANDEX_FOLDER_ID ?? '').trim(),
      texts,
      sourceLanguageCode: 'ru',
      targetLanguageCode: targetLang,
      format: 'PLAIN_TEXT',
    };

    const json = await this.post<{ translations: { text: string }[] }>(
      'https://translate.api.cloud.yandex.net/translate/v2/translate',
      { Authorization: `Api-Key ${this.apiKey}` },
      body,
    );
    return (json.translations ?? []).map((t) => t.text);
  }

  private async callGoogle(texts: string[], targetLang: TargetLang): Promise<string[]> {
    const json = await this.post<{ data: { translations: { translatedText: string }[] } }>(
      `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(this.apiKey)}`,
      {},
      { q: texts, source: 'ru', target: targetLang, format: 'text' },
    );
    return (json.data?.translations ?? []).map((t) => t.translatedText);
  }

  private async post<T>(
    url: string,
    headers: Record<string, string>,
    body: unknown,
    timeoutMs = CLOUD_TIMEOUT_MS,
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        // The body can echo the key back in an error payload, so it is logged
        // at debug and never surfaced to the caller.
        this.logger.debug(`Translation provider ${response.status}: ${await response.text()}`);
        throw new ServiceUnavailableException(
          `Translation provider returned ${response.status}`,
        );
      }

      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(`Translation provider unreachable: ${reason}`);
    } finally {
      clearTimeout(timeout);
    }
  }
}
