/**
 * Catalog seed for a DEVELOPMENT database — clears products + categories, then
 * loads the owner's catalog sheet (prisma/catalog/catalog-b2b-v2.csv, the same
 * tree production gets from src/cli/import-catalog.ts) and puts
 * PRODUCTS_PER_TYPE demo products under every type.
 *
 * Never run it against production: it deletes every order and product.
 *
 * Run: npx ts-node prisma/seed-catalog.ts   (from apps/api)
 */
import { readFileSync } from 'fs';
import * as path from 'path';
import { PrismaClient, ProductStatus } from '@prisma/client';
import { buildCatalogTree, countCatalogTree, parseCatalogCsv } from '../src/common/catalog/catalog-csv';
import { NO_PHOTOS, importCatalog } from '../src/common/catalog/catalog-import';
import { prismaCatalogRepository } from '../src/common/catalog/catalog-prisma.repository';

const prisma = new PrismaClient();

const CATALOG_CSV = path.resolve(__dirname, 'catalog/catalog-b2b-v2.csv');
const PRODUCTS_PER_TYPE = 3;

const photo = (seed: string) => `https://picsum.photos/seed/${seed}/600/800`;

// Product name suffixes (gender-neutral loan words — no Russian inflection needed)
const VARIANTS = ['Classic', 'Premium', 'Trend'];

// Deterministic price ladder (CNY) — avoids Math.random() so re-runs are identical
const BASE_PRICES = [35, 49, 68, 89, 120, 150, 189, 240, 310, 420];
const MIN_QTY = [10, 20, 30, 50, 100];

async function main() {
  const tree = buildCatalogTree(parseCatalogCsv(readFileSync(CATALOG_CSV, 'utf8')));

  console.log('🗑  Clearing catalog data...');
  await prisma.orderItem.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany(); // cascades → subcategory → subSubcategory
  console.log('   Done.\n🌱  Loading the catalog sheet...');

  await importCatalog(tree, prismaCatalogRepository(prisma), { dryRun: false, photos: NO_PHOTOS });
  const counts = countCatalogTree(tree);
  console.log(`   ${counts.categories} categories, ${counts.subcategories} subcategories, ${counts.leaves} types.`);

  const types = await prisma.subSubcategory.findMany({
    where: { code: { not: null } },
    orderBy: { code: 'asc' },
    include: { subcategory: { include: { category: true } } },
  });

  let skuN = 1;
  for (const [ti, type] of types.entries()) {
    const sub = type.subcategory;
    const basePrice = BASE_PRICES[ti % BASE_PRICES.length];
    const minQty = MIN_QTY[ti % MIN_QTY.length];

    for (let pi = 0; pi < PRODUCTS_PER_TYPE; pi++) {
      const price = basePrice + pi * Math.round(basePrice * 0.1);
      const sku = `SKU-${String(skuN++).padStart(4, '0')}`;
      await prisma.product.create({
        data: {
          subSubcategoryId: type.id,
          name: `${type.name} ${VARIANTS[pi]}`,
          description: `${sub.category.name} › ${sub.name} › ${type.name}. Вариант ${VARIANTS[pi]}.`,
          sku,
          keywords: [sub.category.name, sub.name, type.name, VARIANTS[pi]].map((k) => k.toLowerCase()),
          minOrderQty: minQty,
          basePrice: price,
          weightKg: +((0.2 + (skuN % 7) * 0.3).toFixed(3)),
          volumeM3: +((0.001 + (skuN % 5) * 0.002).toFixed(4)),
          status: ProductStatus.ACTIVE,
          media: {
            create: [
              { url: photo(`${sku}a`), type: 'photo', sortOrder: 0 },
              { url: photo(`${sku}b`), type: 'photo', sortOrder: 1 },
            ],
          },
          priceTiers: {
            create: [
              { minQty: minQty * 3, price: +(price * 0.92).toFixed(2) },
              { minQty: minQty * 6, price: +(price * 0.83).toFixed(2) },
              { minQty: minQty * 12, price: +(price * 0.75).toFixed(2) },
            ],
          },
        },
      });
    }
  }

  console.log(`\n✅  Done — ${types.length} types, ${skuN - 1} products.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
