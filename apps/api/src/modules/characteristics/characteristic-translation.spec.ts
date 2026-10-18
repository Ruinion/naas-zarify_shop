import type { TargetLang } from '../translations/dto/translation.dto';
import {
  fillCharacteristicTranslations,
  planRowFills,
  type CharacteristicKind,
  type CharacteristicTranslationStore,
  type TranslatableRow,
  type Translator,
} from './characteristic-translation';

const DICTIONARY: Record<TargetLang, Record<string, string>> = {
  en: { Черный: 'Black', Цвет: 'Color', Красный: 'Red' },
  tr: { Черный: 'Siyah', Цвет: 'Renk', Красный: 'Kırmızı' },
  fa: { Черный: 'سیاه', Цвет: 'رنگ', Красный: 'قرمز' },
  // "Color" is the English word too, and that is fine in Spanish.
  es: { Черный: 'Negro', Цвет: 'Color', Красный: 'Rojo' },
};

function fakeTranslator(): Translator & { calls: { texts: string[]; lang: TargetLang }[] } {
  const calls: { texts: string[]; lang: TargetLang }[] = [];
  return {
    calls,
    async translate(texts, lang) {
      calls.push({ texts, lang });
      return texts.map((t) => DICTIONARY[lang][t] ?? '');
    },
  };
}

function memoryStore(seed: Record<CharacteristicKind, TranslatableRow[]>) {
  const rows = {
    characteristic: seed.characteristic.map((r) => ({ ...r })),
    value: seed.value.map((r) => ({ ...r })),
  };
  const store: CharacteristicTranslationStore = {
    async list(kind) {
      return rows[kind].map((r) => ({ ...r }));
    },
    async write(kind, id, lang, expected, text) {
      const row = rows[kind].find((r) => r.id === id);
      if (!row || row[lang] !== expected) return false;
      rows[kind] = rows[kind].map((r) => (r.id === id ? { ...r, [lang]: text } : r));
      return true;
    },
  };
  return { store, rows: () => rows };
}

const row = (over: Partial<TranslatableRow> & { id: string }): TranslatableRow => ({
  en: '',
  ru: null,
  tr: null,
  fa: null,
  es: null,
  ...over,
});

describe('planRowFills', () => {
  it('fills English, Turkish, Persian and Spanish for a row with only Russian', () => {
    const fills = planRowFills(row({ id: 'a', ru: 'Черный' }));

    expect(fills.map((f) => f.lang)).toEqual(['en', 'tr', 'fa', 'es']);
    expect(fills.every((f) => f.source === 'Черный')).toBe(true);
  });

  it('replaces an English name that is a copy of the Russian', () => {
    const fills = planRowFills(
      row({ id: 'a', en: 'Черный', ru: 'Черный', tr: 'Siyah', fa: 'سیاه', es: 'Negro' }),
    );

    expect(fills).toEqual([{ id: 'a', lang: 'en', source: 'Черный', current: 'Черный', english: null }]);
  });

  it('keeps an English name someone wrote, and a Latin one equal to the Russian', () => {
    expect(planRowFills(row({ id: 'a', en: 'Jet black', ru: 'Черный', tr: 'x', fa: 'y', es: 'z' }))).toEqual([]);
    expect(planRowFills(row({ id: 'b', en: 'XL', ru: 'XL', tr: 'XL', fa: 'XL', es: 'XL' }))).toEqual([]);
  });

  it('treats whitespace-only Turkish and Persian as missing', () => {
    const fills = planRowFills(row({ id: 'a', en: 'Black', ru: 'Черный', tr: '  ', fa: 'سیاه', es: 'Negro' }));

    expect(fills).toEqual([{ id: 'a', lang: 'tr', source: 'Черный', current: '  ', english: 'Black' }]);
  });

  it('leaves a row without Russian alone', () => {
    expect(planRowFills(row({ id: 'a', en: 'Color', ru: '  ' }))).toEqual([]);
  });

  it('leaves a size, number or brand alone: there is nothing Russian to translate', () => {
    // The pivot once turned "XL" into "XLL"; the English base column already
    // carries these, and every language falls back to it.
    for (const ru of ['XL', '42', 'Nike']) {
      expect(planRowFills(row({ id: 'a', en: ru, ru }))).toEqual([]);
    }
  });
});

describe('fillCharacteristicTranslations', () => {
  it('skips a Turkish answer equal to the English produced in the same run', async () => {
    const { store, rows } = memoryStore({ characteristic: [], value: [row({ id: 'v1', ru: 'Черный' })] });
    const pivotEcho: Translator = {
      translate: async (texts, lang) =>
        texts.map(() => ({ en: 'Black', tr: 'Black', fa: 'سیاه', es: 'Negro' })[lang]),
    };

    const report = await fillCharacteristicTranslations(store, pivotEcho, { dryRun: false });

    expect(rows().value[0]).toMatchObject({ en: 'Black', tr: null, fa: 'سیاه', es: 'Negro' });
    expect(report.value).toMatchObject({ written: 3, untranslated: 1 });
  });

  it('keeps a Spanish name that is the English word, which a Russian fallback would serve worse', async () => {
    const { store, rows } = memoryStore({
      characteristic: [],
      value: [row({ id: 'v1', en: 'Jeans', ru: 'Джинсы', tr: 'Kot', fa: 'شلوار جین' })],
    });
    const translator: Translator = { translate: async (texts) => texts.map(() => 'Jeans') };

    const report = await fillCharacteristicTranslations(store, translator, { dryRun: false });

    expect(rows().value[0].es).toBe('Jeans');
    expect(report.value).toMatchObject({ written: 1, untranslated: 0 });
  });

  it('fills characteristics and values in one batch per language', async () => {
    const { store, rows } = memoryStore({
      characteristic: [row({ id: 'c1', en: 'Цвет', ru: 'Цвет' })],
      value: [row({ id: 'v1', ru: 'Черный' }), row({ id: 'v2', en: 'Red', ru: 'Красный' })],
    });
    const translator = fakeTranslator();

    const report = await fillCharacteristicTranslations(store, translator, { dryRun: false });

    expect(rows().characteristic[0]).toMatchObject({ en: 'Color', tr: 'Renk', fa: 'رنگ', es: 'Color' });
    expect(rows().value[0]).toMatchObject({ en: 'Black', tr: 'Siyah', fa: 'سیاه', es: 'Negro' });
    expect(rows().value[1]).toMatchObject({ en: 'Red', tr: 'Kırmızı', fa: 'قرمز', es: 'Rojo' });
    expect(report.value).toMatchObject({ rows: 2, planned: { en: 1, tr: 2, fa: 2, es: 2 }, written: 7 });
    expect(translator.calls.filter((c) => c.lang === 'tr')).toEqual([
      { texts: ['Цвет'], lang: 'tr' },
      { texts: ['Черный', 'Красный'], lang: 'tr' },
    ]);
  });

  it('does not write a blank or untouched translation', async () => {
    const { store, rows } = memoryStore({
      characteristic: [],
      value: [row({ id: 'v1', ru: 'Неизвестно' })],
    });
    const echo: Translator = { translate: async (texts, lang) => texts.map((t) => (lang === 'en' ? '' : t)) };

    const report = await fillCharacteristicTranslations(store, echo, { dryRun: false });

    expect(rows().value[0]).toMatchObject({ en: '', tr: null, fa: null, es: null });
    expect(report.value).toMatchObject({ written: 0, untranslated: 4 });
  });

  it('never overwrites a column edited after it was read', async () => {
    const { store, rows } = memoryStore({
      characteristic: [row({ id: 'c1', en: 'Цвет', ru: 'Цвет', tr: 'Renk', fa: 'رنگ', es: 'Color' })],
      value: [],
    });
    const racing: Translator = {
      async translate(texts) {
        await store.write('characteristic', 'c1', 'en', 'Цвет', 'Colour');
        return texts.map(() => 'Color');
      },
    };

    const report = await fillCharacteristicTranslations(store, racing, { dryRun: false });

    expect(rows().characteristic[0].en).toBe('Colour');
    expect(report.characteristic).toMatchObject({ written: 0, changedMeanwhile: 1 });
  });

  it('splits large batches', async () => {
    const values = ['Черный', 'Красный', 'Цвет'].map((ru, i) =>
      row({ id: `v${i}`, en: 'x', ru, tr: 'x', es: 'x' }),
    );
    const { store } = memoryStore({ characteristic: [], value: values });
    const translator = fakeTranslator();

    await fillCharacteristicTranslations(store, translator, { dryRun: false, batchSize: 2 });

    expect(translator.calls.map((c) => c.texts.length)).toEqual([2, 1]);
  });

  it('dry run lists the gaps without translating or writing', async () => {
    const { store, rows } = memoryStore({
      characteristic: [row({ id: 'c1', ru: 'Цвет' })],
      value: [],
    });
    const translator = fakeTranslator();
    const lines: string[] = [];

    const report = await fillCharacteristicTranslations(store, translator, {
      dryRun: true,
      log: (l) => lines.push(l),
    });

    expect(translator.calls).toEqual([]);
    expect(rows().characteristic[0].tr).toBeNull();
    expect(report.characteristic.planned).toEqual({ en: 1, tr: 1, fa: 1, es: 1 });
    expect(lines).toHaveLength(4);
  });
});
