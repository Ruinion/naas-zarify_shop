import type { Prisma } from '@prisma/client';
import type {
  CatalogLevel,
  CatalogNodeWrite,
  CatalogRepository,
  ExistingCatalogNode,
} from './catalog-import';

type Db = Prisma.TransactionClient;

const SELECT = { id: true, code: true, name: true, sortOrder: true, iconUrl: true } as const;

/**
 * CatalogRepository over Prisma. Takes a transaction client so the CLI can
 * apply a whole sheet atomically; a plain PrismaClient works too.
 */
export function prismaCatalogRepository(db: Db): CatalogRepository {
  return {
    async findByCodes(level: CatalogLevel, codes: string[]): Promise<ExistingCatalogNode[]> {
      const where = { code: { in: codes } };
      if (level === 'category') {
        const rows = await db.category.findMany({ where, select: SELECT });
        return rows.map((r) => ({ ...r, code: r.code as string, parentId: null }));
      }
      if (level === 'subcategory') {
        const rows = await db.subcategory.findMany({ where, select: { ...SELECT, categoryId: true } });
        return rows.map(({ categoryId, ...r }) => ({ ...r, code: r.code as string, parentId: categoryId }));
      }
      const rows = await db.subSubcategory.findMany({ where, select: { ...SELECT, subcategoryId: true } });
      return rows.map(({ subcategoryId, ...r }) => ({ ...r, code: r.code as string, parentId: subcategoryId }));
    },

    async create(level: CatalogLevel, data: CatalogNodeWrite): Promise<{ id: string }> {
      const { parentId, ...fields } = data;
      if (level === 'category') {
        return db.category.create({ data: fields, select: { id: true } });
      }
      if (level === 'subcategory') {
        return db.subcategory.create({ data: { ...fields, categoryId: required(parentId) }, select: { id: true } });
      }
      return db.subSubcategory.create({
        data: { ...fields, subcategoryId: required(parentId) },
        select: { id: true },
      });
    },

    async update(level: CatalogLevel, id: string, data: Partial<CatalogNodeWrite>): Promise<void> {
      // The code is the match key; the import never changes it.
      const { parentId, code, ...fields } = data;
      if (code !== undefined) throw new Error('A catalog code cannot be changed');
      if (level === 'category') {
        await db.category.update({ where: { id }, data: fields });
      } else if (level === 'subcategory') {
        await db.subcategory.update({
          where: { id },
          data: { ...fields, ...(parentId ? { categoryId: parentId } : {}) },
        });
      } else {
        await db.subSubcategory.update({
          where: { id },
          data: { ...fields, ...(parentId ? { subcategoryId: parentId } : {}) },
        });
      }
    },
  };
}

function required(parentId: string | null): string {
  if (!parentId) throw new Error('A subcategory or type needs a parent');
  return parentId;
}
