// Minimal mock of the Zarify API for driving the storefront locally:
// categories tree, products (with sort / search / paging), one product
// detail, profile, cart, notifications, currencies, delivery, orders, chat.
// Any Bearer token = signed in.
const http = require('http');

const PORT = Number(process.env.MOCK_PORT || 3999);
const IMG = (seed, w = 600, h = 700) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
// Nothing serves it here (the tests check the player, not playback); point
// MOCK_VIDEO_URL at a real clip to watch it by hand.
const VIDEO = process.env.MOCK_VIDEO_URL || `http://127.0.0.1:${PORT}/media/clip.mp4`;

// Home banners. b2 has no phone picture (phones letterbox the wide one); b3 is
// for Russian only — GET /banners filters by Accept-Language like the API.
const banners = [
  { id: 'b1', title: 'Осенняя распродажа', imageUrl: IMG('banner1', 1920, 480), mobileImageUrl: IMG('banner1m', 1080, 540), linkUrl: '/product/p2', languages: [] },
  { id: 'b2', title: null, imageUrl: IMG('banner2', 1920, 480), mobileImageUrl: null, linkUrl: '/catalog/list?search=%D0%BF%D0%BB%D0%B0%D1%82%D1%8C%D0%B5', languages: [] },
  { id: 'b3', title: 'Только по-русски', imageUrl: IMG('banner3', 1920, 480), mobileImageUrl: IMG('banner3m', 1080, 540), linkUrl: 'https://example.com/', languages: ['ru'] },
];

const categories = [
  { id: 'c1', name: 'Женская одежда', nameLang: 'ru', iconUrl: null, sortOrder: 1, subcategories: [
    { id: 's1', name: 'Платья', iconUrl: null, sortOrder: 1, categoryId: 'c1', subSubcategories: [
      { id: 'ss1', name: 'Вечерние', iconUrl: null, sortOrder: 1, subcategoryId: 's1' },
      { id: 'ss2', name: 'Повседневные', iconUrl: null, sortOrder: 2, subcategoryId: 's1' },
    ] },
    { id: 's2', name: 'Блузы', iconUrl: null, sortOrder: 2, categoryId: 'c1', subSubcategories: [] },
  ] },
  { id: 'c2', name: 'Обувь', iconUrl: IMG('shoes', 200, 200), sortOrder: 2, subcategories: [
    { id: 's3', name: 'Кроссовки', iconUrl: null, sortOrder: 1, categoryId: 'c2', subSubcategories: [] },
  ] },
  { id: 'c3', name: 'Аксессуары', iconUrl: null, sortOrder: 3, subcategories: [] },
  { id: 'c4', name: 'Сумки', iconUrl: null, sortOrder: 4, subcategories: [] },
  { id: 'c5', name: 'Украшения', iconUrl: null, sortOrder: 5, subcategories: [] },
  { id: 'c6', name: 'Детская одежда', iconUrl: null, sortOrder: 6, subcategories: [] },
];

const products = Array.from({ length: 30 }, (_, i) => ({
  id: `p${i + 1}`,
  name: i % 3 === 0
    ? `Платье миди с длинным рукавом, артикул ${1000 + i}`
    : i % 3 === 1 ? `Кроссовки кожаные ${1000 + i}` : `Сумка кросс-боди ${1000 + i}`,
  nameLang: 'ru',
  sku: `SKU-${1000 + i}`,
  // Catalog prices are yuan, like the API's.
  basePrice: 100 + i * 11,
  minOrderQty: i % 2 === 0 ? 10 : 50,
  thumbnailUrl: i % 7 === 6 ? null : IMG(`p${i}`),
  stock: 0,
  status: i % 9 === 8 ? 'OUT_OF_STOCK' : 'ACTIVE',
  isActive: true,
  categoryName: 'Женская одежда',
  subcategoryName: i % 3 === 0 ? 'Платья' : i % 3 === 1 ? 'Кроссовки' : 'Сумки',
  subSubcategoryName: null,
  priceTiers: i % 2 === 0 ? [{ minQty: 50, price: 90 + i * 10 }, { minQty: 200, price: 80 + i * 9 }] : [],
  variantsCount: 0,
  // Score as the API blends it; ratingCount = real buyer ratings (0 = baseline only).
  rating: [4.8, 4.9, 4.7, 4.6][i % 4],
  ratingCount: i % 4 === 0 ? 0 : i,
  createdAt: new Date(Date.now() - i * 86400000).toISOString(),
}));

// p3 comes in shoe sizes: its axis lists every size 15–44, like a real
// characteristic, but the product exists only in 37–39, and 39 is hidden.
const SHOE_SIZES = Array.from({ length: 30 }, (_, k) => 15 + k);
const sizeName = { characteristicId: 'size', characteristicName: 'Shoe size', characteristicNameRu: 'Размер обуви', characteristicNameTr: null, characteristicNameFa: null, characteristicNameEs: null };
const sizeVariants = (p) => ({
  variantAxes: [{
    ...sizeName, unit: null, sortOrder: 0,
    values: SHOE_SIZES.map((n, k) => ({ id: `sz${n}`, value: String(n), valueRu: String(n), valueTr: null, valueFa: null, sortOrder: k })),
  }],
  variants: [[37, 'ACTIVE'], [38, 'ACTIVE'], [39, 'HIDDEN']].map(([n, status], k) => ({
    id: `${p.id}-v${n}`, sku: `${p.sku}-${n}`, price: p.basePrice, hasPriceOverride: false,
    weightKg: 0.4, volumeM3: 0.002, minOrderQty: p.minOrderQty, hasMinOrderQtyOverride: false,
    thumbnailUrl: null, status, sortOrder: k,
    values: [{ ...sizeName, valueId: `sz${n}`, value: String(n), valueRu: String(n), valueTr: null, valueFa: null }],
  })),
});

// p6 comes in two colours, translated into Persian and Spanish.
const colourName = {
  characteristicId: 'colour', characteristicName: 'Colour', characteristicNameRu: 'Цвет',
  characteristicNameTr: null, characteristicNameFa: 'رنگ', characteristicNameEs: 'Color',
};
const COLOURS = [
  { id: 'black', value: 'Black', valueRu: 'Чёрный', valueTr: null, valueFa: 'مشکی', valueEs: 'Negro' },
  { id: 'beige', value: 'Beige', valueRu: 'Бежевый', valueTr: null, valueFa: 'بژ', valueEs: 'Beige' },
];
const colourVariants = (p) => ({
  variantAxes: [{ ...colourName, unit: null, sortOrder: 0, values: COLOURS.map((c, k) => ({ ...c, sortOrder: k })) }],
  variants: COLOURS.map(({ id, ...texts }, k) => ({
    id: `${p.id}-${id}`, sku: `${p.sku}-${id}`, price: p.basePrice, hasPriceOverride: false,
    weightKg: 0.4, volumeM3: 0.002, minOrderQty: p.minOrderQty, hasMinOrderQtyOverride: false,
    thumbnailUrl: null, status: 'ACTIVE', sortOrder: k,
    values: [{ ...colourName, valueId: id, ...texts }],
  })),
});

const detail = (p) => ({
  ...p,
  description: 'Оптовая партия. Модели и расцветки в ассортименте в рамках описания.\nТкань: вискоза 95%, эластан 5%.',
  descriptionLang: 'ru',
  keywords: [],
  weightKg: 0.4,
  volumeM3: 0.002,
  categoryId: 'c1',
  subcategoryId: 's1',
  subSubcategoryId: 'ss1',
  media: [
    { id: 'm1', url: IMG(`${p.id}a`, 900, 900), type: 'photo', sortOrder: 0 },
    // p5's second gallery item is a video.
    p.id === 'p5'
      ? { id: 'm2', url: VIDEO, type: 'video', sortOrder: 1 }
      : { id: 'm2', url: IMG(`${p.id}b`, 900, 900), type: 'photo', sortOrder: 1 },
    { id: 'm3', url: IMG(`${p.id}c`, 900, 900), type: 'photo', sortOrder: 2 },
  ],
  characteristics: [
    {
      id: 'pc1', characteristicId: 'ch1', characteristicName: 'Material', characteristicNameRu: 'Материал',
      characteristicNameTr: 'Malzeme', characteristicNameFa: 'جنس', characteristicNameEs: 'Material',
      valueId: 'v1', value: 'Viscose', valueRu: 'Вискоза', valueTr: 'Viskon', valueFa: 'ویسکوز', valueEs: 'Viscosa',
      unit: null, sortOrder: 0,
    },
    // Translated into Russian only: the other languages show the English.
    {
      id: 'pc2', characteristicId: 'ch2', characteristicName: 'Width', characteristicNameRu: 'Ширина',
      characteristicNameTr: null, characteristicNameFa: null, characteristicNameEs: null,
      valueId: 'v9', value: '140', valueRu: '140', valueTr: null, valueFa: null, valueEs: null,
      unit: 'cm', sortOrder: 1,
    },
  ],
  variants: [],
  variantAxes: [],
  ...(p.id === 'p3' ? sizeVariants(p) : {}),
  ...(p.id === 'p6' ? colourVariants(p) : {}),
});

const profile = {
  id: 'u1', email: 'buyer@zarify.test', role: 'BUYER', fullName: 'Анна Петрова', companyName: 'ООО Мода',
  phone: '+7 900 000-00-00', inn: null, kpp: null, legalName: null, language: 'RU', currency: 'RUB',
};

let cartLines = [
  { id: 'cl1', product: products[0], quantity: 50, unitPrice: 90, total: 4500, variant: null, variantLabel: null },
  { id: 'cl2', product: products[1], quantity: 50, unitPrice: products[1].basePrice, total: products[1].basePrice * 50, variant: null, variantLabel: null },
];
// Roubles per yuan, as GET /currency/cbr below answers it.
const CNY_RATE = 12.7;
const kopecks = (n) => Math.round(n * 100) / 100;
const cartView = () => ({
  items: cartLines,
  subtotal: cartLines.reduce((s, l) => s + l.total, 0),
  // The cart in roubles, converted per unit to the kopeck like the API does.
  settlement: {
    currency: 'RUB',
    rate: CNY_RATE,
    subtotal: kopecks(cartLines.reduce((s, l) => s + kopecks(l.unitPrice * CNY_RATE) * l.quantity, 0)),
  },
  totalWeight: 0.4 * cartLines.reduce((s, l) => s + l.quantity, 0),
  totalVolume: 0.002 * cartLines.reduce((s, l) => s + l.quantity, 0),
  itemCount: cartLines.length,
});
// The API's whole-lots rule: a line is a multiple of the minimum order quantity.
const badLot = (quantity, lot) =>
  !Number.isInteger(quantity) || quantity < lot || quantity % lot !== 0
    ? { message: `Quantity must be a multiple of ${lot}, the minimum order quantity` }
    : null;

const addresses = [
  { id: 'a1', country: 'RU', city: 'Москва', street: 'Тверская', building: '12', apartment: '4', zipCode: '125009', label: 'Склад' },
];
// What GET /addresses/suggest answers (the shape of the API's DaData mapping).
const addressSuggestions = [
  { value: 'г Москва, ул Тверская, д 12', unrestrictedValue: '125009, г Москва, ул Тверская, д 12', country: 'RU', city: 'Москва', street: 'ул Тверская', building: '12', zipCode: '125009', precision: 'house' },
  { value: 'г Москва, ул Тверская, д 12 стр 1', unrestrictedValue: '125009, г Москва, ул Тверская, д 12 стр 1', country: 'RU', city: 'Москва', street: 'ул Тверская', building: '12 стр 1', zipCode: '125009', precision: 'house' },
  { value: 'г Москва, ул Тверская', unrestrictedValue: '125009, г Москва, ул Тверская', country: 'RU', city: 'Москва', street: 'ул Тверская', zipCode: '125009', precision: 'street' },
];
const matchesQuery = (s, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => s.unrestrictedValue.toLowerCase().includes(w));
const tariffs = [
  { id: 't1', country: 'RU', deliveryType: 'TRUCK', ratePerKg: 120, ratePerM3: 9000, fixedFee: 1500 },
  { id: 't2', country: 'RU', deliveryType: 'AIR', ratePerKg: 480, ratePerM3: 30000, fixedFee: 2500 },
  { id: 't3', country: 'RU', deliveryType: 'RAILWAY', ratePerKg: 90, ratePerM3: 7000, fixedFee: 1000 },
];
const orders = [
  { id: 'o1', orderNumber: 'ZF-2026-0001', status: 'NEW', paymentStatus: 'UNPAID', paymentStage: 'AWAITING_DEPOSIT', amountDue: 3250, total: 65000, createdAt: new Date().toISOString(), itemCount: 2 },
  { id: 'o2', orderNumber: 'ZF-2026-0002', status: 'SHIPPED', paymentStatus: 'PAID', paymentStage: 'PAID', amountDue: 0, total: 128000, createdAt: new Date(Date.now() - 5 * 86400000).toISOString(), itemCount: 4 },
  { id: 'o3', orderNumber: 'ZF-2026-0003', status: 'DELIVERED', paymentStatus: 'PAID', paymentStage: 'PAID', amountDue: 0, total: 186400, createdAt: new Date(Date.now() - 12 * 86400000).toISOString(), itemCount: 3 },
];
// The buyer's ratings (product id → 1–5), as PUT /products/:id/rating stores them.
const myRatings = new Map([['p2', 5]]);
const orderLine = (id, product, quantity, variantLabel) => ({
  id, productId: product.id, variantId: null,
  name: variantLabel ? `${product.name} — ${variantLabel}` : product.name,
  sku: product.sku, variantLabel: variantLabel ?? null, thumbnailUrl: product.thumbnailUrl,
  // Order money is roubles: the yuan price converted when the order was placed.
  quantity, unitPrice: kopecks(product.basePrice * CNY_RATE), total: kopecks(kopecks(product.basePrice * CNY_RATE) * quantity),
  weightKg: 0.4, volumeM3: 0.002, myRating: myRatings.get(product.id) ?? null,
});
const orderDetail = (o) => {
  const items = o.status === 'DELIVERED'
    ? [orderLine('i1', products[0], 50, 'Чёрный'), orderLine('i2', products[0], 30, 'Бежевый'), orderLine('i3', products[1], 100), orderLine('i4', products[2], 20)]
    : [orderLine('i1', products[0], 50), orderLine('i3', products[1], 50)];
  const subtotal = items.reduce((s, l) => s + l.total, 0);
  return {
    ...o, items, subtotal, deliveryCost: 4500, total: subtotal + 4500, country: 'RU', deliveryType: 'TRUCK',
    trackingNumber: null, paidAt: null, addressFull: { ...addresses[0], latitude: null, longitude: null },
    deliveryBreakdown: null, canRate: o.status === 'DELIVERED',
    payment: { stage: o.paymentStage, currency: 'RUB', purpose: null, amountDue: o.amountDue, depositPercent: 5, depositAmount: 0,
      finalDeliveryCost: null, priceAdjustment: null, adjustmentNote: null, finalTotal: null, confirmedAt: null, paidAmount: 0, payments: [] },
  };
};

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
  });
}

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  const auth = Boolean(req.headers.authorization);
  const body = req.method === 'GET' ? {} : await readBody(req);
  console.log(req.method, p, url.search);

  // Account deletion: 'wrong-pass' and 'has-orders' play the API's two refusals.
  if (p === '/profile/delete-account' && req.method === 'POST') {
    if (body.password === 'wrong-pass') {
      return send(res, 400, { statusCode: 400, code: 'WRONG_PASSWORD', message: 'The password is incorrect' });
    }
    if (body.password === 'has-orders') {
      return send(res, 409, { statusCode: 409, code: 'ACTIVE_ORDERS', message: 'Orders in progress', orders: ['ZS-20261019-0004'] });
    }
    return send(res, 200, { deleted: true, ordersKept: 0 });
  }
  // Buyers who are not approved: the email picks the state, 'wrong-pass' a wrong
  // password, and 'approved-meanwhile@' one approved after the refused login.
  if (p === '/auth/login' && req.method === 'POST') {
    const refusals = {
      'pending@example.com': 'REGISTRATION_PENDING',
      'approved-meanwhile@example.com': 'REGISTRATION_PENDING',
      'rejected@example.com': 'REGISTRATION_REJECTED',
      'resubmit@example.com': 'REGISTRATION_RESUBMIT',
    };
    const code = body.password === 'wrong-pass' ? undefined : refusals[body.email];
    if (code) return send(res, 403, { statusCode: 403, code, message: 'Not approved' });
    return send(res, 401, { statusCode: 401, message: 'Invalid email or password' });
  }
  if (p === '/auth/cancel-registration' && req.method === 'POST') {
    if (body.email === 'approved-meanwhile@example.com') {
      return send(res, 400, { statusCode: 400, code: 'CANCEL_NOT_ALLOWED', message: 'Already approved' });
    }
    return send(res, 200, { status: 'CANCELLED' });
  }
  if (p === '/categories') return send(res, 200, categories);
  if (p === '/contacts') {
    return send(res, 200, {
      telegram: 'naas_zarify', whatsapp: '+79991234567', wechatId: 'naas-zarify', wechatQrUrl: IMG('wechat-qr', 300, 300),
    });
  }
  if (p === '/banners') {
    const lang = String(req.headers['accept-language'] || 'ru').split(/[-,;]/)[0];
    const live = banners.filter((b) => b.languages.length === 0 || b.languages.includes(lang));
    return send(res, 200, live.map(({ languages, ...b }) => b));
  }
  if (p === '/products') {
    let list = [...products];
    const search = url.searchParams.get('search');
    if (search) list = list.filter((x) => x.name.toLowerCase().includes(search.toLowerCase()));
    const sortBy = url.searchParams.get('sortBy');
    const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 1 : -1;
    if (sortBy === 'basePrice') list.sort((a, b) => (a.basePrice - b.basePrice) * sortOrder);
    const pageSize = Number(url.searchParams.get('pageSize') || 24);
    const page = Number(url.searchParams.get('page') || 1);
    return send(res, 200, { data: list.slice((page - 1) * pageSize, page * pageSize), meta: { total: list.length } });
  }
  if (p === '/products/filter-options') return send(res, 200, { attributes: [{ id: 'ch1', name: 'Material', nameRu: 'Материал', nameTr: null, sortOrder: 1, values: [{ id: 'v1', value: 'Viscose', valueRu: 'Вискоза', valueTr: null, sortOrder: 1 }, { id: 'v2', value: 'Cotton', valueRu: 'Хлопок', valueTr: null, sortOrder: 2 }] }], variants: [] });
  // Before the product-detail route, which would take any /products/... path.
  if (/^\/products\/[^/]+\/rating$/.test(p) && req.method === 'PUT') {
    if (!auth) return send(res, 401, { message: 'unauthorized' });
    const productId = p.split('/')[2];
    const product = products.find((x) => x.id === productId);
    if (!product) return send(res, 404, { message: 'Product not found' });
    if (!Number.isInteger(body.value) || body.value < 1 || body.value > 5) return send(res, 400, { message: 'value must be 1–5' });
    const isNew = !myRatings.has(productId);
    myRatings.set(productId, body.value);
    if (isNew) product.ratingCount += 1;
    return send(res, 200, { productId, rating: product.rating, ratingCount: product.ratingCount, myRating: body.value });
  }
  if (p.startsWith('/products/')) {
    const found = products.find((x) => x.id === p.slice('/products/'.length));
    return found ? send(res, 200, detail(found)) : send(res, 404, { message: 'not found' });
  }
  if (p === '/currency/cbr') return send(res, 200, { rates: [
    { code: 'RUB', name: 'Российский рубль', rateToRub: 1, payable: true },
    { code: 'USD', name: 'Доллар США', rateToRub: 92.5, payable: true },
    { code: 'CNY', name: 'Китайский юань', rateToRub: 12.7, payable: true },
    { code: 'TRY', name: 'Турецкая лира', rateToRub: 2.8, payable: true },
    { code: 'EUR', name: 'Евро', rateToRub: 100.2, payable: false },
  ] });
  if (!auth) return send(res, 401, { message: 'unauthorized' });
  if (p === '/profile' && req.method === 'GET') return send(res, 200, profile);
  if (p === '/profile' && req.method === 'PATCH') return send(res, 200, { ...profile, ...body });
  if (p === '/cart' && req.method === 'GET') return send(res, 200, cartView());
  if (p === '/cart' && req.method === 'POST') {
    const prod = products.find((x) => x.id === body.productId);
    if (!prod) return send(res, 404, { message: 'Product not found' });
    const refused = badLot(body.quantity, prod.minOrderQty);
    if (refused) return send(res, 400, refused);
    const existing = cartLines.find((l) => l.product.id === body.productId);
    if (existing) existing.quantity += body.quantity; else cartLines.push({ id: `cl${Date.now()}`, product: prod, quantity: body.quantity, unitPrice: prod.basePrice, total: prod.basePrice * body.quantity, variant: null, variantLabel: null });
    cartLines = cartLines.map((l) => ({ ...l, total: l.unitPrice * l.quantity }));
    return send(res, 200, cartView());
  }
  if (p.startsWith('/cart/') && req.method === 'PATCH') {
    const line = cartLines.find((l) => l.id === p.slice(6));
    const refused = line && badLot(body.quantity, line.product.minOrderQty);
    if (refused) return send(res, 400, refused);
    cartLines = cartLines.map((l) => (l.id === p.slice(6) ? { ...l, quantity: body.quantity, total: l.unitPrice * body.quantity } : l));
    return send(res, 200, cartView());
  }
  if (p.startsWith('/cart/') && req.method === 'DELETE') { cartLines = cartLines.filter((l) => l.id !== p.slice(6)); return send(res, 204); }
  if (p === '/cart' && req.method === 'DELETE') { cartLines = []; return send(res, 204); }
  if (p === '/notifications/unread-count') return send(res, 200, { count: 2 });
  if (p === '/notifications') return send(res, 200, []);
  if (p === '/addresses' && req.method === 'GET') return send(res, 200, addresses);
  if (p === '/addresses' && req.method === 'POST') { const a = { id: `a${Date.now()}`, ...body }; addresses.push(a); return send(res, 201, a); }
  if (p === '/addresses/suggest') return send(res, 200, { status: 'OK', suggestions: addressSuggestions.filter((s) => matchesQuery(s, url.searchParams.get('q') || '')) });
  if (p === '/addresses/resolve') {
    const found = addressSuggestions.find((s) => s.unrestrictedValue === url.searchParams.get('q'));
    return send(res, 200, { status: 'OK', address: found ? { ...found, latitude: 55.7596, longitude: 37.6097 } : null });
  }
  if (p.startsWith('/addresses/') && req.method === 'PATCH') {
    const i = addresses.findIndex((a) => a.id === p.slice('/addresses/'.length));
    if (i < 0) return send(res, 404, { message: 'not found' });
    addresses[i] = { ...addresses[i], ...body };
    return send(res, 200, addresses[i]);
  }
  if (p.startsWith('/addresses/') && req.method === 'DELETE') {
    const i = addresses.findIndex((a) => a.id === p.slice('/addresses/'.length));
    if (i >= 0) addresses.splice(i, 1);
    return send(res, 200, { deleted: true });
  }
  if (p === '/delivery/quote') {
    // One warehouse, one zone: each transport priced from the matching tariff.
    const view = cartView();
    const options = ['AIR', 'TRUCK', 'RAILWAY'].map((deliveryType) => {
      const tr = tariffs.find((x) => x.deliveryType === deliveryType);
      if (!tr) return { deliveryType, available: false, cost: null, transitDaysMin: null, transitDaysMax: null, shipments: [], unavailableReason: 'NO_RATE' };
      const w = view.totalWeight * tr.ratePerKg; const v = view.totalVolume * tr.ratePerM3;
      const cost = Math.max(w, v) + tr.fixedFee;
      return { deliveryType, available: true, cost, transitDaysMin: 10, transitDaysMax: 20, unavailableReason: null,
        shipments: [{ warehouseId: 'wh', warehouseName: 'Склад', warehouseCountry: 'CN', warehouseCity: 'Guangzhou', lineCount: cartLines.length, weightKg: view.totalWeight, volumeM3: view.totalVolume, ratePerKg: tr.ratePerKg, ratePerM3: tr.ratePerM3, fixedFee: tr.fixedFee, minCharge: 0, appliedCost: w >= v ? 'weight' : 'volume', cost, transitDaysMin: 10, transitDaysMax: 20 }] };
    });
    return send(res, 200, { country: 'RU', city: 'Москва', zone: { id: 'z', name: 'Вся Россия' }, totalWeightKg: view.totalWeight, totalVolumeM3: view.totalVolume, options });
  }
  if (p === '/delivery/tariffs') return send(res, 200, tariffs);
  if (p === '/delivery/calculate') { const tr = tariffs.find((x) => x.deliveryType === body.deliveryType) || tariffs[0]; const w = body.totalWeightKg * tr.ratePerKg; const v = body.totalVolumeM3 * tr.ratePerM3; return send(res, 200, { country: body.country, deliveryType: body.deliveryType, cost: Math.max(w, v) + tr.fixedFee, breakdown: { weightCost: w, volumeCost: v, appliedCost: w >= v ? 'weight' : 'volume', fixedFee: tr.fixedFee } }); }
  if (p === '/orders' && req.method === 'GET') return send(res, 200, orders);
  if (p === '/orders' && req.method === 'POST') return send(res, 201, { ...orders[0], id: 'o1' });
  if (/^\/orders\/o\d+$/.test(p) && req.method === 'GET') {
    const found = orders.find((o) => o.id === p.slice('/orders/'.length));
    return found ? send(res, 200, orderDetail(found)) : send(res, 404, { message: 'not found' });
  }
  // A buyer has one conversation with the shop ('support'), listed even before the first message.
  if (p === '/chat/threads') return send(res, 200, [{ partnerId: 'support', partnerName: 'Naas Zarify', lastMessage: 'Здравствуйте!', lastMessageAt: new Date().toISOString(), unreadCount: 1 }]);
  if (p.startsWith('/chat/messages/')) return send(res, 200, [
    { id: 'msg1', senderId: 'm1', receiverId: 'u1', buyerId: 'u1', fromStaff: true, senderName: 'Менеджер Ольга', text: 'Здравствуйте! Чем могу помочь?', isRead: true, createdAt: new Date(Date.now() - 3600000).toISOString() },
    { id: 'msg2', senderId: 'u1', receiverId: null, buyerId: 'u1', fromStaff: false, senderName: null, text: 'Добрый день, интересует партия платьев.', isRead: true, createdAt: new Date(Date.now() - 3500000).toISOString() },
  ]);
  return send(res, 200, {});
}).listen(PORT, '127.0.0.1', () => console.log(`mock api on http://127.0.0.1:${PORT}`));
