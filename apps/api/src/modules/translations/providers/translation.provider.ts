import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { TargetLang } from '../dto/translation.dto';

/**
 * Machine translation, Russian → en/tr/fa.
 *
 * Two providers because they are the two that actually cover Persian: DeepL,
 * the usual first choice for quality, has no Persian at all and is therefore
 * ruled out for this catalogue. Yandex is the better fit for ru→fa and needs
 * no billing account outside Russia; Google is the fallback.
 *
 * Both are off unless configured. With no credentials the service reports
 * itself unavailable and every caller degrades to manual entry, which is the
 * only honest behaviour — silently returning the Russian source would write
 * Cyrillic into a Persian column and mark it translated.
 *
 * Configure with either:
 *   TRANSLATE_PROVIDER=yandex  TRANSLATE_API_KEY=…  YANDEX_FOLDER_ID=…
 *   TRANSLATE_PROVIDER=google  TRANSLATE_API_KEY=…
 */
@Injectable()
export class TranslationProvider {
  private readonly logger = new Logger(TranslationProvider.name);

  private get provider(): 'yandex' | 'google' | null {
    const name = (process.env.TRANSLATE_PROVIDER ?? '').trim().toLowerCase();
    return name === 'yandex' || name === 'google' ? name : null;
  }

  private get apiKey(): string {
    return (process.env.TRANSLATE_API_KEY ?? '').trim();
  }

  /** True when a provider is configured well enough to be worth calling. */
  isConfigured(): boolean {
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
        'No translation provider is configured. Set TRANSLATE_PROVIDER and TRANSLATE_API_KEY, or enter translations by hand.',
      );
    }

    const indexed = texts.map((text, index) => ({ text: text ?? '', index }));
    const sendable = indexed.filter((t) => t.text.trim() !== '');
    if (sendable.length === 0) return texts.map(() => '');

    const translated =
      this.provider === 'yandex'
        ? await this.callYandex(sendable.map((t) => t.text), targetLang)
        : await this.callGoogle(sendable.map((t) => t.text), targetLang);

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
  ): Promise<T> {
    // 30s: a batch of 50 product descriptions is a slow call, and a hung one
    // must not pin a request thread until the proxy gives up.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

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
