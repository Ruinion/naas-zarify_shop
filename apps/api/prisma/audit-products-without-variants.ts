/**
 * Lists ACTIVE products that have zero ProductVariant rows.
 * Run: cd apps/api && npx ts-node prisma/audit-products-without-variants.ts
 *
 * Simple (non-matrix) products are expected here; use the output to spot
 * catalog rows that were meant to get variant axes but never did.
 */
import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.product.findMany({
    where: {
      status: ProductStatus.ACTIVE,
      variants: { none: {} },
    },
    select: {
      id: true,
      sku: true,
      name: true,
      nameRu: true,
      status: true,
      _count: { select: { variantAxes: true, characteristics: true } },
    },
    orderBy: { sku: 'asc' },
  });

  console.log(`ACTIVE products with 0 variants: ${rows.length}`);
  for (const p of rows) {
    const flag = p._count.variantAxes > 0 ? 'HAS_AXES_NO_VARIANTS' : 'SIMPLE';
    console.log(
      `${flag}\t${p.sku}\t${p.nameRu ?? p.name}\taxes=${p._count.variantAxes}\tchars=${p._count.characteristics}\t${p.id}`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
