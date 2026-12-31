import {
  PrismaClient,
  Role,
  Country,
  DeliveryType,
  Currency,
  Language,
  RegistrationStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ─── Users ───
  const passwordHash = await bcrypt.hash('Test1234', 12);

  const buyer = await prisma.user.upsert({
    where: { email: 'buyer@zarify.test' },
    update: { registrationStatus: RegistrationStatus.APPROVED },
    create: {
      email: 'buyer@zarify.test',
      password: passwordHash,
      role: Role.BUYER,
      fullName: 'Иван Петров',
      companyName: 'ООО «Оптторг»',
      phone: '+79001234567',
      language: Language.RU,
      currency: Currency.RUB,
      registrationStatus: RegistrationStatus.APPROVED,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@zarify.test' },
    update: {
      managedCountries: [Country.RU, Country.BY, Country.TR],
      registrationStatus: RegistrationStatus.APPROVED,
    },
    create: {
      email: 'manager@zarify.test',
      password: passwordHash,
      role: Role.MANAGER,
      fullName: 'Анна Сидорова',
      language: Language.RU,
      currency: Currency.RUB,
      managedCountries: [Country.RU, Country.BY, Country.TR],
      registrationStatus: RegistrationStatus.APPROVED,
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: 'owner@zarify.test' },
    update: { registrationStatus: RegistrationStatus.APPROVED },
    create: {
      email: 'owner@zarify.test',
      password: passwordHash,
      role: Role.OWNER,
      fullName: 'Алексей Козлов',
      language: Language.RU,
      currency: Currency.RUB,
      registrationStatus: RegistrationStatus.APPROVED,
    },
  });

  // One manager per storefront country: {country}@naas-zarify.shop / Test1234
  const countryManagers: Array<{ email: string; country: Country; name: string }> = [
    { email: 'ru@naas-zarify.shop', country: Country.RU, name: 'Manager RU' },
    { email: 'by@naas-zarify.shop', country: Country.BY, name: 'Manager BY' },
    { email: 'tr@naas-zarify.shop', country: Country.TR, name: 'Manager TR' },
    { email: 'af@naas-zarify.shop', country: Country.AF, name: 'Manager AF' },
    { email: 'cn@naas-zarify.shop', country: Country.CN, name: 'Manager CN' },
  ];
  for (const m of countryManagers) {
    await prisma.user.upsert({
      where: { email: m.email },
      update: {
        password: passwordHash,
        managedCountries: [m.country],
        role: Role.MANAGER,
        registrationStatus: RegistrationStatus.APPROVED,
      },
      create: {
        email: m.email,
        password: passwordHash,
        role: Role.MANAGER,
        fullName: m.name,
        language: Language.RU,
        currency: Currency.RUB,
        managedCountries: [m.country],
        registrationStatus: RegistrationStatus.APPROVED,
      },
    });
  }

  console.log('  ✓ Users created:', {
    buyer: buyer.email,
    manager: manager.email,
    owner: owner.email,
    countryManagers: countryManagers.map((m) => m.email),
  });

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

  // ─── Sub-subcategories (2 per subcategory = 40) ───
  const subSubcategories = [];
  for (const sub of subcategories) {
    const types = [`${sub.name} (тип A)`, `${sub.name} (тип B)`];
    for (let k = 0; k < types.length; k++) {
      const ssub = await prisma.subSubcategory.upsert({
        where: { id: `ssub-${sub.id}-${k + 1}` },
        update: {},
        create: {
          id: `ssub-${sub.id}-${k + 1}`,
          subcategoryId: sub.id,
          name: types[k],
          sortOrder: k,
        },
      });
      subSubcategories.push(ssub);
    }
  }
  console.log(`  ✓ ${subSubcategories.length} sub-subcategories created`);

  // ─── Products (50 — spread across sub-subcategories) ───
  let productCount = 0;
  for (let i = 0; i < 50; i++) {
    const ssub = subSubcategories[i % subSubcategories.length];
    const idx = i + 1;
    const basePrice = 10 + Math.floor(Math.random() * 140); // CNY 10–150
    const minQty = [10, 20, 50, 100][i % 4];

    await prisma.product.upsert({
      where: { sku: `ZS-${String(idx).padStart(4, '0')}` },
      update: {},
      create: {
        subSubcategoryId: ssub.id,
        name: `Товар ${idx} — ${ssub.name}`,
        description: `Описание тестового товара ${idx}. Тип: ${ssub.name}. Оптовая партия от ${minQty} шт.`,
        sku: `ZS-${String(idx).padStart(4, '0')}`,
        keywords: [ssub.name.toLowerCase(), `товар${idx}`, 'тест'],
        minOrderQty: minQty,
        basePrice: basePrice,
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

  // ─── Delivery: 1 warehouse, 1 rest-of-country zone per country, 9 rates ───
  // Deterministic ids, and the same ids the warehouses migration gives a
  // database it converts, so the seed is re-runnable on either.
  await prisma.warehouse.upsert({
    where: { id: 'wh-default' },
    update: {},
    create: { id: 'wh-default', name: 'Основной склад', country: 'CN', city: 'Guangzhou', isDefault: true },
  });
  // Only the countries the shop delivers to; Country has more.
  const zoneNames = {
    [Country.RU]: 'Вся Россия',
    [Country.BY]: 'Вся Беларусь',
    [Country.TR]: 'Вся Турция',
  };
  for (const country of [Country.RU, Country.BY, Country.TR] as const) {
    await prisma.deliveryZone.upsert({
      where: { id: `zone-${country.toLowerCase()}` },
      update: {},
      create: { id: `zone-${country.toLowerCase()}`, country, name: zoneNames[country], cities: [], isFallback: true },
    });
  }
  const days = { AIR: [7, 12], TRUCK: [10, 20], RAILWAY: [18, 25] } as const;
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

  for (const { country, ...t } of tariffs) {
    const lane = { warehouseId: 'wh-default', zoneId: `zone-${country.toLowerCase()}`, deliveryType: t.deliveryType };
    await prisma.deliveryRate.upsert({
      where: { warehouseId_zoneId_deliveryType: lane },
      update: {},
      create: {
        ...lane,
        ...t,
        transitDaysMin: days[t.deliveryType][0],
        transitDaysMax: days[t.deliveryType][1],
      },
    });
  }
  console.log(`  ✓ 1 warehouse, 3 zones, ${tariffs.length} delivery rates created`);

  // ─── Currency Rates (mock) ───
  const rates = [
    // CNY is the system base currency for product prices.
    { from: Currency.CNY, to: Currency.RUB, rate: 12.5 },
    { from: Currency.CNY, to: Currency.USD, rate: 0.137 },
    { from: Currency.CNY, to: Currency.TRY, rate: 4.45 },
    { from: Currency.RUB, to: Currency.CNY, rate: 0.08 },
    { from: Currency.USD, to: Currency.CNY, rate: 7.3 },
    { from: Currency.TRY, to: Currency.CNY, rate: 0.225 },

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
  console.log('   manager@zarify.test — Менеджер (RU/BY/TR)');
  console.log('   owner@zarify.test   — Владелец');
  console.log('   ru@ / by@ / tr@ / af@ / cn@naas-zarify.shop — менеджеры по странам');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
