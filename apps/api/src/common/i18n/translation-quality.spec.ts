import { isUsableTranslation, translationRejection } from './translation-quality';

describe('translationRejection', () => {
  it('accepts real translations', () => {
    expect(translationRejection('en', 'Black', 'Черный', null)).toBeNull();
    expect(translationRejection('tr', 'Siyah', 'Черный', 'Black')).toBeNull();
    expect(translationRejection('fa', 'سیاه', 'Черный', 'Black')).toBeNull();
  });

  it('rejects a blank answer', () => {
    expect(translationRejection('en', '  ', 'Черный', null)).toBe('blank');
    expect(translationRejection('fa', undefined, 'Черный', null)).toBe('blank');
  });

  it('rejects the source handed back unchanged', () => {
    expect(translationRejection('en', 'Knauf', 'Knauf', null)).toBe('unchanged');
    expect(translationRejection('tr', ' Черный ', 'Черный', null)).toBe('unchanged');
  });

  it('rejects an answer that is still partly Cyrillic', () => {
    expect(translationRejection('en', 'Black Черный', 'Черный', null)).toBe('cyrillic');
  });

  it('rejects a doubled word, the stutter the self-hosted translator produces', () => {
    expect(translationRejection('tr', 'Boyut Boyutu', 'Размер', 'Size')).toBe('doubled-word');
    expect(translationRejection('tr', 'siyah siyah siyah', 'черный', 'black')).toBe('doubled-word');
    expect(translationRejection('fa', 'رنگ رنگی', 'Цвет', 'Colour')).toBe('doubled-word');
  });

  it('does not take a short word that starts the next one for a stutter', () => {
    // A description is full of these; only a near-repeat is the stutter.
    expect(translationRejection('en', 'Plywood for formwork', 'Фанера для опалубки', null)).toBeNull();
    expect(translationRejection('tr', 'Ana anahtar', 'Главный ключ', 'Master key')).toBeNull();
    expect(
      translationRejection('en', 'Material: stainless steel', 'Материал: нержавеющая сталь', null),
    ).toBeNull();
    expect(
      translationRejection('fa', 'ماده: فولاد ضد زنگ', 'Материал: нержавеющая сталь', null),
    ).toBeNull();
  });

  it('rejects Persian without Persian script', () => {
    expect(translationRejection('fa', 'Black', 'Черный', null)).toBe('not-persian');
  });

  it('rejects Turkish that is just the English passed through', () => {
    expect(translationRejection('tr', 'black', 'Черный', 'Black')).toBe('english-echo');
    expect(translationRejection('tr', 'Black', 'Черный', ' Black ')).toBe('english-echo');
  });

  it('cannot tell an English echo without the English', () => {
    expect(translationRejection('tr', 'Black', 'Черный', null)).toBeNull();
  });
});

describe('isUsableTranslation', () => {
  it('is true exactly when there is nothing to reject', () => {
    expect(isUsableTranslation('tr', 'Siyah', 'Черный', 'Black')).toBe(true);
    expect(isUsableTranslation('tr', 'Boyut Boyutu', 'Размер', 'Size')).toBe(false);
    expect(isUsableTranslation('fa', 'Black', 'Черный', null)).toBe(false);
  });
});
