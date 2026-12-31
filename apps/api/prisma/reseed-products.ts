/**
 * Reseed products — wipes ALL product data and creates fresh test products.
 *
 * Run:
 *   cd apps/api && npx ts-node prisma/reseed-products.ts
 *
 * Result:
 *   - Wipes: cart_items, orders, order_items (cascade), products,
 *            product_media (cascade), price_tiers (cascade)
 *   - Creates: 10 products per category (5 per subcategory), all with
 *              status = ACTIVE, two picsum.photos images, three price tiers.
 *   - Categories and subcategories are NOT touched.
 *   - Users, addresses, tariffs, currencies are NOT touched.
 */

import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

// Per-category product-name adjectives (in Russian) for slightly nicer names.
const ADJECTIVES_BY_CATEGORY: Record<string, string[]> = {
  'Электроника':       ['Премиум', 'Smart', 'Pro', 'Compact', 'Ultra'],
  'Одежда':            ['Классическая', 'Базовая', 'Премиум', 'Спортивная', 'Стильная'],
  'Обувь':             ['Удобные', 'Спортивные', 'Классические', 'Лёгкие', 'Зимние'],
  'Аксессуары':        ['Кожаные', 'Винтажные', 'Стильные', 'Премиум', 'Базовые'],
  'Товары для дома':   ['Уютные', 'Премиум', 'Базовые', 'Дизайнерские', 'Эко'],
  'Спорт и отдых':     ['Профессиональные', 'Туристические', 'Лёгкие', 'Прочные', 'Премиум'],
  'Красота и здоровье':['Натуральные', 'Премиум', 'Дерма', 'Органические', 'Спа'],
  'Продукты питания':  ['Натуральные', 'Премиум', 'Эко', 'Свежие', 'Авторские'],
  'Канцтовары':        ['Премиум', 'Эргономичные', 'Школьные', 'Офисные', 'Дизайнерские'],
  'Инструменты':       ['Профессиональные', 'Премиум', 'Универсальные', 'Точные', 'Тяжёлые'],
};

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function round2(n: number): number {
  return +n.toFixed(2);
}

async function main() {
  console.log('🧹 Wiping product-related data...');

  // Order matters: tables with FK to products must be cleared first.
  await prisma.cartItem.deleteMany();
  console.log('  ✓ cart_items wiped');

  // Orders cascade-delete their order_items via schema (Order → OrderItem onDelete: Cascade).
  await prisma.order.deleteMany();
  console.log('  ✓ orders (and cascaded order_items) wiped');

  // Products cascade-delete product_media and price_tiers.
  await prisma.product.deleteMany();
  console.log('  ✓ products (and cascaded media + price tiers) wiped');

  console.log('\n🌱 Seeding fresh test products...');

  // Categories + subcategories + sub-subcategories must already exist (from the regular seed).
  const categories = await prisma.category.findMany({
    include: {
      subcategories: {
        orderBy: { sortOrder: 'asc' },
        include: {
          subSubcategories: { orderBy: { sortOrder: 'asc' } },
        },
      },
    },
    orderBy: { sortOrder: 'asc' },
  });

  if (categories.length === 0) {
    throw new Error(
      'No categories found. Run the main seed first: npx prisma db seed',
    );
  }

  let skuCounter = 1;
  let totalProducts = 0;

  for (const cat of categories) {
    // Flatten all sub-subcategories under this category.
    const subSubs = cat.subcategories.flatMap((sub) =>
      sub.subSubcategories.map((ssub) => ({ ssub, sub })),
    );

    if (subSubs.length === 0) {
      console.log(`  ⚠  ${cat.name} has no sub-subcategories — skipping`);
      continue;
    }

    const adjectives = ADJECTIVES_BY_CATEGORY[cat.name] ?? ['Премиум', 'Базовый', 'Стандарт'];

    // 10 products per category, spread across its sub-subcategories.
    for (let i = 0; i < 10; i++) {
      const { ssub, sub } = subSubs[i % subSubs.length];
      const sku = `ZS-${String(skuCounter).padStart(4, '0')}`;
      skuCounter++;

      const adjective = pick(adjectives, i);
      const name = `${adjective} ${ssub.name} #${i + 1}`;

      // CNY-realistic wholesale base price (10–150 ¥)
      const basePrice = randInt(10, 150);
      const minQty = pick([10, 20, 50, 100], i);

      // 2 picsum.photos images per product. Stable seed per product so the
      // images don't churn on every reload.
      const mediaUrls = [
        `https://picsum.photos/seed/${sku}-1/600/600`,
        `https://picsum.photos/seed/${sku}-2/600/600`,
      ];

      await prisma.product.create({
        data: {
          subSubcategoryId: ssub.id,
          name,
          description:
            `Тестовый товар «${name}». Иерархия: ${cat.name} → ${sub.name} → ${ssub.name}. ` +
            `Оптовая партия от ${minQty} шт. Артикул ${sku}.`,
          sku,
          keywords: [
            cat.name.toLowerCase(),
            sub.name.toLowerCase(),
            ssub.name.toLowerCase(),
            adjective.toLowerCase(),
            'тест',
          ],
          minOrderQty: minQty,
          basePrice,
          weightKg: round2(0.1 + Math.random() * 5),
          volumeM3: +(0.001 + Math.random() * 0.05).toFixed(4),
          isActive: true,
          status: ProductStatus.ACTIVE,
          priceTiers: {
            create: [
              { minQty: minQty * 2,  price: round2(basePrice * 0.9) },
              { minQty: minQty * 5,  price: round2(basePrice * 0.8) },
              { minQty: minQty * 10, price: round2(basePrice * 0.7) },
            ],
          },
          media: {
            create: mediaUrls.map((url, idx) => ({
              url,
              type: 'photo',
              sortOrder: idx,
            })),
          },
        },
      });

      totalProducts++;
    }

    console.log(`  ✓ ${cat.name}: 10 products`);
  }

  console.log(`\n✅ Reseed complete — ${totalProducts} products across ${categories.length} categories.`);
}

main()
  .catch((e) => {
    console.error('❌ Reseed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
