import { blankToNull } from './blank';
import { parseLang } from './lang';
import { columnFor, pickList, pickText } from './pick';

describe('parseLang', () => {
  test('reads the first tag of Accept-Language', () => {
    expect(parseLang('fa')).toBe('fa');
    expect(parseLang('tr,en;q=0.9')).toBe('tr');
  });

  test('drops the region and ignores case', () => {
    expect(parseLang('fa-IR')).toBe('fa');
    expect(parseLang('EN-GB')).toBe('en');
  });

  test('lets the query parameter override the header', () => {
    // The admin pins ?lang=ru so a manager always edits against the source.
    expect(parseLang('fa', 'ru')).toBe('ru');
    expect(parseLang('ru', 'fa')).toBe('fa');
  });

  test('falls through to the header when the override is unusable', () => {
    expect(parseLang('tr', '')).toBe('tr');
    expect(parseLang('tr', 'klingon')).toBe('tr');
  });

  test('falls back to the source language rather than failing', () => {
    expect(parseLang()).toBe('ru');
    expect(parseLang('')).toBe('ru');
    expect(parseLang('de')).toBe('ru');
    expect(parseLang('*')).toBe('ru');
  });
});

describe('pickText', () => {
  const row = {
    name: 'Гвозди строительные',
    nameEn: 'Construction nails',
    nameTr: null,
    nameFa: 'میخ ساختمانی',
  };

  test('returns the requested language when it is translated', () => {
    expect(pickText(row, 'name', 'fa')).toEqual({ value: 'میخ ساختمانی', lang: 'fa' });
    expect(pickText(row, 'name', 'en')).toEqual({ value: 'Construction nails', lang: 'en' });
  });

  test('returns the source for the source language without touching a sibling', () => {
    expect(pickText(row, 'name', 'ru')).toEqual({ value: 'Гвозди строительные', lang: 'ru' });
  });

  test('falls back to the source and says so when untranslated', () => {
    // Turkish is null here — the caller needs lang: 'ru' to know the string it
    // got is Cyrillic and left-to-right.
    expect(pickText(row, 'name', 'tr')).toEqual({ value: 'Гвозди строительные', lang: 'ru' });
  });

  test('treats a missing column like an untranslated one', () => {
    expect(pickText({ name: 'Ведро' }, 'name', 'fa')).toEqual({ value: 'Ведро', lang: 'ru' });
  });

  test('treats a blank translation as untranslated', () => {
    // The CHECK constraints keep these out of the table, but a row read before
    // the migration ran, or written by hand, must not blank out a name.
    const blank = { name: 'Ведро', nameFa: '   ' };

    expect(pickText(blank, 'name', 'fa')).toEqual({ value: 'Ведро', lang: 'ru' });
  });

  test('never chains one translation to another', () => {
    // Turkish missing must not borrow the English string.
    expect(pickText(row, 'name', 'tr').value).not.toBe('Construction nails');
  });

  test('resolves a description the same way as a name', () => {
    const product = { description: 'Описание', descriptionEn: 'Description' };

    expect(pickText(product, 'description', 'en')).toEqual({
      value: 'Description',
      lang: 'en',
    });
  });
});

describe('pickList', () => {
  const row = {
    keywords: ['гвозди', 'крепёж'],
    keywordsEn: ['nails', 'fasteners'],
    keywordsFa: [],
  };

  test('returns the requested language when it has keywords', () => {
    expect(pickList(row, 'keywords', 'en')).toEqual(['nails', 'fasteners']);
  });

  test('returns the source for the source language', () => {
    expect(pickList(row, 'keywords', 'ru')).toEqual(['гвозди', 'крепёж']);
  });

  test('treats an empty array as untranslated', () => {
    // Otherwise a product with no Persian keywords would drop out of search
    // entirely instead of staying findable by its Russian ones.
    expect(pickList(row, 'keywords', 'fa')).toEqual(['гвозди', 'крепёж']);
    expect(pickList(row, 'keywords', 'tr')).toEqual(['гвозди', 'крепёж']);
  });

  test('survives a row whose source array is absent', () => {
    expect(pickList({ keywords: undefined as unknown as string[] }, 'keywords', 'ru')).toEqual([]);
  });
});

describe('blankToNull', () => {
  test('keeps a real translation, trimmed', () => {
    expect(blankToNull('میخ')).toBe('میخ');
    expect(blankToNull('  میخ  ')).toBe('میخ');
  });

  test('turns a cleared field into NULL', () => {
    // A manager clearing the input sends '', which would otherwise count as
    // translated everywhere and violate the *_not_blank CHECK constraints.
    expect(blankToNull('')).toBeNull();
    expect(blankToNull('   ')).toBeNull();
    expect(blankToNull(undefined)).toBeNull();
    expect(blankToNull(null)).toBeNull();
  });
});

describe('columnFor', () => {
  test('maps a field and language to the schema column', () => {
    expect(columnFor('name', 'fa')).toBe('nameFa');
    expect(columnFor('description', 'tr')).toBe('descriptionTr');
    expect(columnFor('keywords', 'en')).toBe('keywordsEn');
  });

  test('maps the source language to the bare field', () => {
    expect(columnFor('name', 'ru')).toBe('name');
  });
});
