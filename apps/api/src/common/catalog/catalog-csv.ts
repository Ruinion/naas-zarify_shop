/**
 * The owner's catalog spreadsheet (prisma/catalog/catalog-b2b-*.csv) read into
 * the shop's three-level tree.
 *
 * One row per subcategory ("01.02") or sub-subcategory ("01.02.03"); the
 * top-level category has no row of its own and is named by the "Уровень 1"
 * column of its children. The code is the node's identity: the import matches
 * on it, and its last segment is the node's position among its siblings.
 *
 * Products can only hang off a sub-subcategory, so a subcategory the sheet
 * gives no children (Туники, Джинсы…) gets one leaf of its own name, coded
 * "<code>.00". The apps open such a subcategory straight into its products.
 */

export const CATALOG_CSV_DELIMITER = ';';

/** Suffix of the leaf made for a subcategory that has no children in the sheet. */
export const OWN_LEAF_SUFFIX = '00';

const CODE_RE = /^\d{2}\.\d{2}(\.\d{2})?$/;
/** Becomes an object key under catalog/ in the bucket, so no paths or spaces. */
const PHOTO_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpe?g|png|webp)$/i;

/** Header prefixes of the columns the import reads; the others are ignored. */
const COLUMNS = {
  code: 'Код',
  level1: 'Уровень 1',
  level2: 'Уровень 2',
  level3: 'Уровень 3',
  photo: 'Имя файла фото',
} as const;

type ColumnKey = keyof typeof COLUMNS;

export interface CatalogCsvRow {
  /** 1-based line in the file, for error messages. */
  line: number;
  code: string;
  level1: string;
  level2: string;
  level3: string;
  photo: string;
}

export interface CatalogLeafSpec {
  code: string;
  name: string;
  photo: string | null;
  sortOrder: number;
}

export interface CatalogSubcategorySpec extends CatalogLeafSpec {
  leaves: CatalogLeafSpec[];
}

export interface CatalogCategorySpec {
  code: string;
  name: string;
  sortOrder: number;
  subcategories: CatalogSubcategorySpec[];
}

/** Every problem in the sheet at once, so one fix-up pass is enough. */
export class CatalogCsvError extends Error {
  constructor(readonly problems: string[]) {
    super(`The catalog CSV has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
    this.name = 'CatalogCsvError';
  }
}

/**
 * RFC 4180 records with a configurable delimiter: quoted fields may hold the
 * delimiter, line breaks and doubled quotes. Spreadsheet exports quote a field
 * only when they must, so the owner's next version may well need it.
 */
export function parseCsvRecords(text: string, delimiter = CATALOG_CSV_DELIMITER): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (quoted) throw new CatalogCsvError(['a quoted field is never closed']);
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  // Blank lines, and the ";;;;;;" rows spreadsheets leave after the data, carry nothing.
  return records.filter((r) => r.some((field) => field.trim() !== ''));
}

const clean = (value: string | undefined): string => (value ?? '').replace(/\s+/g, ' ').trim();

/** The rows of the sheet, columns located by their header text. */
export function parseCatalogCsv(text: string): CatalogCsvRow[] {
  const records = parseCsvRecords(text.replace(/^\uFEFF/, ''));
  if (records.length === 0) throw new CatalogCsvError(['the file is empty']);

  const header = records[0].map(clean);
  const index = {} as Record<ColumnKey, number>;
  const missing: string[] = [];
  for (const key of Object.keys(COLUMNS) as ColumnKey[]) {
    const at = header.findIndex((h) => h.startsWith(COLUMNS[key]));
    if (at === -1) missing.push(`no "${COLUMNS[key]}" column in the header`);
    index[key] = at;
  }
  if (missing.length > 0) throw new CatalogCsvError(missing);

  return records.slice(1).map((record, i) => ({
    line: i + 2,
    code: clean(record[index.code]),
    level1: clean(record[index.level1]),
    level2: clean(record[index.level2]),
    level3: clean(record[index.level3]),
    photo: clean(record[index.photo]),
  }));
}

const position = (code: string): number => Number(code.slice(code.lastIndexOf('.') + 1));

/**
 * The tree the rows describe, ordered by code. Throws CatalogCsvError listing
 * every inconsistency: malformed or repeated codes, a row whose level columns
 * do not match its code, a child whose parent row is missing or named
 * differently, one category code carrying two names, unusable photo names.
 */
export function buildCatalogTree(rows: CatalogCsvRow[]): CatalogCategorySpec[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const subRows = new Map<string, CatalogCsvRow>();
  const leafRows: CatalogCsvRow[] = [];

  const photoOf = (row: CatalogCsvRow): string | null => {
    if (row.photo === '') return null;
    if (PHOTO_FILE_RE.test(row.photo)) return row.photo;
    problems.push(`line ${row.line}: photo name "${row.photo}" is not a plain .jpg/.png/.webp file name`);
    return null;
  };

  for (const row of rows) {
    const where = `line ${row.line}`;
    if (!CODE_RE.test(row.code)) {
      problems.push(`${where}: code "${row.code}" is not NN.NN or NN.NN.NN`);
      continue;
    }
    if (seen.has(row.code)) {
      problems.push(`${where}: code ${row.code} appears twice`);
      continue;
    }
    seen.add(row.code);
    if (row.level1 === '' || row.level2 === '') {
      problems.push(`${where}: ${row.code} needs both "Уровень 1" and "Уровень 2"`);
      continue;
    }
    const isLeaf = row.code.length === 8;
    if (isLeaf && row.level3 === '') {
      problems.push(`${where}: ${row.code} is a third-level code but "Уровень 3" is empty`);
    } else if (!isLeaf && row.level3 !== '') {
      problems.push(`${where}: ${row.code} is a second-level code but "Уровень 3" is filled in`);
    } else if (isLeaf && row.code.endsWith(`.${OWN_LEAF_SUFFIX}`)) {
      problems.push(`${where}: ${row.code} — the .${OWN_LEAF_SUFFIX} codes are reserved for generated leaves`);
    } else if (isLeaf) {
      leafRows.push(row);
    } else {
      subRows.set(row.code, row);
    }
  }

  const categories = new Map<string, CatalogCategorySpec>();
  const subcategories = new Map<string, CatalogSubcategorySpec>();
  const sortedSubs = [...subRows.values()].sort((a, b) => a.code.localeCompare(b.code));

  for (const row of sortedSubs) {
    const catCode = row.code.slice(0, 2);
    let category = categories.get(catCode);
    if (!category) {
      category = { code: catCode, name: row.level1, sortOrder: Number(catCode), subcategories: [] };
      categories.set(catCode, category);
    } else if (category.name !== row.level1) {
      problems.push(`line ${row.line}: category ${catCode} is "${category.name}" elsewhere, "${row.level1}" here`);
    }
    const sub: CatalogSubcategorySpec = {
      code: row.code,
      name: row.level2,
      photo: photoOf(row),
      sortOrder: position(row.code),
      leaves: [],
    };
    subcategories.set(row.code, sub);
    category.subcategories.push(sub);
  }

  for (const row of [...leafRows].sort((a, b) => a.code.localeCompare(b.code))) {
    const parentCode = row.code.slice(0, 5);
    const parent = subcategories.get(parentCode);
    const parentRow = subRows.get(parentCode);
    if (!parent || !parentRow) {
      problems.push(`line ${row.line}: ${row.code} has no ${parentCode} row above it`);
      continue;
    }
    if (parentRow.level1 !== row.level1 || parentRow.level2 !== row.level2) {
      problems.push(
        `line ${row.line}: ${row.code} sits under "${row.level1} / ${row.level2}", ` +
          `but ${parentCode} is "${parentRow.level1} / ${parentRow.level2}"`,
      );
      continue;
    }
    parent.leaves.push({ code: row.code, name: row.level3, photo: photoOf(row), sortOrder: position(row.code) });
  }

  if (problems.length > 0) throw new CatalogCsvError(problems);

  // A subcategory with no children still needs somewhere for products to go.
  for (const sub of subcategories.values()) {
    if (sub.leaves.length === 0) {
      sub.leaves.push({ code: `${sub.code}.${OWN_LEAF_SUFFIX}`, name: sub.name, photo: sub.photo, sortOrder: 0 });
    }
  }
  return [...categories.values()];
}

/** Node counts per level, for logs. */
export function countCatalogTree(tree: CatalogCategorySpec[]): {
  categories: number;
  subcategories: number;
  leaves: number;
} {
  const subs = tree.flatMap((c) => c.subcategories);
  return {
    categories: tree.length,
    subcategories: subs.length,
    leaves: subs.reduce((n, s) => n + s.leaves.length, 0),
  };
}
