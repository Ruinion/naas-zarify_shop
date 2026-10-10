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
      attributes: 'Attributes',
      variants: 'Variants',
      applyFilter: 'Apply Filter',
      clearFilter: 'Clear Filter',
      search: 'Search',
      searchPlaceholder: 'Search products…',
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
      adding: 'Adding…',
      outOfStock: 'Out of Stock',
      inStock: 'in stock',
      unavailable: 'Currently unavailable',
      minOrder: 'Min. order:',
      reviews: 'reviews',
      volumePricingTitle: 'Volume pricing',
      orderSummaryTitle: 'Order summary',
      position: 'Item',
      pricePerUnit: 'Price per unit',
      lineTotal: 'Line total',
      noneSelected: 'Nothing selected yet',
      addedToCart: 'added to cart',
      inCart: 'In Cart',
      addToCartError: 'Failed to add item to cart',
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
      variant: 'Variant',
      qty: 'Qty',
      pricePerUnit: 'Price / unit',
      orderTotal: 'Order Total',
    },
    checkout: {
      title: 'Checkout',
      selectBoth: 'Please select an address and delivery method',
      deliveryAddress: 'Delivery Address',
      addNew: '+ Add new address',
      saveAddress: 'Save Address',
      labelPlaceholder: 'Warehouse, Store...',
      cityPlaceholder: 'Moscow',
      streetPlaceholder: 'Tverskaya st.',
      deliveryMethod: 'Delivery method',
      businessDays: 'business days',
      deliveryTruck: 'Road',
      deliveryRail: 'Rail',
      deliveryAir: 'Air',
      quantity: 'Quantity',
      weight: 'Weight',
      volume: 'Volume',
      items: 'items',
      weightKg: 'kg',
      volumeM3: 'm³',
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
      pickOnMap: 'Pick on map',
      mapHint: 'Click on the map to pin your location',
      mapGeocoding: 'Determining address…',
      mapConfirm: 'Confirm address',
      mapNoAddress: 'No address selected yet',
      selectAddress: 'Select address',
      coordinates: 'Coordinates',
      addressTitle: 'Title',
      addressLine: 'Address',
      comment: 'Comment',
      commentPlaceholder: 'Delivery instructions, door code, landmarks…',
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
      deliveryInfo: 'Delivery & Address',
      deliveryType: 'Method',
      deliveryAddress: 'Address',
      trackingNumber: 'Tracking',
      deliveryTruck: 'Road freight',
      deliveryRail: 'Railway',
      deliveryAir: 'Air freight',
      countryRU: 'Russia',
      countryBY: 'Belarus',
      countryTR: 'Turkey',
      addressBuilding: 'Bldg.',
      addressApartment: 'Apt.',
      composition: 'Composition',
      product: 'product',
      products: 'Items',
      weightLabel: 'Weight',
      volumeLabel: 'Volume',
      kg: 'kg',
      m3: 'm³',
      total: 'Total',
      continueShopping: 'Continue Shopping',
      status: {
        new: 'New',
        confirmed: 'Confirmed',
        paid: 'Processing',
        processing: 'Processing',
        shipped: 'Shipped',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
      },
      paymentStatus: {
        unpaid: 'Unpaid',
        partial: 'Partial',
        paid: 'Paid',
      },
      filter: {
        groupOrder: 'Order Status',
        groupPayment: 'Payment Status',
        datePlaceholder: 'Date range',
        selectEndDate: 'Select end date',
        priceMin: 'Min price',
        priceMax: 'Max price',
        clear: 'Clear filters',
        noResults: 'No orders match the filters',
      },
    },
    payments: {
      title: 'Payment',
      payDeposit: 'Pay deposit',
      payBalance: 'Pay balance',
      stage: {
        AWAITING_DEPOSIT: 'Awaiting deposit',
        AWAITING_CONFIRMATION: 'Awaiting confirmation',
        AWAITING_BALANCE: 'Balance due',
        PAID: 'Paid',
        OVERPAID: 'Overpaid',
        REFUND_REVIEW: 'Refund review',
        NONE: 'No payment',
      },
      depositIntro: 'Pay a {percent}% deposit to send the order to a manager.',
      balanceIntro: 'The manager confirmed the final price. Pay the balance to complete the order.',
      awaitingConfirmation: 'Deposit received. A manager will confirm the final price — we will notify you.',
      nothingDue: 'Nothing to pay for this order right now.',
      deposit: 'Deposit ({percent}%)',
      estimatedTotal: 'Estimated total',
      finalTotal: 'Final total',
      finalDelivery: 'Final delivery cost',
      adjustment: 'Price adjustment',
      paid: 'Paid',
      due: 'Due',
      chooseMethod: 'Payment method',
      noMethods: 'No payment methods are available for your region yet. Please contact your manager.',
      payAmount: 'Pay {amount}',
      approx: '≈ {amount} in your currency',
      chargedInRub: 'Charged in roubles: {amount}',
      payLater: 'Pay later',
      toOrder: 'Go to order',
      checking: 'Checking the payment…',
      success: 'Payment received',
      successHint: 'Thank you! Your order has been updated.',
      failed: 'The payment did not go through',
      failedHint: 'No money was taken. Try again or choose another method.',
      pending: 'Still processing',
      pendingHint: 'This can take a few minutes. We will notify you when the payment arrives.',
      tryAgain: 'Try again',
      loadError: 'Could not load the order. Check your connection and try again.',
      bankTitle: 'Bank transfer details',
      bankHint: 'Transfer the exact amount with this payment purpose. A manager confirms receipt within one business day.',
      bankRecipient: 'Recipient',
      bankInn: 'INN',
      bankKpp: 'KPP',
      bankName: 'Bank',
      bankBik: 'BIK',
      bankAccount: 'Account',
      bankCorrAccount: 'Corr. account',
      bankSwift: 'SWIFT',
      bankIban: 'IBAN',
      bankAmount: 'Amount',
      bankPurpose: 'Payment purpose',
      copy: 'Copy',
      copied: 'Copied',
      history: 'Payments',
      attemptStatus: {
        PENDING: 'Pending',
        SUCCEEDED: 'Succeeded',
        FAILED: 'Failed',
        CANCELED: 'Cancelled',
      },
      purpose: { DEPOSIT: 'Deposit', BALANCE: 'Balance' },
      errors: {
        nothingDue: 'Nothing is payable on this order right now.',
        unavailable: 'This payment method is not available. Choose another one.',
        provider: 'The payment service is unavailable. Please try again in a minute.',
        tooMany: 'Too many attempts. Please wait a minute.',
        generic: 'Could not start the payment. Please try again.',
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
      deleteConfirm: 'Delete?',
      signOut: 'Sign Out',
      label: 'Label',
      city: 'City',
      street: 'Street',
      building: 'Building',
      apartment: 'Apartment',
    },
    auth: {
      loginTitle: 'Welcome back',
      loginDesc: 'Sign in to your Naas-Zarify account',
      registerTitle: 'Create account',
      registerDesc: 'Join Naas-Zarify to start ordering wholesale',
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
      registerError: 'Registration failed. Email or phone may already be in use.',
      passwordMin: 'Password must be at least 8 characters',
      passwordMismatch: 'Passwords do not match',
      individual: 'Individual',
      legal: 'Legal entity',
      middleName: 'Middle name',
      companyName: 'Company name',
      inn: 'Tax ID (INN)',
      confirmPassword: 'Confirm password',
      consentPersonalData: 'I agree to the personal data processing policy',
      consentProcessing: 'I agree to the processing of personal data',
      consentOffer: 'I agree to the offer',
      innFormat: 'INN must be 10 or 12 digits',
      lettersOnly: 'Only letters allowed',
      required: 'Required field',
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
    notifications: {
      orderStatusTitle: 'Order status changed',
      paymentStatusTitle: 'Payment status changed',
      panelTitle: 'Notifications',
      markAllRead: 'Mark all read',
      empty: 'No notifications',
      order: 'Order',
      paymentStatusLabel: 'payment status',
      createdAwaitingPayment: 'created. Awaiting payment.',
      confirmedTotal: 'confirmed, final total',
      balanceDue: 'balance to pay',
      paidInFull: 'paid in full.',
      newOrderReceived: 'Order received',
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
      search: 'Поиск',
      searchPlaceholder: 'Поиск товаров…',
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
      adding: 'Добавляем…',
      outOfStock: 'Нет в наличии',
      inStock: 'в наличии',
      unavailable: 'Временно недоступно',
      minOrder: 'Мин. заказ:',
      reviews: 'отзывов',
      volumePricingTitle: 'Скидка от объёма',
      orderSummaryTitle: 'Итого товаров',
      position: 'Позиция',
      pricePerUnit: 'Цена за единицу',
      lineTotal: 'Итого за позицию',
      noneSelected: 'Пока ничего не выбрано',
      addedToCart: 'добавлен в корзину',
      inCart: 'В корзине',
      addToCartError: 'Не удалось добавить товар в корзину',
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
      variant: 'Вариант',
      qty: 'Кол-во',
      pricePerUnit: 'Цена за ед.',
      orderTotal: 'Итого в заказе',
    },
    checkout: {
      title: 'Оформление заказа',
      selectBoth: 'Выберите адрес и способ доставки',
      deliveryAddress: 'Адрес доставки',
      addNew: '+ Добавить адрес',
      saveAddress: 'Сохранить адрес',
      labelPlaceholder: 'Склад, Магазин...',
      cityPlaceholder: 'Москва',
      streetPlaceholder: 'ул. Тверская',
      deliveryMethod: 'Доставка',
      businessDays: 'рабочих дней',
      deliveryTruck: 'Авто',
      deliveryRail: 'Ж/Д',
      deliveryAir: 'Авиа',
      quantity: 'Количество',
      weight: 'Вес',
      volume: 'Объём',
      items: 'товаров',
      weightKg: 'кг',
      volumeM3: 'м³',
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
      pickOnMap: 'Выбрать на карте',
      mapHint: 'Нажмите на карту, чтобы отметить точку',
      mapGeocoding: 'Определяем адрес…',
      mapConfirm: 'Подтвердить адрес',
      mapNoAddress: 'Адрес ещё не выбран',
      selectAddress: 'Выбрать адрес',
      coordinates: 'Координаты',
      addressTitle: 'Название',
      addressLine: 'Адрес',
      comment: 'Комментарий',
      commentPlaceholder: 'Инструкции для курьера, код домофона, ориентиры…',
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
      deliveryInfo: 'Доставка и адрес',
      deliveryType: 'Способ',
      deliveryAddress: 'Адрес',
      trackingNumber: 'Трек-номер',
      deliveryTruck: 'Автодоставка',
      deliveryRail: 'Ж/Д',
      deliveryAir: 'Авиа',
      countryRU: 'Россия',
      countryBY: 'Беларусь',
      countryTR: 'Турция',
      addressBuilding: 'корп.',
      addressApartment: 'кв.',
      composition: 'Состав',
      product: 'позиция',
      products: 'Позиций',
      weightLabel: 'Вес',
      volumeLabel: 'Объём',
      kg: 'кг',
      m3: 'м³',
      total: 'Итого',
      continueShopping: 'Продолжить покупки',
      status: {
        new: 'Новый',
        confirmed: 'Подтверждён',
        paid: 'В обработке',
        processing: 'В обработке',
        shipped: 'Отправлен',
        delivered: 'Доставлен',
        cancelled: 'Отменён',
      },
      paymentStatus: {
        unpaid: 'Не оплачен',
        partial: 'Оплачен частично',
        paid: 'Оплачен',
      },
      filter: {
        groupOrder: 'Статус заказа',
        groupPayment: 'Статус оплаты',
        datePlaceholder: 'Период',
        selectEndDate: 'Выберите дату окончания',
        priceMin: 'Цена от',
        priceMax: 'Цена до',
        clear: 'Сбросить',
        noResults: 'Нет заказов по фильтру',
      },
    },
    payments: {
      title: 'Оплата',
      payDeposit: 'Внести предоплату',
      payBalance: 'Оплатить остаток',
      stage: {
        AWAITING_DEPOSIT: 'Ожидает предоплаты',
        AWAITING_CONFIRMATION: 'Ждёт подтверждения',
        AWAITING_BALANCE: 'К доплате',
        PAID: 'Оплачен',
        OVERPAID: 'Переплата',
        REFUND_REVIEW: 'Возврат на рассмотрении',
        NONE: 'Без оплаты',
      },
      depositIntro: 'Внесите предоплату {percent}%, чтобы передать заказ менеджеру.',
      balanceIntro: 'Менеджер подтвердил итоговую стоимость. Оплатите остаток, чтобы завершить заказ.',
      awaitingConfirmation: 'Предоплата получена. Менеджер подтвердит итоговую стоимость — мы сообщим.',
      nothingDue: 'Сейчас по этому заказу ничего не нужно оплачивать.',
      deposit: 'Предоплата ({percent}%)',
      estimatedTotal: 'Предварительная сумма',
      finalTotal: 'Итоговая сумма',
      finalDelivery: 'Итоговая доставка',
      adjustment: 'Корректировка цены',
      paid: 'Оплачено',
      due: 'К оплате',
      chooseMethod: 'Способ оплаты',
      noMethods: 'Для вашего региона пока нет доступных способов оплаты. Свяжитесь с менеджером.',
      payAmount: 'Оплатить {amount}',
      approx: '≈ {amount} в вашей валюте',
      chargedInRub: 'Списание в рублях: {amount}',
      payLater: 'Оплатить позже',
      toOrder: 'К заказу',
      checking: 'Проверяем платёж…',
      success: 'Платёж получен',
      successHint: 'Спасибо! Мы обновили ваш заказ.',
      failed: 'Платёж не прошёл',
      failedHint: 'Деньги не списаны. Попробуйте ещё раз или выберите другой способ.',
      pending: 'Платёж обрабатывается',
      pendingHint: 'Это может занять несколько минут. Мы сообщим, когда платёж поступит.',
      tryAgain: 'Попробовать снова',
      loadError: 'Не удалось загрузить заказ. Проверьте подключение и попробуйте снова.',
      bankTitle: 'Реквизиты для перевода',
      bankHint: 'Переведите точную сумму с этим назначением платежа. Менеджер подтвердит поступление в течение рабочего дня.',
      bankRecipient: 'Получатель',
      bankInn: 'ИНН',
      bankKpp: 'КПП',
      bankName: 'Банк',
      bankBik: 'БИК',
      bankAccount: 'Расчётный счёт',
      bankCorrAccount: 'Корр. счёт',
      bankSwift: 'SWIFT',
      bankIban: 'IBAN',
      bankAmount: 'Сумма',
      bankPurpose: 'Назначение платежа',
      copy: 'Копировать',
      copied: 'Скопировано',
      history: 'Платежи',
      attemptStatus: {
        PENDING: 'В обработке',
        SUCCEEDED: 'Успешно',
        FAILED: 'Не прошёл',
        CANCELED: 'Отменён',
      },
      purpose: { DEPOSIT: 'Предоплата', BALANCE: 'Доплата' },
      errors: {
        nothingDue: 'Сейчас по заказу нечего оплачивать.',
        unavailable: 'Этот способ оплаты недоступен. Выберите другой.',
        provider: 'Платёжный сервис недоступен. Попробуйте через минуту.',
        tooMany: 'Слишком много попыток. Подождите минуту.',
        generic: 'Не удалось начать оплату. Попробуйте ещё раз.',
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
      deleteConfirm: 'Удалить?',
      signOut: 'Выйти',
      label: 'Название',
      city: 'Город',
      street: 'Улица',
      building: 'Дом',
      apartment: 'Квартира',
    },
    auth: {
      loginTitle: 'С возвращением',
      loginDesc: 'Войдите в аккаунт Naas-Zarify',
      registerTitle: 'Создать аккаунт',
      registerDesc: 'Присоединяйтесь к Naas-Zarify для оптовых заказов',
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
      registerError: 'Ошибка регистрации. Email или телефон уже используются.',
      passwordMin: 'Пароль должен содержать минимум 8 символов',
      passwordMismatch: 'Пароли не совпадают',
      individual: 'Физическое лицо',
      legal: 'Юридическое лицо',
      middleName: 'Отчество',
      companyName: 'Наименование организации',
      inn: 'ИНН',
      confirmPassword: 'Подтвердить пароль',
      consentPersonalData: 'Согласен(а) с политикой обработки персональных данных',
      consentProcessing: 'Согласен(а) с обработкой персональных данных',
      consentOffer: 'Согласен(а) с офертой',
      innFormat: 'ИНН должен содержать 10 или 12 цифр',
      lettersOnly: 'Только буквы',
      required: 'Обязательное поле',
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
    notifications: {
      orderStatusTitle: 'Статус заказа изменён',
      paymentStatusTitle: 'Статус оплаты изменён',
      panelTitle: 'Уведомления',
      markAllRead: 'Прочитать все',
      empty: 'Нет уведомлений',
      order: 'Заказ',
      paymentStatusLabel: 'статус оплаты',
      createdAwaitingPayment: 'создан. Ожидает оплаты.',
      confirmedTotal: 'подтверждён, итоговая сумма',
      balanceDue: 'к доплате',
      paidInFull: 'оплачен полностью.',
      newOrderReceived: 'Получен заказ',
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
      search: 'Ara',
      searchPlaceholder: 'Ürün ara…',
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
      adding: 'Ekleniyor…',
      outOfStock: 'Stokta Yok',
      inStock: 'stokta',
      unavailable: 'Şu anda mevcut değil',
      minOrder: 'Min. sipariş:',
      reviews: 'yorum',
      volumePricingTitle: 'Toptan fiyatlar',
      orderSummaryTitle: 'Sipariş özeti',
      position: 'Kalem',
      pricePerUnit: 'Birim fiyat',
      lineTotal: 'Satır toplamı',
      noneSelected: 'Henüz seçilmedi',
      addedToCart: 'sepete eklendi',
      inCart: 'Sepette',
      addToCartError: 'Ürün sepete eklenemedi',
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
      variant: 'Varyant',
      qty: 'Miktar',
      pricePerUnit: 'Birim fiyat',
      orderTotal: 'Sipariş Toplamı',
    },
    checkout: {
      title: 'Sipariş',
      selectBoth: 'Lütfen adres ve teslimat yöntemi seçin',
      deliveryAddress: 'Teslimat Adresi',
      addNew: '+ Yeni adres ekle',
      saveAddress: 'Adresi Kaydet',
      labelPlaceholder: 'Depo, Mağaza...',
      cityPlaceholder: 'İstanbul',
      streetPlaceholder: 'İstiklal Cad.',
      deliveryMethod: 'Teslimat yöntemi',
      businessDays: 'iş günü',
      deliveryTruck: 'Kara',
      deliveryRail: 'Demiryolu',
      deliveryAir: 'Hava',
      quantity: 'Miktar',
      weight: 'Ağırlık',
      volume: 'Hacim',
      items: 'ürün',
      weightKg: 'kg',
      volumeM3: 'm³',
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
      pickOnMap: 'Haritadan seç',
      mapHint: 'Konumu işaretlemek için haritaya tıklayın',
      mapGeocoding: 'Adres belirleniyor…',
      mapConfirm: 'Adresi onayla',
      mapNoAddress: 'Henüz adres seçilmedi',
      selectAddress: 'Adresi seç',
      coordinates: 'Koordinatlar',
      addressTitle: 'Başlık',
      addressLine: 'Adres',
      comment: 'Yorum',
      commentPlaceholder: 'Teslimat talimatları, kapı kodu, yol tarifi…',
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
      deliveryInfo: 'Teslimat & Adres',
      deliveryType: 'Yöntem',
      deliveryAddress: 'Adres',
      trackingNumber: 'Takip No',
      deliveryTruck: 'Kara yolu',
      deliveryRail: 'Demiryolu',
      deliveryAir: 'Hava yolu',
      countryRU: 'Rusya',
      countryBY: 'Beyaz Rusya',
      countryTR: 'Türkiye',
      addressBuilding: 'Bina',
      addressApartment: 'Daire',
      composition: 'Bileşim',
      product: 'ürün',
      products: 'Kalem',
      weightLabel: 'Ağırlık',
      volumeLabel: 'Hacim',
      kg: 'kg',
      m3: 'm³',
      total: 'Toplam',
      continueShopping: 'Alışverişe Devam',
      status: {
        new: 'Yeni',
        confirmed: 'Onaylandı',
        paid: 'İşleniyor',
        processing: 'İşleniyor',
        shipped: 'Kargoya Verildi',
        delivered: 'Teslim Edildi',
        cancelled: 'İptal Edildi',
      },
      paymentStatus: {
        unpaid: 'Ödenmedi',
        partial: 'Kısmen Ödendi',
        paid: 'Ödendi',
      },
      filter: {
        groupOrder: 'Sipariş Durumu',
        groupPayment: 'Ödeme Durumu',
        datePlaceholder: 'Dönem',
        selectEndDate: 'Bitiş tarihini seçin',
        priceMin: 'Min fiyat',
        priceMax: 'Maks fiyat',
        clear: 'Filtreleri sıfırla',
        noResults: 'Filtre ile eşleşen sipariş yok',
      },
    },
    payments: {
      title: 'Ödeme',
      payDeposit: 'Ön ödeme yap',
      payBalance: 'Kalanı öde',
      stage: {
        AWAITING_DEPOSIT: 'Ön ödeme bekleniyor',
        AWAITING_CONFIRMATION: 'Onay bekleniyor',
        AWAITING_BALANCE: 'Kalan ödeme',
        PAID: 'Ödendi',
        OVERPAID: 'Fazla ödeme',
        REFUND_REVIEW: 'İade inceleniyor',
        NONE: 'Ödeme yok',
      },
      depositIntro: 'Siparişi yöneticiye iletmek için %{percent} ön ödeme yapın.',
      balanceIntro: 'Yönetici nihai fiyatı onayladı. Siparişi tamamlamak için kalan tutarı ödeyin.',
      awaitingConfirmation: 'Ön ödeme alındı. Yönetici nihai fiyatı onaylayacak — size bildireceğiz.',
      nothingDue: 'Bu sipariş için şu anda ödenecek bir şey yok.',
      deposit: 'Ön ödeme (%{percent})',
      estimatedTotal: 'Tahmini toplam',
      finalTotal: 'Nihai toplam',
      finalDelivery: 'Nihai teslimat ücreti',
      adjustment: 'Fiyat düzeltmesi',
      paid: 'Ödenen',
      due: 'Ödenecek',
      chooseMethod: 'Ödeme yöntemi',
      noMethods: 'Bölgeniz için henüz ödeme yöntemi yok. Lütfen yöneticinizle iletişime geçin.',
      payAmount: '{amount} öde',
      approx: 'Para biriminizde ≈ {amount}',
      chargedInRub: 'Ruble olarak tahsil edilir: {amount}',
      payLater: 'Daha sonra öde',
      toOrder: 'Siparişe git',
      checking: 'Ödeme kontrol ediliyor…',
      success: 'Ödeme alındı',
      successHint: 'Teşekkürler! Siparişinizi güncelledik.',
      failed: 'Ödeme gerçekleşmedi',
      failedHint: 'Para çekilmedi. Tekrar deneyin veya başka bir yöntem seçin.',
      pending: 'Hâlâ işleniyor',
      pendingHint: 'Bu birkaç dakika sürebilir. Ödeme ulaştığında size bildireceğiz.',
      tryAgain: 'Tekrar dene',
      loadError: 'Sipariş yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.',
      bankTitle: 'Havale bilgileri',
      bankHint: 'Tam tutarı bu ödeme açıklamasıyla gönderin. Yönetici ödemeyi bir iş günü içinde onaylar.',
      bankRecipient: 'Alıcı',
      bankInn: 'Vergi no (INN)',
      bankKpp: 'KPP',
      bankName: 'Banka',
      bankBik: 'BIK',
      bankAccount: 'Hesap no',
      bankCorrAccount: 'Muhabir hesap',
      bankSwift: 'SWIFT',
      bankIban: 'IBAN',
      bankAmount: 'Tutar',
      bankPurpose: 'Ödeme açıklaması',
      copy: 'Kopyala',
      copied: 'Kopyalandı',
      history: 'Ödemeler',
      attemptStatus: {
        PENDING: 'Bekliyor',
        SUCCEEDED: 'Başarılı',
        FAILED: 'Başarısız',
        CANCELED: 'İptal edildi',
      },
      purpose: { DEPOSIT: 'Ön ödeme', BALANCE: 'Kalan ödeme' },
      errors: {
        nothingDue: 'Bu sipariş için şu anda ödenecek bir şey yok.',
        unavailable: 'Bu ödeme yöntemi kullanılamıyor. Başka birini seçin.',
        provider: 'Ödeme hizmeti kullanılamıyor. Lütfen bir dakika sonra tekrar deneyin.',
        tooMany: 'Çok fazla deneme. Lütfen bir dakika bekleyin.',
        generic: 'Ödeme başlatılamadı. Lütfen tekrar deneyin.',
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
      deleteConfirm: 'Sil?',
      signOut: 'Çıkış Yap',
      label: 'Etiket',
      city: 'Şehir',
      street: 'Sokak',
      building: 'Bina',
      apartment: 'Daire',
    },
    auth: {
      loginTitle: 'Tekrar hoş geldiniz',
      loginDesc: 'Naas-Zarify hesabınıza giriş yapın',
      registerTitle: 'Hesap oluştur',
      registerDesc: 'Toptan sipariş için Naas-Zarify\'ye katılın',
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
      registerError: 'Kayıt başarısız. E-posta veya telefon zaten kullanımda.',
      passwordMin: 'Şifre en az 8 karakter olmalıdır',
      passwordMismatch: 'Şifreler eşleşmiyor',
      individual: 'Bireysel',
      legal: 'Tüzel kişi',
      middleName: 'Orta ad',
      companyName: 'Şirket adı',
      inn: 'Vergi No (INN)',
      confirmPassword: 'Şifreyi onayla',
      consentPersonalData: 'Kişisel verilerin işlenmesi politikasını kabul ediyorum',
      consentProcessing: 'Kişisel verilerin işlenmesini kabul ediyorum',
      consentOffer: 'Teklifi kabul ediyorum',
      innFormat: 'INN 10 veya 12 rakam olmalıdır',
      lettersOnly: 'Yalnızca harfler',
      required: 'Zorunlu alan',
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
    notifications: {
      orderStatusTitle: 'Sipariş durumu değişti',
      paymentStatusTitle: 'Ödeme durumu değişti',
      panelTitle: 'Bildirimler',
      markAllRead: 'Tümünü okundu işaretle',
      empty: 'Bildirim yok',
      order: 'Sipariş',
      paymentStatusLabel: 'ödeme durumu',
      createdAwaitingPayment: 'oluşturuldu. Ödeme bekleniyor.',
      confirmedTotal: 'onaylandı, nihai tutar',
      balanceDue: 'kalan ödeme',
      paidInFull: 'tamamen ödendi.',
      newOrderReceived: 'Sipariş alındı',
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

// Currencies a buyer can pay with — shown first in the selector. RUB is one of
// them: it is the base currency every price is stored and charged in. Kept in
// step with PAYABLE_CODES in the API's currency.service.ts.
export const PAYABLE_CODES = ['RUB', 'USD', 'CNY', 'TRY'];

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
  { code: 'RUB', symbol: '₽', label: 'RUB', countryCode: 'ru', rate: 1, payable: true },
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

function readStoredLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    return saved && translations[saved] ? saved : null;
  } catch {
    return null;
  }
}

// The API resolves catalog text per request, so the API client has to read the
// locale at send time. It lives outside React state as well because catalog
// requests fire from child effects, which run before this provider has restored
// the saved choice — so the value is seeded from storage on first read.
let activeLocale: Locale | null = null;

/** The locale catalog text should be requested in. Safe to call during SSR. */
export function getContentLocale(): Locale {
  if (activeLocale) return activeLocale;
  if (typeof window === 'undefined') return 'ru';
  activeLocale = readStoredLocale() ?? 'ru';
  return activeLocale;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ru');
  const [currency, setCurrencyState] = useState<CurrencyCode>('RUB');
  const [currencies, setCurrencies] = useState<CurrencyOption[]>(CURRENCIES);

  useEffect(() => {
    const savedLocale = readStoredLocale();
    if (savedLocale) {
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
    // Set synchronously, before the re-render, so requests triggered by the
    // switch already ask the API for the new language.
    activeLocale = l;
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
      return `${grouped}.${dec} ${cur.symbol}`;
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
