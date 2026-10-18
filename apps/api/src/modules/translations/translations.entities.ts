import { Prisma } from '@prisma/client';

/**
 * The catalog entities whose text is translated through this module.
 *
 * Characteristics and their values are deliberately absent: they carry their
 * translations inline on the entity form (name / nameRu / nameTr / nameFa / nameEs) and
 * follow the opposite convention, where the bare column is English. Folding
 * them in here would mean two different meanings for "source".
 */
export const TRANSLATABLE_ENTITIES = [
  'category',
  'subcategory',
  'sub_subcategory',
  'product',
] as const;

export type TranslatableEntity = (typeof TRANSLATABLE_ENTITIES)[number];

export interface EntityShape {
  /** Prisma delegate name on PrismaService. */
  readonly model: 'category' | 'subcategory' | 'subSubcategory' | 'product';
  /** Scalar text fields carried by this entity, source column names. */
  readonly textFields: readonly ('name' | 'description')[];
  /** String-array fields, source column names. */
  readonly listFields: readonly 'keywords'[];
  /** Human label used in the coverage report. */
  readonly label: string;
}

export const ENTITY_SHAPES: Record<TranslatableEntity, EntityShape> = {
  category: { model: 'category', textFields: ['name'], listFields: [], label: 'Categories' },
  subcategory: {
    model: 'subcategory',
    textFields: ['name'],
    listFields: [],
    label: 'Subcategories',
  },
  sub_subcategory: {
    model: 'subSubcategory',
    textFields: ['name'],
    listFields: [],
    label: 'Sub-subcategories',
  },
  product: {
    model: 'product',
    textFields: ['name', 'description'],
    listFields: ['keywords'],
    label: 'Products',
  },
};

export function isTranslatableEntity(value: string): value is TranslatableEntity {
  return (TRANSLATABLE_ENTITIES as readonly string[]).includes(value);
}

/**
 * The Prisma table name behind an entity, for the raw coverage query. Taken
 * from Prisma's own DMMF rather than hardcoded, so a future @@map rename
 * cannot leave this silently pointing at a table that no longer exists.
 */
export function tableFor(entity: TranslatableEntity): string {
  const model = ENTITY_SHAPES[entity].model;
  const meta = Prisma.dmmf.datamodel.models.find(
    (m) => m.name.toLowerCase() === model.toLowerCase(),
  );
  const mapped = meta?.dbName ?? null;

  if (!mapped) {
    throw new Error(`No mapped table name for Prisma model "${model}"`);
  }
  return mapped;
}
