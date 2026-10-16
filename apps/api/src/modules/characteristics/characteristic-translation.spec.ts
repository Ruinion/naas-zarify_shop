import type { TargetLang } from '../translations/dto/translation.dto';
import {
  fillCharacteristicTranslations,
  isUsableTranslation,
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
  ...over,
});

describe('planRowFills', () => {
  it('fills English, Turkish and Persian for a row with only Russian', () => {
    const fills = planRowFills(row({ id: 'a', ru: 'Черный' }));

    expect(fills.map((f) => f.lang)).toEqual(['en', 'tr', 'fa']);
    expect(fills.every((f) => f.source === 'Черный')).toBe(true);
  });

  it('replaces an English name that is a copy of the Russian', () => {
    const fills = planRowFills(row({ id: 'a', en: 'Черный', ru: 'Черный', tr: 'Siyah', fa: 'سیاه' }));

    expect(fills).toEqual([{ id: 'a', lang: 'en', source: 'Черный', current: 'Черный', english: null }]);
  });

  it('keeps an English name someone wrote, and a Latin one equal to the Russian', () => {
    expect(planRowFills(row({ id: 'a', en: 'Jet black', ru: 'Черный', tr: 'x', fa: 'y' }))).toEqual([]);
    expect(planRowFills(row({ id: 'b', en: 'XL', ru: 'XL', tr: 'XL', fa: 'XL' }))).toEqual([]);
  });

  it('treats whitespace-only Turkish and Persian as missing', () => {
    const fills = planRowFills(row({ id: 'a', en: 'Black', ru: 'Черный', tr: '  ', fa: 'سیاه' }));

    expect(fills).toEqual([{ id: 'a', lang: 'tr', source: 'Черный', current: '  ', english: 'Black' }]);
  });

  it('leaves a row without Russian alone', () => {
    expect(planRowFills(row({ id: 'a', en: 'Color', ru: '  ' }))).toEqual([]);
  });
});

describe('isUsableTranslation', () => {
  it('accepts real translations', () => {
    expect(isUsableTranslation('en', 'Black', 'Черный', null)).toBe(true);
    expect(isUsableTranslation('tr', 'Siyah', 'Черный', 'Black')).toBe(true);
    expect(isUsableTranslation('fa', 'سیاه', 'Черный', 'Black')).toBe(true);
  });

  it('rejects blank, echoed and still-Cyrillic answers', () => {
    expect(isUsableTranslation('en', '  ', 'Черный', null)).toBe(false);
    expect(isUsableTranslation('tr', 'Черный', 'Черный', null)).toBe(false);
    expect(isUsableTranslation('en', 'Black Черный', 'Черный', null)).toBe(false);
  });

  it('rejects a doubled word, the stutter the self-hosted translator produces', () => {
    expect(isUsableTranslation('tr', 'Boyut Boyutu', 'Размер', 'Size')).toBe(false);
    expect(isUsableTranslation('tr', 'siyah siyah siyah', 'черный', 'black')).toBe(false);
    expect(isUsableTranslation('fa', 'رنگ رنگی', 'Цвет', 'Colour')).toBe(false);
    expect(isUsableTranslation('en', 'Material: stainless steel', 'Материал: нержавеющая сталь', null)).toBe(true);
    expect(isUsableTranslation('fa', 'ماده: فولاد ضد زنگ', 'Материал: нержавеющая сталь', null)).toBe(true);
  });

  it('rejects Persian without Persian script', () => {
    expect(isUsableTranslation('fa', 'Black', 'Черный', null)).toBe(false);
  });

  it('rejects Turkish that is just the English passed through', () => {
    expect(isUsableTranslation('tr', 'black', 'Черный', 'Black')).toBe(false);
    expect(isUsableTranslation('tr', 'Black', 'Черный', null)).toBe(true);
  });
});

describe('fillCharacteristicTranslations', () => {
  it('skips a Turkish answer equal to the English produced in the same run', async () => {
    const { store, rows } = memoryStore({ characteristic: [], value: [row({ id: 'v1', ru: 'Черный' })] });
    const pivotEcho: Translator = {
      translate: async (texts, lang) => texts.map(() => ({ en: 'Black', tr: 'Black', fa: 'سیاه' })[lang]),
    };

    const report = await fillCharacteristicTranslations(store, pivotEcho, { dryRun: false });

    expect(rows().value[0]).toMatchObject({ en: 'Black', tr: null, fa: 'سیاه' });
    expect(report.value).toMatchObject({ written: 2, untranslated: 1 });
  });

  it('fills characteristics and values in one batch per language', async () => {
    const { store, rows } = memoryStore({
      characteristic: [row({ id: 'c1', en: 'Цвет', ru: 'Цвет' })],
      value: [row({ id: 'v1', ru: 'Черный' }), row({ id: 'v2', en: 'Red', ru: 'Красный' })],
    });
    const translator = fakeTranslator();

    const report = await fillCharacteristicTranslations(store, translator, { dryRun: false });

    expect(rows().characteristic[0]).toMatchObject({ en: 'Color', tr: 'Renk', fa: 'رنگ' });
    expect(rows().value[0]).toMatchObject({ en: 'Black', tr: 'Siyah', fa: 'سیاه' });
    expect(rows().value[1]).toMatchObject({ en: 'Red', tr: 'Kırmızı', fa: 'قرمز' });
    expect(report.value).toMatchObject({ rows: 2, planned: { en: 1, tr: 2, fa: 2 }, written: 5 });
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

    expect(rows().value[0]).toMatchObject({ en: '', tr: null, fa: null });
    expect(report.value).toMatchObject({ written: 0, untranslated: 3 });
  });

  it('never overwrites a column edited after it was read', async () => {
    const { store, rows } = memoryStore({
      characteristic: [row({ id: 'c1', en: 'Цвет', ru: 'Цвет', tr: 'Renk', fa: 'رنگ' })],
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
    const values = ['Черный', 'Красный', 'Цвет'].map((ru, i) => row({ id: `v${i}`, en: 'x', ru, tr: 'x' }));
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
    expect(report.characteristic.planned).toEqual({ en: 1, tr: 1, fa: 1 });
    expect(lines).toHaveLength(3);
  });
});
