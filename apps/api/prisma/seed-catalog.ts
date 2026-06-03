/**
 * Catalog seed — clears products + categories, then creates:
 *   6 categories × 4 subcategories × 4 types × 5 products = 480 products
 *
 * Run: npx ts-node prisma/seed-catalog.ts
 */
import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

// ── Image helpers ──────────────────────────────────────────────────────────
const icon = (seed: string) => `https://picsum.photos/seed/${seed}/200/200`;
const photo = (seed: string) => `https://picsum.photos/seed/${seed}/600/800`;

// ── Catalog definition ─────────────────────────────────────────────────────
const CATALOG = [
  {
    name: 'Платья',
    icon: icon('fashion-dresses'),
    subcategories: [
      {
        name: 'Вечерние платья',
        icon: icon('evening-dresses'),
        types: [
          { name: 'Длинные вечерние',    icon: icon('long-evening-dress') },
          { name: 'Короткие вечерние',   icon: icon('short-evening-dress') },
          { name: 'С открытой спиной',   icon: icon('open-back-dress') },
          { name: 'Облегающие',          icon: icon('bodycon-dress') },
        ],
      },
      {
        name: 'Повседневные платья',
        icon: icon('casual-dresses'),
        types: [
          { name: 'Сарафаны',            icon: icon('sarafan-dress') },
          { name: 'Рубашечные',          icon: icon('shirt-dress') },
          { name: 'Трикотажные',         icon: icon('knit-dress') },
          { name: 'Офисные',             icon: icon('office-dress') },
        ],
      },
      {
        name: 'Летние платья',
        icon: icon('summer-dresses'),
        types: [
          { name: 'Льняные',             icon: icon('linen-dress') },
          { name: 'Цветочный принт',     icon: icon('floral-dress') },
          { name: 'Пляжные',             icon: icon('beach-dress') },
          { name: 'Сарафаны миди',       icon: icon('midi-sarafan') },
        ],
      },
      {
        name: 'Коктейльные',
        icon: icon('cocktail-dresses'),
        types: [
          { name: 'А-силуэт',            icon: icon('a-line-dress') },
          { name: 'Прямые',              icon: icon('straight-dress') },
          { name: 'Асимметричные',       icon: icon('asymmetric-dress') },
          { name: 'С кружевом',          icon: icon('lace-dress') },
        ],
      },
    ],
  },
  {
    name: 'Обувь',
    icon: icon('fashion-shoes'),
    subcategories: [
      {
        name: 'Туфли',
        icon: icon('pumps-shoes'),
        types: [
          { name: 'Лодочки',             icon: icon('court-shoes') },
          { name: 'На шпильке',          icon: icon('stiletto-shoes') },
          { name: 'На каблуке-столбике', icon: icon('block-heel-shoes') },
          { name: 'Оксфорды',            icon: icon('oxford-shoes') },
        ],
      },
      {
        name: 'Сапоги',
        icon: icon('boots-shoes'),
        types: [
          { name: 'Ботфорты',            icon: icon('thigh-high-boots') },
          { name: 'Челси',               icon: icon('chelsea-boots') },
          { name: 'Зимние сапоги',       icon: icon('winter-boots') },
          { name: 'Полусапожки',         icon: icon('ankle-boots') },
        ],
      },
      {
        name: 'Кроссовки',
        icon: icon('sneakers-shoes'),
        types: [
          { name: 'Классические белые',  icon: icon('white-sneakers') },
          { name: 'Спортивные',          icon: icon('sport-sneakers') },
          { name: 'Городские кеды',      icon: icon('urban-sneakers') },
          { name: 'Слипоны',             icon: icon('slip-on-shoes') },
        ],
      },
      {
        name: 'Босоножки',
        icon: icon('sandals-shoes'),
        types: [
          { name: 'Гладиаторские',       icon: icon('gladiator-sandals') },
          { name: 'На платформе',        icon: icon('platform-sandals') },
          { name: 'Шлёпанцы',           icon: icon('flip-flop-sandals') },
          { name: 'Мюли',               icon: icon('mule-sandals') },
        ],
      },
    ],
  },
  {
    name: 'Блузы и топы',
    icon: icon('fashion-blouses'),
    subcategories: [
      {
        name: 'Шёлковые блузы',
        icon: icon('silk-blouses'),
        types: [
          { name: 'Классические',        icon: icon('classic-silk-blouse') },
          { name: 'С бантом',            icon: icon('bow-silk-blouse') },
          { name: 'Романтические',       icon: icon('romantic-blouse') },
          { name: 'Деловые',             icon: icon('business-blouse') },
        ],
      },
      {
        name: 'Льняные блузы',
        icon: icon('linen-blouses'),
        types: [
          { name: 'Свободные',           icon: icon('loose-linen-blouse') },
          { name: 'Приталенные',         icon: icon('fitted-linen-blouse') },
          { name: 'С вышивкой',          icon: icon('embroidered-blouse') },
          { name: 'Пляжные',             icon: icon('beach-linen-blouse') },
        ],
      },
      {
        name: 'Хлопковые топы',
        icon: icon('cotton-tops'),
        types: [
          { name: 'Базовые майки',       icon: icon('basic-cotton-top') },
          { name: 'С принтом',           icon: icon('print-cotton-top') },
          { name: 'Без бретелей',        icon: icon('strapless-top') },
          { name: 'V-образный вырез',    icon: icon('vneck-cotton-top') },
        ],
      },
      {
        name: 'Трикотажные топы',
        icon: icon('knit-tops'),
        types: [
          { name: 'Рибед-топы',          icon: icon('ribbed-top') },
          { name: 'Кроп-топы',           icon: icon('crop-top') },
          { name: 'Свитшоты',            icon: icon('sweatshirt-top') },
          { name: 'Водолазки',           icon: icon('turtleneck-top') },
        ],
      },
    ],
  },
  {
    name: 'Юбки',
    icon: icon('fashion-skirts'),
    subcategories: [
      {
        name: 'Мини-юбки',
        icon: icon('mini-skirts'),
        types: [
          { name: 'Денимные',            icon: icon('denim-mini-skirt') },
          { name: 'Кожаные',             icon: icon('leather-mini-skirt') },
          { name: 'Плиссированные',      icon: icon('pleated-mini-skirt') },
          { name: 'Твидовые',            icon: icon('tweed-mini-skirt') },
        ],
      },
      {
        name: 'Миди-юбки',
        icon: icon('midi-skirts'),
        types: [
          { name: 'Юбки-запахи',         icon: icon('wrap-midi-skirt') },
          { name: 'Прямые',              icon: icon('straight-midi-skirt') },
          { name: 'Расклешённые',        icon: icon('flared-midi-skirt') },
          { name: 'Сатиновые',           icon: icon('satin-midi-skirt') },
        ],
      },
      {
        name: 'Макси-юбки',
        icon: icon('maxi-skirts'),
        types: [
          { name: 'Льняные',             icon: icon('linen-maxi-skirt') },
          { name: 'Цветочные',           icon: icon('floral-maxi-skirt') },
          { name: 'В пол шифон',         icon: icon('chiffon-maxi-skirt') },
          { name: 'Джинсовые',           icon: icon('denim-maxi-skirt') },
        ],
      },
      {
        name: 'Карандаши',
        icon: icon('pencil-skirts'),
        types: [
          { name: 'Классические',        icon: icon('classic-pencil-skirt') },
          { name: 'Кожаные',             icon: icon('leather-pencil-skirt') },
          { name: 'Офисные',             icon: icon('office-pencil-skirt') },
          { name: 'С разрезом',          icon: icon('slit-pencil-skirt') },
        ],
      },
    ],
  },
  {
    name: 'Верхняя одежда',
    icon: icon('fashion-outerwear'),
    subcategories: [
      {
        name: 'Пальто',
        icon: icon('coats-outerwear'),
        types: [
          { name: 'Кашемировые',         icon: icon('cashmere-coat') },
          { name: 'Oversize',            icon: icon('oversize-coat') },
          { name: 'Клетчатые',           icon: icon('plaid-coat') },
          { name: 'Классические',        icon: icon('classic-coat') },
        ],
      },
      {
        name: 'Куртки',
        icon: icon('jackets-outerwear'),
        types: [
          { name: 'Кожаные',             icon: icon('leather-jacket') },
          { name: 'Джинсовые',           icon: icon('denim-jacket') },
          { name: 'Стёганые',            icon: icon('quilted-jacket') },
          { name: 'Ветровки',            icon: icon('windbreaker-jacket') },
        ],
      },
      {
        name: 'Тренчи',
        icon: icon('trench-outerwear'),
        types: [
          { name: 'Классические',        icon: icon('classic-trench') },
          { name: 'Короткие',            icon: icon('short-trench') },
          { name: 'Кожаные',             icon: icon('leather-trench') },
          { name: 'Oversize',            icon: icon('oversize-trench') },
        ],
      },
      {
        name: 'Пуховики',
        icon: icon('down-outerwear'),
        types: [
          { name: 'Короткие',            icon: icon('short-down-jacket') },
          { name: 'Длинные',             icon: icon('long-down-jacket') },
          { name: 'Лёгкие',             icon: icon('light-down-jacket') },
          { name: 'С меховой отделкой',  icon: icon('fur-trim-down-jacket') },
        ],
      },
    ],
  },
  {
    name: 'Аксессуары',
    icon: icon('fashion-accessories'),
    subcategories: [
      {
        name: 'Сумки',
        icon: icon('bags-accessories'),
        types: [
          { name: 'Сумки-тоут',          icon: icon('tote-bag') },
          { name: 'Клатчи',              icon: icon('clutch-bag') },
          { name: 'Рюкзаки',             icon: icon('backpack-bag') },
          { name: 'Кросс-боди',          icon: icon('crossbody-bag') },
        ],
      },
      {
        name: 'Ремни',
        icon: icon('belts-accessories'),
        types: [
          { name: 'Кожаные',             icon: icon('leather-belt') },
          { name: 'Тонкие',              icon: icon('thin-belt') },
          { name: 'Широкие пояса',       icon: icon('wide-belt') },
          { name: 'Цепочки-ремни',       icon: icon('chain-belt') },
        ],
      },
      {
        name: 'Шарфы и платки',
        icon: icon('scarves-accessories'),
        types: [
          { name: 'Шёлковые платки',     icon: icon('silk-scarf') },
          { name: 'Кашемировые шарфы',   icon: icon('cashmere-scarf') },
          { name: 'Палантины',           icon: icon('shawl-scarf') },
          { name: 'Банданы',             icon: icon('bandana-scarf') },
        ],
      },
      {
        name: 'Украшения',
        icon: icon('jewelry-accessories'),
        types: [
          { name: 'Колье',               icon: icon('necklace-jewelry') },
          { name: 'Серьги',              icon: icon('earrings-jewelry') },
          { name: 'Браслеты',            icon: icon('bracelet-jewelry') },
          { name: 'Кольца',              icon: icon('ring-jewelry') },
        ],
      },
    ],
  },
];

// 5 product name suffixes (gender-neutral loan words — no Russian inflection needed)
const VARIANTS = ['Classic', 'Premium', 'Luxe', 'Basic', 'Trend'];

// Deterministic price ladder — avoids Math.random() so re-runs are identical
const BASE_PRICES = [1490, 2290, 3590, 4990, 6890, 8990, 12990, 16990, 21990, 28990];
const pickPrice = (ci: number, si: number, ti: number) =>
  BASE_PRICES[(ci * 4 + si * 2 + ti) % BASE_PRICES.length];

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
  console.log('🗑  Clearing catalog data...');
  await prisma.orderItem.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany(); // cascades → subcategory → subSubcategory
  console.log('   Done.\n🌱  Seeding...\n');

  let skuN = 1;
  let prodIdx = 0;

  for (let ci = 0; ci < CATALOG.length; ci++) {
    const catDef = CATALOG[ci];
    const category = await prisma.category.create({
      data: { name: catDef.name, iconUrl: catDef.icon, sortOrder: ci },
    });

    for (let si = 0; si < catDef.subcategories.length; si++) {
      const subDef = catDef.subcategories[si];
      const sub = await prisma.subcategory.create({
        data: { categoryId: category.id, name: subDef.name, iconUrl: subDef.icon, sortOrder: si },
      });

      for (let ti = 0; ti < subDef.types.length; ti++) {
        const typeDef = subDef.types[ti];
        const type = await prisma.subSubcategory.create({
          data: { subcategoryId: sub.id, name: typeDef.name, iconUrl: typeDef.icon, sortOrder: ti },
        });

        const basePrice = pickPrice(ci, si, ti);
        const minQty = [1, 1, 2, 3, 5][ti];

        for (let pi = 0; pi < 5; pi++) {
          const p = prodIdx++;
          const price = basePrice + pi * Math.round(basePrice * 0.05);
          await prisma.product.create({
            data: {
              subSubcategoryId: type.id,
              name: `${typeDef.name} ${VARIANTS[pi]}`,
              description: `${subDef.name} — ${typeDef.name}. Вариант ${VARIANTS[pi]}.`,
              sku: `SKU-${String(skuN++).padStart(4, '0')}`,
              keywords: [catDef.name, subDef.name, typeDef.name, VARIANTS[pi]].map((k) => k.toLowerCase()),
              minOrderQty: minQty,
              basePrice: price,
              weightKg: +((0.2 + (p % 7) * 0.3).toFixed(3)),
              volumeM3: +((0.001 + (p % 5) * 0.002).toFixed(4)),
              status: ProductStatus.ACTIVE,
              media: {
                create: [
                  { url: photo(`p${p}a`), type: 'photo', sortOrder: 0 },
                  { url: photo(`p${p}b`), type: 'photo', sortOrder: 1 },
                ],
              },
              priceTiers: {
                create: [
                  { minQty: minQty * 3,  price: +(price * 0.92).toFixed(2) },
                  { minQty: minQty * 6,  price: +(price * 0.83).toFixed(2) },
                  { minQty: minQty * 12, price: +(price * 0.75).toFixed(2) },
                ],
              },
            },
          });
        }

        console.log(`  ✓  ${catDef.name} › ${subDef.name} › ${typeDef.name}`);
      }
    }
  }

  console.log(`\n✅  Done — 6 categories, 24 subcategories, 96 types, ${prodIdx} products.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
