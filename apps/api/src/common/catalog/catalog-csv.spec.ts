import { readFileSync } from 'fs';
import * as path from 'path';
import {
  CatalogCsvError,
  buildCatalogTree,
  countCatalogTree,
  parseCatalogCsv,
  parseCsvRecords,
  type CatalogCsvRow,
} from './catalog-csv';

const HEADER =
  'Код;Уровень 1;Уровень 2;Уровень 3;Источник (s=скриншот, p=предложено);Товар на фото (EN);Цвет товара;Имя файла фото;Промпт для генерации';

const row = (over: Partial<CatalogCsvRow>): CatalogCsvRow => ({
  line: 2,
  code: '01.01',
  level1: 'Женская',
  level2: 'Верхняя одежда',
  level3: '',
  photo: '',
  ...over,
});

const problemsOf = (rows: CatalogCsvRow[]): string[] => {
  try {
    buildCatalogTree(rows);
  } catch (err) {
    if (err instanceof CatalogCsvError) return err.problems;
    throw err;
  }
  throw new Error('expected the tree to be rejected');
};

describe('parseCsvRecords', () => {
  it('splits on the delimiter and on CRLF or LF line ends', () => {
    expect(parseCsvRecords('a;b\r\nc;d\ne;f')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
    ]);
  });

  it('keeps delimiters, line breaks and doubled quotes inside quoted fields', () => {
    expect(parseCsvRecords('"a;b";"line\nbreak";"say ""hi"""\n')).toEqual([['a;b', 'line\nbreak', 'say "hi"']]);
  });

  it('drops blank and delimiter-only lines and keeps empty fields', () => {
    expect(parseCsvRecords('a;;c\n\n;;;\n ; \nd;e;\n')).toEqual([
      ['a', '', 'c'],
      ['d', 'e', ''],
    ]);
  });

  it('rejects a quoted field that never closes', () => {
    expect(() => parseCsvRecords('"open;b\nc;d')).toThrow(CatalogCsvError);
  });
});

describe('parseCatalogCsv', () => {
  it('finds the columns by header text, past a BOM, and tidies whitespace', () => {
    const text = `\uFEFF${HEADER}\r\n01.01; Женская ;Верхняя  одежда;;s;jacket;синий;01-01_x.jpg;prompt\r\n`;
    expect(parseCatalogCsv(text)).toEqual([
      { line: 2, code: '01.01', level1: 'Женская', level2: 'Верхняя одежда', level3: '', photo: '01-01_x.jpg' },
    ]);
  });

  it('does not depend on the column order', () => {
    const text = 'Имя файла фото;Уровень 3;Уровень 2;Уровень 1;Код\nf.jpg;Куртки;Верхняя одежда;Женская;01.01.01\n';
    expect(parseCatalogCsv(text)[0]).toMatchObject({ code: '01.01.01', level3: 'Куртки', photo: 'f.jpg' });
  });

  it('names every required column the header lacks', () => {
    expect(() => parseCatalogCsv('Код;Уровень 1\n01.01;Женская\n')).toThrow(
      /no "Уровень 2" column[\s\S]*no "Уровень 3" column[\s\S]*no "Имя файла фото" column/,
    );
  });
});

describe('buildCatalogTree', () => {
  it('nests rows into category › subcategory › type, positioned by their codes', () => {
    const tree = buildCatalogTree([
      row({ code: '02.03', level1: 'Мужская', level2: 'Майки', photo: '02-03.jpg' }),
      row({ code: '01.01.02', level3: 'Пуховики', photo: '01-01-02.jpg' }),
      row({ code: '01.01', photo: '01-01.jpg' }),
      row({ code: '01.01.01', level3: 'Куртки' }),
    ]);

    expect(tree.map((c) => [c.code, c.name, c.sortOrder])).toEqual([
      ['01', 'Женская', 1],
      ['02', 'Мужская', 2],
    ]);
    const outerwear = tree[0].subcategories[0];
    expect(outerwear).toMatchObject({ code: '01.01', name: 'Верхняя одежда', photo: '01-01.jpg', sortOrder: 1 });
    expect(outerwear.leaves).toEqual([
      { code: '01.01.01', name: 'Куртки', photo: null, sortOrder: 1 },
      { code: '01.01.02', name: 'Пуховики', photo: '01-01-02.jpg', sortOrder: 2 },
    ]);
  });

  it('gives a subcategory without children one leaf of its own name and photo', () => {
    const [category] = buildCatalogTree([row({ code: '01.04', level2: 'Туники', photo: '01-04.jpg' })]);
    expect(category.subcategories[0].leaves).toEqual([
      { code: '01.04.00', name: 'Туники', photo: '01-04.jpg', sortOrder: 0 },
    ]);
  });

  it('reports every problem in one go', () => {
    const problems = problemsOf([
      row({ line: 2, code: '1.1' }),
      row({ line: 3, code: '01.01' }),
      row({ line: 4, code: '01.01' }),
      row({ line: 5, code: '01.02', level3: 'Лишнее' }),
      row({ line: 6, code: '01.03.01' }),
      row({ line: 7, code: '01.09.01', level3: 'Без родителя' }),
      row({ line: 8, code: '01.01.01', level2: 'Другое имя', level3: 'Куртки' }),
      row({ line: 9, code: '01.05', level1: 'Женская одежда', level2: 'Туники' }),
      row({ line: 10, code: '01.06', level2: 'Свитера', photo: 'folder/photo.jpg' }),
      row({ line: 11, code: '01.01.00', level3: 'Занято' }),
      row({ line: 12, code: '01.07', level1: '' }),
    ]);

    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^line 2: code "1.1" is not/),
        expect.stringMatching(/^line 4: code 01.01 appears twice/),
        expect.stringMatching(/^line 5: 01.02 is a second-level code but "Уровень 3" is filled in/),
        expect.stringMatching(/^line 6: 01.03.01 is a third-level code but "Уровень 3" is empty/),
        expect.stringMatching(/^line 7: 01.09.01 has no 01.09 row above it/),
        expect.stringMatching(/^line 8: 01.01.01 sits under "Женская \/ Другое имя"/),
        expect.stringMatching(/^line 9: category 01 is "Женская" elsewhere, "Женская одежда" here/),
        expect.stringMatching(/^line 10: photo name "folder\/photo.jpg"/),
        expect.stringMatching(/^line 11: 01.01.00 — the .00 codes are reserved/),
        expect.stringMatching(/^line 12: 01.07 needs both/),
      ]),
    );
    expect(problems).toHaveLength(10);
  });
});

describe('the committed catalog sheet', () => {
  const file = path.resolve(__dirname, '../../../prisma/catalog/catalog-b2b-v2.csv');
  const tree = buildCatalogTree(parseCatalogCsv(readFileSync(file, 'utf8')));

  it('is valid and has the expected shape', () => {
    // 151 typed rows + 42 subcategories that get their own leaf.
    expect(countCatalogTree(tree)).toEqual({ categories: 5, subcategories: 82, leaves: 193 });
    expect(tree.map((c) => c.name)).toEqual(['Женская', 'Мужская', 'Детям', 'Аксессуары', 'Обувь']);
  });

  it('names a photo for every node', () => {
    const subs = tree.flatMap((c) => c.subcategories);
    expect(subs.filter((s) => !s.photo)).toEqual([]);
    expect(subs.flatMap((s) => s.leaves).filter((l) => !l.photo)).toEqual([]);
  });
});
