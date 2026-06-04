'use client';

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';

export type Locale = 'en' | 'ru' | 'tr';

export const LOCALES: { code: Locale; label: string; flag: string; countryCode: string }[] = [
  { code: 'en', label: 'EN', flag: '🇬🇧', countryCode: 'gb' },
  { code: 'ru', label: 'RU', flag: '🇷🇺', countryCode: 'ru' },
  { code: 'tr', label: 'TR', flag: '🇹🇷', countryCode: 'tr' },
];

type TranslationDict = Record<string, string | Record<string, string>>;
const translations: Record<Locale, Record<string, TranslationDict>> = {
  en: {
    nav: {
      catalog: 'Catalog',
      signIn: 'Sign In',
      getStarted: 'Get Started',
      tagline: 'Wholesale Atelier',
    },
    home: {
      heading: 'Where fashion is curated, not mass-produced',
      sub: 'Premium wholesale collections for discerning retailers. Delivered with the care your business deserves.',
      cta: 'Explore Collection',
      featCuration: 'Curated Selection',
      featCurationDesc: 'Every piece hand-selected by our team of fashion specialists for quality and style.',
      featWholesale: 'Wholesale Pricing',
      featWholesaleDesc: 'Transparent volume pricing that scales with your business needs.',
      featDelivery: 'Global Delivery',
      featDeliveryDesc: 'Reliable worldwide shipping with real-time tracking on every order.',
    },
    catalog: {
      title: 'Product Catalog',
      products: 'products available',
      search: 'Search products...',
      all: 'All',
      noProducts: 'No products found',
      tryDifferent: 'Try a different search or category',
      previous: 'Previous',
      next: 'Next',
      page: 'Page',
      of: 'of',
      from: 'from',
      category: 'Category',
      subcategory: 'Subcategory',
      price: 'Price',
      allCategories: 'All categories',
      allSubcategories: 'All subcategories',
      applyFilter: 'Apply Filter',
      clearFilter: 'Clear Filter',
      priceMin: 'Min',
      priceMax: 'Max',
      show: 'Show',
    },
    product: {
      back: 'Back',
      notFound: 'Product not found',
      backToCatalog: 'Back to catalog',
      volumePricing: 'Volume pricing',
      units: 'units',
      addToCart: 'Add to Cart',
      outOfStock: 'Out of Stock',
      inStock: 'in stock',
      unavailable: 'Currently unavailable',
      minOrder: 'Min. order:',
      reviews: 'reviews',
    },
    cart: {
      title: 'Shopping Cart',
      empty: 'Your cart is empty',
      emptyDesc: 'Browse the catalog to add products',
      browseCatalog: 'Browse Catalog',
      orderSummary: 'Order Summary',
      subtotal: 'Subtotal',
      items: 'items',
      shipping: 'Shipping',
      shippingCalc: 'Calculated at checkout',
      total: 'Total',
      checkout: 'Proceed to Checkout',
      signInCheckout: 'Sign in to Checkout',
      needAccount: 'You need an account to place orders',
    },
    checkout: {
      title: 'Checkout',
      selectBoth: 'Please select an address and delivery method',
      deliveryAddress: 'Delivery Address',
      addNew: '+ Add new address',
      saveAddress: 'Save Address',
      labelPlaceholder: 'Home, Office...',
      cityPlaceholder: 'Moscow',
      streetPlaceholder: 'Tverskaya st.',
      deliveryMethod: 'Delivery Method',
      businessDays: 'business days',
      summary: 'Summary',
      subtotal: 'Subtotal',
      delivery: 'Delivery',
      total: 'Total',
      placeOrder: 'Place Order',
      placing: 'Placing order...',
      orderPlaced: 'Order placed!',
      orderSuccess: 'Your order has been submitted successfully.',
      viewOrders: 'View Orders',
      continueShopping: 'Continue Shopping',
      failedAdd: 'Failed to add address',
      failedOrder: 'Failed to place order. Please try again.',
    },
    orders: {
      title: 'My Orders',
      empty: 'No orders yet',
      emptyDesc: 'Start shopping to see your orders here',
      browseCatalog: 'Browse Catalog',
      order: 'Order',
      item: 'item',
      items: 'items',
      backToOrders: 'Back to orders',
      placedOn: 'Placed on',
      itemsSection: 'Items',
      summary: 'Summary',
      subtotal: 'Subtotal',
      delivery: 'Delivery',
      total: 'Total',
      continueShopping: 'Continue Shopping',
      status: {
        new: 'New',
        paid: 'Paid',
        processing: 'Processing',
        shipped: 'Shipped',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
      },
    },
    profile: {
      title: 'My Profile',
      accountInfo: 'Account Info',
      name: 'Name',
      phone: 'Phone',
      email: 'Email',
      role: 'Role',
      addresses: 'Addresses',
      add: 'Add',
      noAddresses: 'No saved addresses',
      editAddress: 'Edit Address',
      newAddress: 'New Address',
      update: 'Update',
      save: 'Save',
      cancel: 'Cancel',
      signOut: 'Sign Out',
      label: 'Label',
      city: 'City',
      street: 'Street',
      building: 'Building',
      apartment: 'Apartment',
    },
    auth: {
      loginTitle: 'Welcome back',
      loginDesc: 'Sign in to your Zarify account',
      registerTitle: 'Create account',
      registerDesc: 'Join Zarify to start ordering wholesale',
      email: 'Email',
      phone: 'Phone number',
      password: 'Password',
      fullName: 'Full name',
      firstName: 'First name',
      lastName: 'Last name',
      signIn: 'Sign In',
      signingIn: 'Signing in...',
      createAccount: 'Create Account',
      creatingAccount: 'Creating account...',
      noAccount: "Don't have an account?",
      haveAccount: 'Already have an account?',
      register: 'Create one',
      login: 'Sign in',
      loginError: 'Invalid phone number or password',
      registerError: 'Registration failed. Phone may already be in use.',
      passwordMin: 'Password must be at least 6 characters',
    },
    footer: {
      tagline: 'Curated wholesale fashion for the modern retailer.',
      shop: 'Shop',
      catalog: 'Catalog',
      newArrivals: 'New Arrivals',
      bestSellers: 'Best Sellers',
      account: 'Account',
      signIn: 'Sign In',
      orders: 'Orders',
      profile: 'Profile',
      rights: 'All rights reserved.',
    },
  },
  ru: {
    nav: {
      catalog: 'Каталог',
      signIn: 'Войти',
      getStarted: 'Начать',
      tagline: 'Оптовый ателье',
    },
    home: {
      heading: 'Мода, которую создают, а не штампуют',
      sub: 'Премиальные оптовые коллекции для взыскательных ритейлеров. Доставка с заботой, которую заслуживает ваш бизнес.',
      cta: 'Смотреть коллекцию',
      featCuration: 'Отборная коллекция',
      featCurationDesc: 'Каждое изделие отобрано нашей командой специалистов по качеству и стилю.',
      featWholesale: 'Оптовые цены',
      featWholesaleDesc: 'Прозрачные цены, которые масштабируются вместе с вашим бизнесом.',
      featDelivery: 'Мировая доставка',
      featDeliveryDesc: 'Надёжная доставка по всему миру с отслеживанием каждого заказа.',
    },
    catalog: {
      title: 'Каталог товаров',
      products: 'товаров доступно',
      search: 'Поиск товаров...',
      all: 'Все',
      noProducts: 'Товары не найдены',
      tryDifferent: 'Попробуйте другой запрос или категорию',
      previous: 'Назад',
      next: 'Далее',
      page: 'Страница',
      of: 'из',
      from: 'от',
      category: 'Категория',
      subcategory: 'Подкатегория',
      price: 'Цена',
      allCategories: 'Все категории',
      allSubcategories: 'Все подкатегории',
      attributes: 'Атрибуты',
      variants: 'Варианты',
      any: 'Неважно',
      applyFilter: 'Применить фильтр',
      clearFilter: 'Сбросить фильтр',
      priceMin: 'Мин.',
      priceMax: 'Макс.',
      show: 'Показать',
    },
    product: {
      back: 'Назад',
      notFound: 'Товар не найден',
      backToCatalog: 'В каталог',
      volumePricing: 'Оптовые цены',
      units: 'шт.',
      addToCart: 'В корзину',
      outOfStock: 'Нет в наличии',
      inStock: 'в наличии',
      unavailable: 'Временно недоступно',
      minOrder: 'Мин. заказ:',
      reviews: 'отзывов',
    },
    cart: {
      title: 'Корзина',
      empty: 'Корзина пуста',
      emptyDesc: 'Загляните в каталог, чтобы добавить товары',
      browseCatalog: 'Смотреть каталог',
      orderSummary: 'Итого',
      subtotal: 'Подытог',
      items: 'товаров',
      shipping: 'Доставка',
      shippingCalc: 'Рассчитывается при оформлении',
      total: 'Итого',
      checkout: 'Оформить заказ',
      signInCheckout: 'Войдите для оформления',
      needAccount: 'Для заказа нужен аккаунт',
    },
    checkout: {
      title: 'Оформление заказа',
      selectBoth: 'Выберите адрес и способ доставки',
      deliveryAddress: 'Адрес доставки',
      addNew: '+ Добавить адрес',
      saveAddress: 'Сохранить адрес',
      labelPlaceholder: 'Дом, Офис...',
      cityPlaceholder: 'Москва',
      streetPlaceholder: 'ул. Тверская',
      deliveryMethod: 'Способ доставки',
      businessDays: 'рабочих дней',
      summary: 'Итого',
      subtotal: 'Подытог',
      delivery: 'Доставка',
      total: 'Итого',
      placeOrder: 'Оформить заказ',
      placing: 'Оформление...',
      orderPlaced: 'Заказ оформлен!',
      orderSuccess: 'Ваш заказ успешно отправлен.',
      viewOrders: 'Мои заказы',
      continueShopping: 'Продолжить покупки',
      failedAdd: 'Не удалось добавить адрес',
      failedOrder: 'Не удалось оформить заказ. Попробуйте ещё раз.',
    },
    orders: {
      title: 'Мои заказы',
      empty: 'Заказов пока нет',
      emptyDesc: 'Начните покупки, чтобы увидеть заказы',
      browseCatalog: 'Смотреть каталог',
      order: 'Заказ',
      item: 'товар',
      items: 'товаров',
      backToOrders: 'К заказам',
      placedOn: 'Оформлен',
      itemsSection: 'Товары',
      summary: 'Итого',
      subtotal: 'Подытог',
      delivery: 'Доставка',
      total: 'Итого',
      continueShopping: 'Продолжить покупки',
      status: {
        new: 'Новый',
        paid: 'Оплачен',
        processing: 'В обработке',
        shipped: 'Отправлен',
        delivered: 'Доставлен',
        cancelled: 'Отменён',
      },
    },
    profile: {
      title: 'Мой профиль',
      accountInfo: 'Информация',
      name: 'Имя',
      phone: 'Телефон',
      email: 'Эл. почта',
      role: 'Роль',
      addresses: 'Адреса',
      add: 'Добавить',
      noAddresses: 'Нет сохранённых адресов',
      editAddress: 'Редактировать адрес',
      newAddress: 'Новый адрес',
      update: 'Обновить',
      save: 'Сохранить',
      cancel: 'Отмена',
      signOut: 'Выйти',
      label: 'Название',
      city: 'Город',
      street: 'Улица',
      building: 'Дом',
      apartment: 'Квартира',
    },
    auth: {
      loginTitle: 'С возвращением',
      loginDesc: 'Войдите в аккаунт Zarify',
      registerTitle: 'Создать аккаунт',
      registerDesc: 'Присоединяйтесь к Zarify для оптовых заказов',
      email: 'Эл. почта',
      phone: 'Номер телефона',
      password: 'Пароль',
      fullName: 'Полное имя',
      firstName: 'Имя',
      lastName: 'Фамилия',
      signIn: 'Войти',
      signingIn: 'Вход...',
      createAccount: 'Создать аккаунт',
      creatingAccount: 'Создание...',
      noAccount: 'Нет аккаунта?',
      haveAccount: 'Уже есть аккаунт?',
      register: 'Создать',
      login: 'Войти',
      loginError: 'Неверный номер телефона или пароль',
      registerError: 'Ошибка регистрации. Возможно, номер уже используется.',
      passwordMin: 'Пароль должен содержать минимум 6 символов',
    },
    footer: {
      tagline: 'Оптовая мода для современного ритейлера.',
      shop: 'Магазин',
      catalog: 'Каталог',
      newArrivals: 'Новинки',
      bestSellers: 'Бестселлеры',
      account: 'Аккаунт',
      signIn: 'Войти',
      orders: 'Заказы',
      profile: 'Профиль',
      rights: 'Все права защищены.',
    },
  },
  tr: {
    nav: {
      catalog: 'Katalog',
      signIn: 'Giriş Yap',
      getStarted: 'Başla',
      tagline: 'Toptan Atölye',
    },
    home: {
      heading: 'Moda, seri üretim değil, özenle seçilir',
      sub: 'Seçici perakendeciler için premium toptan koleksiyonlar. İşletmenizin hak ettiği özenle teslim edilir.',
      cta: 'Koleksiyonu Keşfet',
      featCuration: 'Özenli Seçim',
      featCurationDesc: 'Her parça, moda uzmanlarımız tarafından kalite ve stil için el ile seçilmiştir.',
      featWholesale: 'Toptan Fiyatlar',
      featWholesaleDesc: 'İşletme ihtiyaçlarınıza göre ölçeklenen şeffaf hacim fiyatları.',
      featDelivery: 'Küresel Teslimat',
      featDeliveryDesc: 'Her siparişte gerçek zamanlı takip ile güvenilir dünya çapında kargo.',
    },
    catalog: {
      title: 'Ürün Katalogu',
      products: 'ürün mevcut',
      search: 'Ürün ara...',
      all: 'Tümü',
      noProducts: 'Ürün bulunamadı',
      tryDifferent: 'Farklı bir arama veya kategori deneyin',
      previous: 'Önceki',
      next: 'Sonraki',
      page: 'Sayfa',
      of: '/',
      from: 'başlangıç',
      category: 'Kategori',
      subcategory: 'Alt Kategori',
      price: 'Fiyat',
      allCategories: 'Tüm kategoriler',
      allSubcategories: 'Tüm alt kategoriler',
      attributes: 'Özellikler',
      variants: 'Varyantlar',
      any: 'Farketmez',
      applyFilter: 'Filtre Uygula',
      clearFilter: 'Filtreyi Temizle',
      priceMin: 'Min.',
      priceMax: 'Maks.',
      show: 'Göster',
    },
    product: {
      back: 'Geri',
      notFound: 'Ürün bulunamadı',
      backToCatalog: 'Kataloğa dön',
      volumePricing: 'Toptan fiyatlar',
      units: 'adet',
      addToCart: 'Sepete Ekle',
      outOfStock: 'Stokta Yok',
      inStock: 'stokta',
      unavailable: 'Şu anda mevcut değil',
      minOrder: 'Min. sipariş:',
      reviews: 'yorum',
    },
    cart: {
      title: 'Sepet',
      empty: 'Sepetiniz boş',
      emptyDesc: 'Ürün eklemek için kataloğa göz atın',
      browseCatalog: 'Kataloğa Git',
      orderSummary: 'Sipariş Özeti',
      subtotal: 'Ara Toplam',
      items: 'ürün',
      shipping: 'Kargo',
      shippingCalc: 'Ödeme sırasında hesaplanır',
      total: 'Toplam',
      checkout: 'Siparişi Tamamla',
      signInCheckout: 'Sipariş için giriş yapın',
      needAccount: 'Sipariş vermek için hesap gerekli',
    },
    checkout: {
      title: 'Sipariş',
      selectBoth: 'Lütfen adres ve teslimat yöntemi seçin',
      deliveryAddress: 'Teslimat Adresi',
      addNew: '+ Yeni adres ekle',
      saveAddress: 'Adresi Kaydet',
      labelPlaceholder: 'Ev, Ofis...',
      cityPlaceholder: 'İstanbul',
      streetPlaceholder: 'İstiklal Cad.',
      deliveryMethod: 'Teslimat Yöntemi',
      businessDays: 'iş günü',
      summary: 'Özet',
      subtotal: 'Ara Toplam',
      delivery: 'Teslimat',
      total: 'Toplam',
      placeOrder: 'Sipariş Ver',
      placing: 'Sipariş veriliyor...',
      orderPlaced: 'Sipariş verildi!',
      orderSuccess: 'Siparişiniz başarıyla gönderildi.',
      viewOrders: 'Siparişleri Gör',
      continueShopping: 'Alışverişe Devam',
      failedAdd: 'Adres eklenemedi',
      failedOrder: 'Sipariş verilemedi. Lütfen tekrar deneyin.',
    },
    orders: {
      title: 'Siparişlerim',
      empty: 'Henüz sipariş yok',
      emptyDesc: 'Siparişleri görmek için alışverişe başlayın',
      browseCatalog: 'Kataloğa Git',
      order: 'Sipariş',
      item: 'ürün',
      items: 'ürün',
      backToOrders: 'Siparişlere dön',
      placedOn: 'Tarih',
      itemsSection: 'Ürünler',
      summary: 'Özet',
      subtotal: 'Ara Toplam',
      delivery: 'Teslimat',
      total: 'Toplam',
      continueShopping: 'Alışverişe Devam',
      status: {
        new: 'Yeni',
        paid: 'Ödendi',
        processing: 'İşleniyor',
        shipped: 'Kargoya Verildi',
        delivered: 'Teslim Edildi',
        cancelled: 'İptal Edildi',
      },
    },
    profile: {
      title: 'Profilim',
      accountInfo: 'Hesap Bilgileri',
      name: 'Ad',
      phone: 'Telefon',
      email: 'E-posta',
      role: 'Rol',
      addresses: 'Adresler',
      add: 'Ekle',
      noAddresses: 'Kayıtlı adres yok',
      editAddress: 'Adresi Düzenle',
      newAddress: 'Yeni Adres',
      update: 'Güncelle',
      save: 'Kaydet',
      cancel: 'İptal',
      signOut: 'Çıkış Yap',
      label: 'Etiket',
      city: 'Şehir',
      street: 'Sokak',
      building: 'Bina',
      apartment: 'Daire',
    },
    auth: {
      loginTitle: 'Tekrar hoş geldiniz',
      loginDesc: 'Zarify hesabınıza giriş yapın',
      registerTitle: 'Hesap oluştur',
      registerDesc: 'Toptan sipariş için Zarify\'ye katılın',
      email: 'E-posta',
      phone: 'Telefon numarası',
      password: 'Şifre',
      fullName: 'Ad Soyad',
      firstName: 'Ad',
      lastName: 'Soyad',
      signIn: 'Giriş Yap',
      signingIn: 'Giriş yapılıyor...',
      createAccount: 'Hesap Oluştur',
      creatingAccount: 'Oluşturuluyor...',
      noAccount: 'Hesabınız yok mu?',
      haveAccount: 'Zaten hesabınız var mı?',
      register: 'Oluştur',
      login: 'Giriş yap',
      loginError: 'Geçersiz telefon veya şifre',
      registerError: 'Kayıt başarısız. Telefon kullanımda olabilir.',
      passwordMin: 'Şifre en az 6 karakter olmalıdır',
    },
    footer: {
      tagline: 'Modern perakendeci için toptan moda.',
      shop: 'Mağaza',
      catalog: 'Katalog',
      newArrivals: 'Yeni Gelenler',
      bestSellers: 'Çok Satanlar',
      account: 'Hesap',
      signIn: 'Giriş Yap',
      orders: 'Siparişler',
      profile: 'Profil',
      rights: 'Tüm hakları saklıdır.',
    },
  },
};

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
}

// ─── Currency ───

// Codes are dynamic (the full CBR list), so this is a plain string alias.
export type CurrencyCode = string;

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
  /** Lowercase ISO-3166 country code for flagcdn.com (empty when unknown). */
  countryCode: string;
  name?: string; // full name (from CBR, in Russian)
  rate: number; // units of this currency per 1 RUB
  payable: boolean; // can a buyer actually pay with it
}

// Currencies a buyer can pay with — shown first in the selector.
export const PAYABLE_CODES = ['USD', 'CNY', 'TRY'];

// Glyphs for the currencies that have a well-known symbol; others fall back to
// their ISO code.
const CURRENCY_SYMBOLS: Record<string, string> = {
  RUB: '₽', USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', TRY: '₺',
  CHF: '₣', INR: '₹', KRW: '₩', UAH: '₴', KZT: '₸', AZN: '₼', GEL: '₾',
  AMD: '֏', THB: '฿', VND: '₫', PLN: 'zł', BYN: 'Br', BRL: 'R$',
};

// Most ISO currency codes start with their ISO-3166 country code. The
// exceptions are mapped explicitly. Mirrors the admin currency page so flag
// rendering is consistent across surfaces.
const COUNTRY_CODE_OVERRIDE: Record<string, string> = { EUR: 'eu', XDR: '' };

export function countryCodeForCurrency(code: string): string {
  if (code in COUNTRY_CODE_OVERRIDE) return COUNTRY_CODE_OVERRIDE[code];
  const cc = code.slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(cc) ? cc : '';
}

function symbolFor(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? code;
}

// Static fallback so prices render before the live CBR list loads (and if it
// fails). Rates are approximate units-per-RUB.
export const CURRENCIES: CurrencyOption[] = [
  { code: 'RUB', symbol: '₽', label: 'RUB', countryCode: 'ru', rate: 1, payable: false },
  { code: 'USD', symbol: '$', label: 'USD', countryCode: 'us', rate: 0.011, payable: true },
  { code: 'CNY', symbol: '¥', label: 'CNY', countryCode: 'cn', rate: 0.079, payable: true },
  { code: 'TRY', symbol: '₺', label: 'TRY', countryCode: 'tr', rate: 0.36, payable: true },
];

const CBR_API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface CbrRateApi {
  code: string;
  name: string;
  rateToRub: number;
  payable: boolean;
}

function buildCurrencies(rates: CbrRateApi[]): CurrencyOption[] {
  return rates
    .filter((r) => r.rateToRub > 0)
    .map((r) => ({
      code: r.code,
      symbol: symbolFor(r.code),
      label: r.code,
      countryCode: countryCodeForCurrency(r.code),
      name: r.name,
      rate: 1 / r.rateToRub, // CBR gives RUB-per-unit; we want units-per-RUB
      payable: PAYABLE_CODES.includes(r.code),
    }));
}

// ─── Context ───

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  formatPrice: (amountRub: number | string) => string;
  currencies: CurrencyOption[];
}

const I18nContext = createContext<I18nContextType>({
  locale: 'ru',
  setLocale: () => {},
  t: (key) => key,
  currency: 'RUB',
  setCurrency: () => {},
  formatPrice: (v) => `${v}`,
  currencies: CURRENCIES,
});

const STORAGE_KEY = 'zarify-locale';
const CURRENCY_STORAGE_KEY = 'zarify-currency';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ru');
  const [currency, setCurrencyState] = useState<CurrencyCode>('RUB');
  const [currencies, setCurrencies] = useState<CurrencyOption[]>(CURRENCIES);

  useEffect(() => {
    const savedLocale = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (savedLocale && translations[savedLocale]) {
      setLocaleState(savedLocale);
    }
    // Restore any previously selected currency, even a decorative one.
    const savedCurrency = localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (savedCurrency) {
      setCurrencyState(savedCurrency);
    }
  }, []);

  // Load the full live currency list (payable + decorative) from CBR.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${CBR_API_URL}/currency/cbr`);
        if (!res.ok) return;
        const data: { rates?: CbrRateApi[] } = await res.json();
        const built = buildCurrencies(data.rates ?? []);
        if (!cancelled && built.length > 0) {
          setCurrencies(built);
        }
      } catch {
        // Keep the static fallback list on any failure.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem(STORAGE_KEY, l);
    document.documentElement.lang = l;
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    setCurrencyState(code);
    localStorage.setItem(CURRENCY_STORAGE_KEY, code);
  }, []);

  const formatPrice = useCallback(
    (amountRub: number | string): string => {
      const num = typeof amountRub === 'string' ? parseFloat(amountRub) : amountRub;
      if (isNaN(num)) return '0';
      const cur =
        currencies.find((c) => c.code === currency) ?? currencies[0] ?? CURRENCIES[0];
      const converted = num * cur.rate;
      const [whole, dec] = converted.toFixed(2).split('.');
      const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      return `${cur.symbol} ${grouped}.${dec}`;
    },
    [currency, currencies],
  );

  const t = useCallback(
    (key: string): string => {
      const parts = key.split('.');
      const section = parts[0];
      const rest = parts.slice(1);
      const dict = translations[locale]?.[section];
      if (!dict) return key;

      if (rest.length === 1) {
        const val = dict[rest[0]];
        return typeof val === 'string' ? val : key;
      }
      if (rest.length === 2) {
        const nested = dict[rest[0]];
        if (typeof nested === 'object') return nested[rest[1]] ?? key;
      }
      return key;
    },
    [locale],
  );

  return (
    <I18nContext.Provider
      value={{ locale, setLocale, t, currency, setCurrency, formatPrice, currencies }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
