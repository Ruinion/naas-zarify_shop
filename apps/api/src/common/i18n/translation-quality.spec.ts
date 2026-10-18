import { hasRussianText, isUsableTranslation, translationRejection } from './translation-quality';

describe('hasRussianText', () => {
  it('is true only when there is Russian to translate', () => {
    expect(hasRussianText('Штаны и брюки')).toBe(true);
    expect(hasRussianText('Кроссовки Nike')).toBe(true);
    // Sizes, numbers and brands come back unchanged at best and mangled at
    // worst ("XL" → "XLL"), so they are not sent at all.
    for (const source of ['XL', '42', 'Nike', '3XL']) expect(hasRussianText(source)).toBe(false);
  });
});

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

  it('rejects a name that is one phrase twice around a conjunction', () => {
    // "Штаны и брюки" (two Russian words for trousers) comes back as the same
    // word twice in every target language.
    expect(translationRejection('es', 'Pantalones y pantalones', 'Штаны и брюки', 'Trousers')).toBe(
      'doubled-word',
    );
    expect(translationRejection('fa', 'شلوار و شلوار', 'Штаны и брюки', null)).toBe('doubled-word');
    expect(translationRejection('en', 'Scarves and scarves', 'Шарфы и платки', null)).toBe('doubled-word');
    // Different halves are a real pair, and a repeated colour word is fine.
    expect(translationRejection('es', 'Vestidos y vestidos de sol', 'Платья и сарафаны', null)).toBeNull();
    expect(
      translationRejection('es', 'Zapatos de punto, gris claro con suela gris-azul', 'Кроссовки', null),
    ).toBeNull();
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

  it('rejects Persian with Latin words left in — untranslated or made up', () => {
    // All from the first production run: "download the game Hoody and Cardigans".
    expect(translationRejection('fa', 'دانلود بازی Hoody and Cardigans', 'Худи и кардиганы', null)).toBe(
      'latin-in-persian',
    );
    expect(translationRejection('fa', 'پیراهن های Flannel', 'Фланелевые рубашки', null)).toBe(
      'latin-in-persian',
    );
    expect(translationRejection('fa', 'اسباب بازی ها', 'Игрушки', 'Toys')).toBeNull();
  });

  it('rejects Turkish that is just the English passed through', () => {
    expect(translationRejection('tr', 'black', 'Черный', 'Black')).toBe('english-echo');
    expect(translationRejection('tr', 'Black', 'Черный', ' Black ')).toBe('english-echo');
  });

  it('rejects Turkish that carries a word of the English over', () => {
    // Half-translated: "Blouse ve gömlekler", "Barefoots ve sandals".
    expect(
      translationRejection('tr', 'Blouse ve gömlekler', 'Блузки и рубашки', 'Blouse and shirts'),
    ).toBe('english-echo');
    expect(translationRejection('tr', 'Down ceketler', 'Пуховики', 'Down jackets')).toBe(
      'english-echo',
    );
    expect(translationRejection('tr', 'Ev için', 'Для дома', 'For home')).toBeNull();
    expect(translationRejection('tr', 'Çocuklar', 'Детям', 'Children')).toBeNull();
  });

  it('holds Spanish to the rules that do not depend on the language', () => {
    // Spanish reuses English fashion words ("Jeans", "Top"), and an empty cell
    // falls back to Russian, which serves a Spanish buyer worse than English.
    expect(translationRejection('es', 'Jeans', 'Джинсы', 'Jeans')).toBeNull();
    expect(translationRejection('es', 'Blusas y camisas', 'Блузки и рубашки', 'Blouses and shirts')).toBeNull();
    expect(translationRejection('es', 'Talla Tallas', 'Размер', 'Size')).toBe('doubled-word');
    expect(translationRejection('es', 'Ропа', 'Одежда', 'Clothes')).toBe('cyrillic');
    expect(translationRejection('es', 'Одежда', 'Одежда', null)).toBe('unchanged');
  });

  it('holds running text only to the whole-text rules', () => {
    // A description shares words like "modern" or "metal" with its English and
    // carries "LED" or "USB" in Persian; only a name is short enough for that
    // to mean the English was carried over.
    expect(
      translationRejection(
        'tr',
        'Modern tasarımlı metal raf',
        'Современная металлическая полка',
        'Modern metal shelf',
        'text',
      ),
    ).toBeNull();
    expect(translationRejection('fa', 'لامپ LED برای خانه', 'Светодиодная лампа', null, 'text')).toBeNull();
    expect(
      translationRejection('tr', 'Modern metal shelf', 'Современная полка', 'Modern metal shelf', 'text'),
    ).toBe('english-echo');
    expect(translationRejection('fa', 'Black', 'Черный', null, 'text')).toBe('not-persian');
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
