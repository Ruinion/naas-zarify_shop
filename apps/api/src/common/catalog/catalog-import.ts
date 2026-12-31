import { OWN_LEAF_SUFFIX, type CatalogCategorySpec } from './catalog-csv';

/**
 * Applies a catalog tree (see catalog-csv.ts) to the database, matching nodes
 * on their spreadsheet code. The sheet is the source of truth for the nodes
 * it codes:
 *
 *  - a code the database lacks is created — including one deleted in the
 *    admin panel since the last run;
 *  - a coded node takes the sheet's name, position and parent, so a renamed
 *    or reordered row lands in place, and a rename made in the admin panel is
 *    reverted;
 *  - nothing is ever deleted — a node the sheet no longer lists, and every
 *    node made in the admin panel (no code), is left alone;
 *  - a photo is attached only when it is in the bucket's catalog/ folder, and
 *    only over no icon or an earlier catalog/ one: an icon a manager uploaded
 *    in the admin panel wins.
 *
 * With `photosOnly` it does the last point alone, for re-runs after uploading
 * photos that must not undo the admin panel's edits.
 */

export type CatalogLevel = 'category' | 'subcategory' | 'subSubcategory';

export const CATALOG_LEVELS: readonly CatalogLevel[] = ['category', 'subcategory', 'subSubcategory'];

export interface ExistingCatalogNode {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  /** Category id of a subcategory, subcategory id of a sub-subcategory, null on a category. */
  parentId: string | null;
  iconUrl: string | null;
}

export interface CatalogNodeWrite {
  code: string;
  name: string;
  sortOrder: number;
  parentId: string | null;
  iconUrl: string | null;
}

/** What the import needs from storage; the CLI backs it with Prisma. */
export interface CatalogRepository {
  findByCodes(level: CatalogLevel, codes: string[]): Promise<ExistingCatalogNode[]>;
  create(level: CatalogLevel, data: CatalogNodeWrite): Promise<{ id: string }>;
  update(level: CatalogLevel, id: string, data: Partial<CatalogNodeWrite>): Promise<void>;
}

export interface CatalogPhotos {
  /** Public URL of a photo that is in the bucket, or null when it is not there (yet). */
  urlFor(file: string): string | null;
  /** True for a URL this import set earlier, i.e. one it may replace. */
  isCatalogUrl(url: string): boolean;
}

export const NO_PHOTOS: CatalogPhotos = { urlFor: () => null, isCatalogUrl: () => false };

export interface CatalogImportOptions {
  /** Work out and report the changes without writing anything. */
  dryRun: boolean;
  /** Only attach photos to nodes that exist: no creating, renaming or moving. */
  photosOnly?: boolean;
  photos: CatalogPhotos;
}

export type LevelCounts = Record<CatalogLevel, number>;

export interface CatalogImportReport {
  created: LevelCounts;
  updated: LevelCounts;
  unchanged: LevelCounts;
  /** Sheet nodes a photos-only run found missing from the database and left out. */
  skipped: LevelCounts;
  /** Nodes whose icon the import set or replaced with a catalog/ photo. */
  photosAttached: number;
  /** One human-readable line per created or changed node, in tree order. */
  changes: string[];
  /** Things a person has to sort out in the admin panel. */
  warnings: string[];
}

interface DesiredNode {
  code: string;
  name: string;
  sortOrder: number;
  photo: string | null;
}

const zero = (): LevelCounts => ({ category: 0, subcategory: 0, subSubcategory: 0 });

const LEVEL_LABEL: Record<CatalogLevel, string> = {
  category: 'category',
  subcategory: 'subcategory',
  subSubcategory: 'type',
};

const ownLeafCode = (subcategoryCode: string): string => `${subcategoryCode}.${OWN_LEAF_SUFFIX}`;

export async function importCatalog(
  tree: CatalogCategorySpec[],
  repo: CatalogRepository,
  options: CatalogImportOptions,
): Promise<CatalogImportReport> {
  const report: CatalogImportReport = {
    created: zero(),
    updated: zero(),
    unchanged: zero(),
    skipped: zero(),
    photosAttached: 0,
    changes: [],
    warnings: [],
  };
  const photosOnly = options.photosOnly ?? false;

  const subs = tree.flatMap((c) => c.subcategories);
  // Every subcategory's generated-leaf code is looked up too, so one the sheet
  // no longer generates (the subcategory has real types now) can be reported.
  const leafCodes = new Set(subs.flatMap((s) => [...s.leaves.map((l) => l.code), ownLeafCode(s.code)]));
  const existing = {
    category: await indexByCode(repo, 'category', tree.map((c) => c.code)),
    subcategory: await indexByCode(repo, 'subcategory', subs.map((s) => s.code)),
    subSubcategory: await indexByCode(repo, 'subSubcategory', [...leafCodes]),
  };

  const apply = async (level: CatalogLevel, node: DesiredNode, parentId: string | null): Promise<string | null> => {
    const current = existing[level].get(node.code);
    const photoUrl = node.photo ? options.photos.urlFor(node.photo) : null;
    const label = `${LEVEL_LABEL[level]} ${node.code} "${node.name}"`;

    if (!current && photosOnly) {
      report.skipped[level] += 1;
      return null;
    }
    if (!current) {
      report.created[level] += 1;
      if (photoUrl) report.photosAttached += 1;
      report.changes.push(`+ ${label}${photoUrl ? ' (with photo)' : ''}`);
      if (options.dryRun) return `dry-run:${node.code}`;
      const created = await repo.create(level, {
        code: node.code,
        name: node.name,
        sortOrder: node.sortOrder,
        parentId,
        iconUrl: photoUrl,
      });
      return created.id;
    }

    const patch: Partial<CatalogNodeWrite> = {};
    const notes: string[] = [];
    if (!photosOnly && current.name !== node.name) {
      patch.name = node.name;
      notes.push(`renamed from "${current.name}"`);
    }
    if (!photosOnly && current.sortOrder !== node.sortOrder) {
      patch.sortOrder = node.sortOrder;
      notes.push(`position ${current.sortOrder} → ${node.sortOrder}`);
    }
    if (!photosOnly && level !== 'category' && current.parentId !== parentId) {
      patch.parentId = parentId;
      notes.push('moved to a new parent');
    }
    const iconIsOurs = current.iconUrl === null || options.photos.isCatalogUrl(current.iconUrl);
    if (photoUrl && iconIsOurs && current.iconUrl !== photoUrl) {
      patch.iconUrl = photoUrl;
      report.photosAttached += 1;
      notes.push('photo attached');
    }

    if (notes.length === 0) {
      report.unchanged[level] += 1;
    } else {
      report.updated[level] += 1;
      report.changes.push(`~ ${label}: ${notes.join(', ')}`);
      if (!options.dryRun) await repo.update(level, current.id, patch);
    }
    return current.id;
  };

  for (const category of tree) {
    const categoryId = await apply('category', { ...category, photo: null }, null);
    for (const sub of category.subcategories) {
      const subId = await apply('subcategory', sub, categoryId);
      for (const leaf of sub.leaves) {
        await apply('subSubcategory', leaf, subId);
      }
      const staleOwnLeaf = existing.subSubcategory.get(ownLeafCode(sub.code));
      if (staleOwnLeaf && !sub.leaves.some((l) => l.code === staleOwnLeaf.code)) {
        report.warnings.push(
          `subcategory ${sub.code} "${sub.name}" has types in the sheet now, but its generated type ` +
            `${staleOwnLeaf.code} "${staleOwnLeaf.name}" is still in the shop: move its products to the ` +
            'new types and delete it in the admin panel',
        );
      }
    }
  }
  return report;
}

async function indexByCode(
  repo: CatalogRepository,
  level: CatalogLevel,
  codes: string[],
): Promise<Map<string, ExistingCatalogNode>> {
  const nodes = codes.length > 0 ? await repo.findByCodes(level, codes) : [];
  return new Map(nodes.map((n) => [n.code, n]));
}

/** "3 created, 1 updated, 40 unchanged" per level, for logs. */
export function summarizeCatalogImport(report: CatalogImportReport): string[] {
  return CATALOG_LEVELS.map((level) => {
    const skipped = report.skipped[level] > 0 ? `, ${report.skipped[level]} not in the shop (skipped)` : '';
    return (
      `${LEVEL_LABEL[level]}: ${report.created[level]} created, ` +
      `${report.updated[level]} updated, ${report.unchanged[level]} unchanged${skipped}`
    );
  }).concat(`photos attached: ${report.photosAttached}`);
}
