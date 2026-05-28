import { PrismaClient, Role, Country, DeliveryType, Currency, Language } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ─── Users ───
  const passwordHash = await bcrypt.hash('Test1234', 12);

  const buyer = await prisma.user.upsert({
    where: { email: 'buyer@zarify.test' },
    update: {},
    create: {
      email: 'buyer@zarify.test',
      password: passwordHash,
      role: Role.BUYER,
      fullName: 'Иван Петров',
      companyName: 'ООО «Оптторг»',
      phone: '+79001234567',
      language: Language.RU,
      currency: Currency.RUB,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@zarify.test' },
    update: {},
    create: {
      email: 'manager@zarify.test',
      password: passwordHash,
      role: Role.MANAGER,
      fullName: 'Анна Сидорова',
      language: Language.RU,
      currency: Currency.RUB,
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: 'owner@zarify.test' },
    update: {},
    create: {
      email: 'owner@zarify.test',
      password: passwordHash,
      role: Role.OWNER,
      fullName: 'Алексей Козлов',
      language: Language.RU,
      currency: Currency.RUB,
    },
  });

  console.log('  ✓ Users created:', { buyer: buyer.email, manager: manager.email, owner: owner.email });

  // ─── Addresses for buyer ───
  await prisma.address.createMany({
    data: [
      {
        userId: buyer.id,
        country: Country.RU,
        city: 'Москва',
        street: 'ул. Тверская',
        building: '12',
        zipCode: '125009',
        label: 'Офис',
        isPrimary: true,
      },
      {
        userId: buyer.id,
        country: Country.TR,
        city: 'Istanbul',
        street: 'Istiklal Caddesi',
        building: '45',
        zipCode: '34430',
        label: 'Склад Турция',
        isPrimary: false,
      },
    ],
    skipDuplicates: true,
  });
  console.log('  ✓ Addresses created');

  // ─── Categories (10) ───
  const categoryNames = [
    'Электроника', 'Одежда', 'Обувь', 'Аксессуары', 'Товары для дома',
    'Спорт и отдых', 'Красота и здоровье', 'Продукты питания', 'Канцтовары', 'Инструменты',
  ];

  const categories = [];
  for (let i = 0; i < categoryNames.length; i++) {
    const cat = await prisma.category.upsert({
      where: { id: `cat-${i + 1}` },
      update: {},
      create: {
        id: `cat-${i + 1}`,
        name: categoryNames[i],
        sortOrder: i,
      },
    });
    categories.push(cat);
  }
  console.log(`  ✓ ${categories.length} categories created`);

  // ─── Subcategories (2 per category = 20) ───
  const subcategoryMap: Record<string, string[]> = {
    'Электроника': ['Смартфоны', 'Аксессуары для телефонов'],
    'Одежда': ['Мужская одежда', 'Женская одежда'],
    'Обувь': ['Кроссовки', 'Ботинки'],
    'Аксессуары': ['Сумки', 'Ремни'],
    'Товары для дома': ['Текстиль', 'Посуда'],
    'Спорт и отдых': ['Фитнес', 'Туризм'],
    'Красота и здоровье': ['Косметика', 'Гигиена'],
    'Продукты питания': ['Снэки', 'Напитки'],
    'Канцтовары': ['Письменные принадлежности', 'Бумага'],
    'Инструменты': ['Ручной инструмент', 'Электроинструмент'],
  };

  const subcategories = [];
  for (const cat of categories) {
    const subs = subcategoryMap[cat.name] || ['Подкатегория 1', 'Подкатегория 2'];
    for (let j = 0; j < subs.length; j++) {
      const sub = await prisma.subcategory.upsert({
        where: { id: `sub-${cat.id}-${j + 1}` },
        update: {},
        create: {
          id: `sub-${cat.id}-${j + 1}`,
          categoryId: cat.id,
          name: subs[j],
          sortOrder: j,
        },
      });
      subcategories.push(sub);
    }
  }
  console.log(`  ✓ ${subcategories.length} subcategories created`);

  // ─── Products (50 — spread across subcategories) ───
  let productCount = 0;
  for (let i = 0; i < 50; i++) {
    const sub = subcategories[i % subcategories.length];
    const idx = i + 1;
    const basePrice = 100 + Math.floor(Math.random() * 900); // 100–999
    const minQty = [10, 20, 50, 100][i % 4];

    await prisma.product.upsert({
      where: { sku: `ZS-${String(idx).padStart(4, '0')}` },
      update: {},
      create: {
        subcategoryId: sub.id,
        name: `Товар ${idx} — ${sub.name}`,
        description: `Описание тестового товара ${idx}. Категория: ${sub.name}. Оптовая партия от ${minQty} шт.`,
        sku: `ZS-${String(idx).padStart(4, '0')}`,
        keywords: [sub.name.toLowerCase(), `товар${idx}`, 'тест'],
        minOrderQty: minQty,
        basePrice: basePrice,
        stock: 500 + Math.floor(Math.random() * 5000),
        weightKg: +(0.1 + Math.random() * 5).toFixed(2),
        volumeM3: +(0.001 + Math.random() * 0.05).toFixed(4),
        priceTiers: {
          create: [
            { minQty: minQty * 2, price: +(basePrice * 0.9).toFixed(2) },
            { minQty: minQty * 5, price: +(basePrice * 0.8).toFixed(2) },
            { minQty: minQty * 10, price: +(basePrice * 0.7).toFixed(2) },
          ],
        },
      },
    });
    productCount++;
  }
  console.log(`  ✓ ${productCount} products with price tiers created`);

  // ─── Delivery Tariffs (3 countries × 3 types = 9) ───
  const tariffs = [
    { country: Country.RU, deliveryType: DeliveryType.TRUCK, ratePerKg: 50, ratePerM3: 3000, fixedFee: 5000 },
    { country: Country.RU, deliveryType: DeliveryType.RAILWAY, ratePerKg: 35, ratePerM3: 2000, fixedFee: 3000 },
    { country: Country.RU, deliveryType: DeliveryType.AIR, ratePerKg: 150, ratePerM3: 10000, fixedFee: 8000 },
    { country: Country.BY, deliveryType: DeliveryType.TRUCK, ratePerKg: 70, ratePerM3: 4000, fixedFee: 7000 },
    { country: Country.BY, deliveryType: DeliveryType.RAILWAY, ratePerKg: 50, ratePerM3: 2800, fixedFee: 5000 },
    { country: Country.BY, deliveryType: DeliveryType.AIR, ratePerKg: 200, ratePerM3: 13000, fixedFee: 10000 },
    { country: Country.TR, deliveryType: DeliveryType.TRUCK, ratePerKg: 120, ratePerM3: 7000, fixedFee: 15000 },
    { country: Country.TR, deliveryType: DeliveryType.RAILWAY, ratePerKg: 80, ratePerM3: 5000, fixedFee: 10000 },
    { country: Country.TR, deliveryType: DeliveryType.AIR, ratePerKg: 300, ratePerM3: 20000, fixedFee: 20000 },
  ];

  for (const t of tariffs) {
    await prisma.deliveryTariff.upsert({
      where: { country_deliveryType: { country: t.country, deliveryType: t.deliveryType } },
      update: {},
      create: t,
    });
  }
  console.log(`  ✓ ${tariffs.length} delivery tariffs created`);

  // ─── Currency Rates (mock) ───
  const rates = [
    { from: Currency.RUB, to: Currency.USD, rate: 0.0108 },
    { from: Currency.RUB, to: Currency.TRY, rate: 0.35 },
    { from: Currency.USD, to: Currency.RUB, rate: 92.5 },
    { from: Currency.USD, to: Currency.TRY, rate: 32.4 },
    { from: Currency.TRY, to: Currency.RUB, rate: 2.85 },
    { from: Currency.TRY, to: Currency.USD, rate: 0.031 },
  ];

  for (const r of rates) {
    await prisma.currencyRate.upsert({
      where: { from_to: { from: r.from, to: r.to } },
      update: { rate: r.rate },
      create: r,
    });
  }
  console.log(`  ✓ ${rates.length} currency rates created`);

  console.log('\n✅ Seed complete!');
  console.log('   Test accounts (password: Test1234):');
  console.log('   buyer@zarify.test   — Покупатель');
  console.log('   manager@zarify.test — Менеджер');
  console.log('   owner@zarify.test   — Владелец');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
