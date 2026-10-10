import { buildCatalogTree, type CatalogCsvRow } from './catalog-csv';
import {
  NO_PHOTOS,
  importCatalog,
  summarizeCatalogImport,
  type CatalogLevel,
  type CatalogNodeWrite,
  type CatalogPhotos,
  type CatalogRepository,
  type ExistingCatalogNode,
} from './catalog-import';

/** The three catalog tables in memory, plus a log of every write. */
class MemoryCatalog implements CatalogRepository {
  readonly tables: Record<CatalogLevel, ExistingCatalogNode[]> = {
    category: [],
    subcategory: [],
    subSubcategory: [],
  };
  writes = 0;
  private nextId = 1;

  async findByCodes(level: CatalogLevel, codes: string[]): Promise<ExistingCatalogNode[]> {
    return this.tables[level].filter((n) => codes.includes(n.code)).map((n) => ({ ...n }));
  }

  async create(level: CatalogLevel, data: CatalogNodeWrite): Promise<{ id: string }> {
    this.writes += 1;
    const id = `${level}-${this.nextId++}`;
    this.tables[level].push({ id, ...data });
    return { id };
  }

  async update(level: CatalogLevel, id: string, data: Partial<CatalogNodeWrite>): Promise<void> {
    this.writes += 1;
    const node = this.tables[level].find((n) => n.id === id);
    if (!node) throw new Error(`no ${level} ${id}`);
    Object.assign(node, data);
  }

  node(level: CatalogLevel, code: string): ExistingCatalogNode {
    const node = this.tables[level].find((n) => n.code === code);
    if (!node) throw new Error(`no ${level} ${code}`);
    return node;
  }
}

const BASE = 'https://storage.example/bucket/catalog/';
const photosIn = (...files: string[]): CatalogPhotos => ({
  urlFor: (file) => (files.includes(file) ? BASE + file : null),
  isCatalogUrl: (url) => url.startsWith(BASE),
});

const row = (code: string, level2: string, level3 = '', photo = ''): CatalogCsvRow => ({
  line: 0,
  code,
  level1: 'Женская',
  level2,
  level3,
  photo,
});

const SHEET = [
  row('01.01', 'Верхняя одежда', '', 'outerwear.jpg'),
  row('01.01.01', 'Верхняя одежда', 'Куртки', 'jackets.jpg'),
  row('01.01.02', 'Верхняя одежда', 'Пуховики', 'down.jpg'),
  row('01.04', 'Туники', '', 'tunics.jpg'),
];

describe('importCatalog', () => {
  it('creates the whole tree on an empty database, parents before children', async () => {
    const db = new MemoryCatalog();
    const report = await importCatalog(buildCatalogTree(SHEET), db, { dryRun: false, photos: NO_PHOTOS });

    expect(report.created).toEqual({ category: 1, subcategory: 2, subSubcategory: 3 });
    expect(db.node('category', '01')).toMatchObject({ name: 'Женская', sortOrder: 1, parentId: null, iconUrl: null });
    const outerwear = db.node('subcategory', '01.01');
    expect(outerwear.parentId).toBe(db.node('category', '01').id);
    expect(db.node('subSubcategory', '01.01.02')).toMatchObject({ name: 'Пуховики', parentId: outerwear.id });
    // The childless subcategory's generated leaf.
    expect(db.node('subSubcategory', '01.04.00')).toMatchObject({
      name: 'Туники',
      parentId: db.node('subcategory', '01.04').id,
    });
    expect(report.changes[0]).toBe('+ category 01 "Женская"');
  });

  it('changes nothing when run again on the same sheet', async () => {
    const db = new MemoryCatalog();
    const tree = buildCatalogTree(SHEET);
    await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });
    const writesAfterFirst = db.writes;

    const report = await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });

    expect(db.writes).toBe(writesAfterFirst);
    expect(report.changes).toEqual([]);
    expect(report.unchanged).toEqual({ category: 1, subcategory: 2, subSubcategory: 3 });
  });

  it('applies a renamed or reordered row of the next sheet in place', async () => {
    const db = new MemoryCatalog();
    await importCatalog(buildCatalogTree(SHEET), db, { dryRun: false, photos: NO_PHOTOS });
    const jacketsId = db.node('subSubcategory', '01.01.01').id;

    const next = buildCatalogTree([
      ...SHEET.filter((r) => r.code !== '01.01.01'),
      row('01.01.01', 'Верхняя одежда', 'Куртки и бомберы', 'jackets.jpg'),
    ]);
    const report = await importCatalog(next, db, { dryRun: false, photos: NO_PHOTOS });

    expect(db.node('subSubcategory', '01.01.01')).toMatchObject({ id: jacketsId, name: 'Куртки и бомберы' });
    expect(report.updated.subSubcategory).toBe(1);
    expect(report.changes).toEqual(['~ type 01.01.01 "Куртки и бомберы": renamed from "Куртки"']);
  });

  it('never deletes, and never touches nodes that have no code', async () => {
    const db = new MemoryCatalog();
    await importCatalog(buildCatalogTree(SHEET), db, { dryRun: false, photos: NO_PHOTOS });
    db.tables.category.push({ id: 'manual', code: '', name: 'Сделано в админке', sortOrder: 9, parentId: null, iconUrl: null });

    await importCatalog(buildCatalogTree(SHEET.slice(0, 2)), db, { dryRun: false, photos: NO_PHOTOS });

    expect(db.tables.subSubcategory.map((n) => n.code)).toEqual(['01.01.01', '01.01.02', '01.04.00']);
    expect(db.tables.category.find((n) => n.id === 'manual')?.name).toBe('Сделано в админке');
  });

  it('attaches a photo only once it is in the bucket', async () => {
    const db = new MemoryCatalog();
    const tree = buildCatalogTree(SHEET);
    await importCatalog(tree, db, { dryRun: false, photos: photosIn('jackets.jpg') });
    expect(db.node('subSubcategory', '01.01.01').iconUrl).toBe(`${BASE}jackets.jpg`);
    expect(db.node('subSubcategory', '01.01.02').iconUrl).toBeNull();

    const report = await importCatalog(tree, db, { dryRun: false, photos: photosIn('jackets.jpg', 'down.jpg') });

    expect(db.node('subSubcategory', '01.01.02').iconUrl).toBe(`${BASE}down.jpg`);
    expect(report.photosAttached).toBe(1);
    expect(report.changes).toEqual(['~ type 01.01.02 "Пуховики": photo attached']);
  });

  it('keeps an icon a manager uploaded in the admin panel', async () => {
    const db = new MemoryCatalog();
    const tree = buildCatalogTree(SHEET);
    await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });
    const uploaded = 'https://storage.example/bucket/icons/categories/abc.png';
    db.node('subcategory', '01.01').iconUrl = uploaded;

    await importCatalog(tree, db, { dryRun: false, photos: photosIn('outerwear.jpg') });

    expect(db.node('subcategory', '01.01').iconUrl).toBe(uploaded);
  });

  it('re-creates a node deleted in the admin panel and reverts a rename made there', async () => {
    // The sheet wins for coded nodes — the reason --photos-only exists.
    const db = new MemoryCatalog();
    const tree = buildCatalogTree(SHEET);
    await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });
    db.tables.subSubcategory = db.tables.subSubcategory.filter((n) => n.code !== '01.01.02');
    db.node('subSubcategory', '01.01.01').name = 'Куртки (опт)';

    const report = await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });

    expect(report.changes).toEqual([
      '~ type 01.01.01 "Куртки": renamed from "Куртки (опт)"',
      '+ type 01.01.02 "Пуховики"',
    ]);
  });

  describe('photosOnly', () => {
    it('attaches photos and leaves admin-panel deletions and renames alone', async () => {
      const db = new MemoryCatalog();
      const tree = buildCatalogTree(SHEET);
      await importCatalog(tree, db, { dryRun: false, photos: NO_PHOTOS });
      db.tables.subSubcategory = db.tables.subSubcategory.filter((n) => n.code !== '01.01.02');
      db.node('subSubcategory', '01.01.01').name = 'Куртки (опт)';
      db.node('subcategory', '01.04').sortOrder = 40;
      const writesBefore = db.writes;

      const report = await importCatalog(tree, db, {
        dryRun: false,
        photosOnly: true,
        photos: photosIn('jackets.jpg', 'down.jpg', 'tunics.jpg'),
      });

      expect(db.tables.subSubcategory.map((n) => n.code)).not.toContain('01.01.02');
      expect(db.node('subSubcategory', '01.01.01')).toMatchObject({
        name: 'Куртки (опт)',
        iconUrl: `${BASE}jackets.jpg`,
      });
      expect(db.node('subcategory', '01.04')).toMatchObject({ sortOrder: 40, iconUrl: `${BASE}tunics.jpg` });
      expect(report.created).toEqual({ category: 0, subcategory: 0, subSubcategory: 0 });
      expect(report.skipped.subSubcategory).toBe(1);
      expect(report.photosAttached).toBe(3); // 01.01.01, 01.04 and its own leaf
      expect(db.writes - writesBefore).toBe(3);
      expect(summarizeCatalogImport(report)[2]).toBe('type: 0 created, 2 updated, 0 unchanged, 1 not in the shop (skipped)');
    });
  });

  it('warns when a subcategory got real types but still has its generated one', async () => {
    const db = new MemoryCatalog();
    await importCatalog(buildCatalogTree(SHEET), db, { dryRun: false, photos: NO_PHOTOS });

    const next = buildCatalogTree([...SHEET, row('01.04.01', 'Туники', 'Туники-рубашки')]);
    const report = await importCatalog(next, db, { dryRun: false, photos: NO_PHOTOS });

    expect(report.changes).toEqual(['+ type 01.04.01 "Туники-рубашки"']);
    expect(report.warnings).toEqual([
      expect.stringMatching(/^subcategory 01.04 "Туники" has types in the sheet now, but its generated type 01.04.00 "Туники"/),
    ]);
  });

  it('reports the same plan in a dry run without writing anything', async () => {
    const db = new MemoryCatalog();
    const report = await importCatalog(buildCatalogTree(SHEET), db, {
      dryRun: true,
      photos: photosIn('tunics.jpg'),
    });

    expect(db.writes).toBe(0);
    expect(report.created).toEqual({ category: 1, subcategory: 2, subSubcategory: 3 });
    expect(report.photosAttached).toBe(2); // Туники and its own leaf share the photo
    expect(report.changes).toContain('+ subcategory 01.04 "Туники" (with photo)');
  });

  it('summarizes the counts per level for the log', async () => {
    const report = await importCatalog(buildCatalogTree(SHEET), new MemoryCatalog(), {
      dryRun: true,
      photos: NO_PHOTOS,
    });
    expect(summarizeCatalogImport(report)).toEqual([
      'category: 1 created, 0 updated, 0 unchanged',
      'subcategory: 2 created, 0 updated, 0 unchanged',
      'type: 3 created, 0 updated, 0 unchanged',
      'photos attached: 0',
    ]);
  });
});
