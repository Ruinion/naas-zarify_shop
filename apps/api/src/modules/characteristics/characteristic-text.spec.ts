import { characteristicNameText, characteristicText, characteristicValueText } from '@zarify/shared-types';

/**
 * The characteristic tables keep English in the base column and the other
 * languages beside it. The storefront's filters and product pages pick the
 * buyer's language with this one rule.
 */
describe('characteristic text in the buyer language', () => {
  const colour = { en: 'Red', ru: 'Красный', tr: 'Kırmızı', fa: 'قرمز', es: 'Rojo' };

  test.each([
    ['en', 'Red'],
    ['ru', 'Красный'],
    ['tr', 'Kırmızı'],
    ['fa', 'قرمز'],
    ['es', 'Rojo'],
  ])('%s gets its own column', (lang, expected) => {
    expect(characteristicText(colour, lang)).toBe(expected);
  });

  test.each(['ru', 'fa', 'es'])('a missing %s translation shows the English base', (lang) => {
    expect(characteristicText({ en: 'Viscose' }, lang)).toBe('Viscose');
    expect(characteristicText({ en: 'Viscose', ru: null, tr: null, fa: null, es: null }, lang)).toBe('Viscose');
  });

  test('Persian and Spanish never borrow the Russian', () => {
    const russianOnly = { en: 'Viscose', ru: 'Вискоза' };

    expect(characteristicText(russianOnly, 'fa')).toBe('Viscose');
    expect(characteristicText(russianOnly, 'es')).toBe('Viscose');
  });

  test('Turkish tries the Russian before the English, as the filters always did', () => {
    expect(characteristicText({ en: 'Viscose', ru: 'Вискоза' }, 'tr')).toBe('Вискоза');
    expect(characteristicText({ en: 'Viscose' }, 'tr')).toBe('Viscose');
  });

  test('a blank translation counts as missing', () => {
    // Russian and Turkish cells have no blank check in the database.
    expect(characteristicText({ en: 'Cotton', ru: '' }, 'ru')).toBe('Cotton');
    expect(characteristicText({ en: 'Cotton', ru: '  ', tr: '' }, 'tr')).toBe('Cotton');
    expect(characteristicText({ en: 'Cotton', es: ' ' }, 'es')).toBe('Cotton');
  });

  test('a language the tables do not have gets the English', () => {
    expect(characteristicText(colour, 'de')).toBe('Red');
    expect(characteristicText(colour, '')).toBe('Red');
  });

  test('names and values read their own fields of a product characteristic', () => {
    // As GET /products/:id sends it; variant axes and values use the same names.
    const item = {
      characteristicName: 'Material',
      characteristicNameRu: 'Материал',
      characteristicNameTr: 'Malzeme',
      characteristicNameFa: 'جنس',
      characteristicNameEs: null,
      value: 'Viscose',
      valueRu: 'Вискоза',
      valueTr: null,
      valueFa: 'ویسکوز',
      valueEs: 'Viscosa',
    };

    expect(['ru', 'tr', 'fa', 'es', 'en'].map((lang) => characteristicNameText(item, lang))).toEqual([
      'Материал',
      'Malzeme',
      'جنس',
      'Material',
      'Material',
    ]);
    expect(['ru', 'tr', 'fa', 'es', 'en'].map((lang) => characteristicValueText(item, lang))).toEqual([
      'Вискоза',
      'Вискоза',
      'ویسکوز',
      'Viscosa',
      'Viscose',
    ]);
  });

  test('a filter value from an API older than the Spanish release has no fa/es fields', () => {
    const value = { value: 'Cotton', valueRu: 'Хлопок', valueTr: 'Pamuk' };

    expect(characteristicValueText(value, 'es')).toBe('Cotton');
    expect(characteristicValueText(value, 'tr')).toBe('Pamuk');
  });
});
