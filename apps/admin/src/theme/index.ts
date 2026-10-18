import { theme as antdTheme } from 'antd';
import type { ThemeConfig } from 'antd';

export const darkTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    // ─── Brand ───
    colorPrimary: '#D4AF37',
    colorLink: '#D4AF37',
    colorLinkHover: '#E5C766',
    colorLinkActive: '#B8962E',

    // ─── Typography ───
    // Unified app-wide font (Inter), shared with storefront + mobile.
    // --font-app is declared on <html> from src/fonts (self-hosted next/font/local).
    fontFamily:
      'var(--font-app), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    fontSize: 14,
    fontSizeHeading1: 28,
    fontSizeHeading2: 22,
    fontSizeHeading3: 18,
    fontSizeHeading4: 16,

    // ─── Layout ───
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 4,

    // ─── Spacing ───
    padding: 16,
    paddingLG: 24,
    paddingSM: 12,
    paddingXS: 8,

    // ─── Colors ───
    colorSuccess: '#4ADE80',
    colorWarning: '#FBBF24',
    colorError: '#F87171',
    colorInfo: '#60A5FA',

    colorBgContainer: '#111111',
    colorBgLayout: '#0A0A0A',
    colorBgElevated: '#1A1A1A',
    colorBgSpotlight: '#2A2520',

    colorBorder: '#2A2520',
    colorBorderSecondary: '#1F1B17',

    colorText: '#F5F2E8',
    colorTextSecondary: '#A09880',
    colorTextTertiary: '#6B6355',
    colorTextQuaternary: '#4A4238',

    // ─── Shadows ───
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
    boxShadowSecondary: '0 4px 16px rgba(0, 0, 0, 0.4)',

    // ─── Fill ───
    colorFillSecondary: 'rgba(212, 175, 55, 0.06)',
    colorFillTertiary: 'rgba(212, 175, 55, 0.04)',
    colorFillQuaternary: 'rgba(212, 175, 55, 0.02)',
  },
  components: {
    Button: {
      colorPrimary: '#D4AF37',
      colorPrimaryHover: '#E5C766',
      colorPrimaryActive: '#B8962E',
      borderRadius: 4,
      controlHeight: 40,
      fontWeight: 500,
      defaultBg: '#1A1A1A',
      defaultColor: '#F5F2E8',
      defaultBorderColor: '#2A2520',
    },
    Table: {
      headerBg: '#151210',
      headerColor: '#A09880',
      headerSortActiveBg: '#1A1510',
      rowHoverBg: 'rgba(212, 175, 55, 0.06)',
      borderColor: '#1F1B17',
      cellPaddingBlock: 12,
      cellPaddingInline: 16,
      colorBgContainer: '#111111',
    },
    Card: {
      borderRadiusLG: 8,
      paddingLG: 20,
      colorBgContainer: '#111111',
      colorBorderSecondary: '#2A2520',
    },
    Input: {
      controlHeight: 40,
      borderRadius: 4,
      activeBorderColor: '#D4AF37',
      hoverBorderColor: '#E5C766',
      colorBgContainer: '#1A1A1A',
      colorBorder: '#2A2520',
      colorText: '#F5F2E8',
      colorTextPlaceholder: '#6B6355',
    },
    Select: {
      controlHeight: 40,
      borderRadius: 4,
      colorBgContainer: '#1A1A1A',
      colorBorder: '#2A2520',
      colorText: '#F5F2E8',
      optionSelectedBg: 'rgba(212, 175, 55, 0.12)',
    },
    Menu: {
      itemSelectedBg: 'rgba(212, 175, 55, 0.12)',
      itemSelectedColor: '#D4AF37',
      itemHoverBg: 'rgba(212, 175, 55, 0.06)',
      itemActiveBg: 'rgba(212, 175, 55, 0.15)',
      itemColor: '#A09880',
      darkItemBg: '#0A0A0A',
      darkItemSelectedBg: 'rgba(212, 175, 55, 0.12)',
      darkItemSelectedColor: '#D4AF37',
      darkItemHoverBg: 'rgba(212, 175, 55, 0.06)',
      darkItemColor: '#A09880',
      darkSubMenuItemBg: '#0A0A0A',
    },
    Tag: {
      borderRadiusSM: 4,
    },
    Modal: {
      borderRadiusLG: 12,
      contentBg: '#111111',
      headerBg: '#111111',
      colorText: '#F5F2E8',
    },
    Tabs: {
      inkBarColor: '#D4AF37',
      itemSelectedColor: '#D4AF37',
      itemHoverColor: '#E5C766',
      itemColor: '#A09880',
    },
    Badge: {
      colorBgContainer: '#F87171',
    },
    Statistic: {
      titleFontSize: 13,
      contentFontSize: 28,
    },
    Layout: {
      siderBg: '#0A0A0A',
      headerBg: '#0A0A0A',
      bodyBg: '#0A0A0A',
      triggerBg: '#1A1A1A',
      triggerColor: '#D4AF37',
    },
    Dropdown: {
      colorBgElevated: '#1A1A1A',
      controlItemBgHover: 'rgba(212, 175, 55, 0.06)',
    },
    Popover: {
      colorBgElevated: '#1A1A1A',
    },
    Tooltip: {
      colorBgSpotlight: '#1A1A1A',
      colorTextLightSolid: '#F5F2E8',
    },
    Form: {
      labelColor: '#A09880',
    },
    Pagination: {
      itemBg: '#1A1A1A',
      itemActiveBg: '#D4AF37',
    },
    DatePicker: {
      colorBgContainer: '#1A1A1A',
      colorBgElevated: '#1A1A1A',
    },
    Switch: {
      colorPrimary: '#D4AF37',
      colorPrimaryHover: '#E5C766',
    },
    Drawer: {
      colorBgElevated: '#111111',
    },
  },
};

// Alias kept for any remaining direct imports
export const theme = darkTheme;

export const lightTheme: ThemeConfig = {
  algorithm: antdTheme.defaultAlgorithm,
  token: {
    colorPrimary: '#9A7B1E',
    colorLink: '#9A7B1E',
    fontFamily:
      'var(--font-app), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    fontSize: 14,
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 4,
    colorSuccess: '#16A34A',
    colorWarning: '#D97706',
    colorError: '#DC2626',
  },
  components: {
    Button: {
      colorPrimary: '#D4AF37',
      colorPrimaryHover: '#E5C766',
      colorPrimaryActive: '#C49A28',
      borderRadius: 4,
      controlHeight: 40,
      fontWeight: 500,
    },
    Table:  { cellPaddingBlock: 12, cellPaddingInline: 16 },
    Card:   { borderRadiusLG: 8, paddingLG: 20 },
    Input:  { controlHeight: 40, borderRadius: 4, activeBorderColor: '#9A7B1E', hoverBorderColor: '#B8962E' },
    Select: { controlHeight: 40, borderRadius: 4 },
    Switch: { colorPrimary: '#9A7B1E' },
    Layout: { triggerColor: '#9A7B1E', siderBg: '#F0EDE5', headerBg: '#F0EDE5', bodyBg: '#F0EDE5' },
    Menu: {
      itemSelectedBg: 'rgba(154, 123, 30, 0.12)',
      itemSelectedColor: '#9A7B1E',
      itemHoverBg: 'rgba(154, 123, 30, 0.06)',
      itemActiveBg: 'rgba(154, 123, 30, 0.15)',
      itemColor: '#4A4238',
    },
    Dropdown: { colorBgElevated: '#FFFFFF' },
    Popover:  { colorBgElevated: '#FFFFFF' },
    Modal:    { contentBg: '#FFFFFF', headerBg: '#FFFFFF' },
    Drawer:   { colorBgElevated: '#FFFFFF' },
  },
};

// ─── Semantic color tokens for custom components ───
export const colors = {
  brand: {
    primary: '#D4AF37',
    primaryHover: '#E5C766',
    primaryActive: '#B8962E',
    primaryBg: 'rgba(212, 175, 55, 0.08)',
    primaryBorder: '#3D3425',
  },
  surface: {
    base: '#0A0A0A',
    card: '#111111',
    elevated: '#1A1A1A',
    overlay: '#222222',
  },
  price: {
    main: '#D4AF37',
    discount: '#F87171',
    original: '#6B6355',
    tier: '#D4AF37',
    tierBg: 'rgba(212, 175, 55, 0.08)',
  },
  status: {
    new: '#60A5FA',
    paid: '#4ADE80',
    processing: '#FBBF24',
    shipped: '#2DD4BF',
    delivered: '#4ADE80',
    cancelled: '#F87171',
  },
  stock: {
    inStock: '#4ADE80',
    lowStock: '#FBBF24',
    outOfStock: '#F87171',
  },
  badge: {
    verified: '#4ADE80',
    topSupplier: '#D4AF37',
    new: '#60A5FA',
  },
} as const;

// ─── Status config for order management ───
export const ORDER_STATUS = {
  NEW:        { color: '#60A5FA', bg: 'rgba(96, 165, 250, 0.12)',  label: 'Новый',       icon: '🆕' },
  PAID:       { color: '#4ADE80', bg: 'rgba(74, 222, 128, 0.12)',  label: 'Оплачен',     icon: '✅' },
  PROCESSING: { color: '#FBBF24', bg: 'rgba(251, 191, 36, 0.12)',  label: 'В обработке', icon: '⚙️' },
  SHIPPED:    { color: '#2DD4BF', bg: 'rgba(45, 212, 191, 0.12)',  label: 'Отправлен',   icon: '🚚' },
  DELIVERED:  { color: '#4ADE80', bg: 'rgba(74, 222, 128, 0.12)',  label: 'Доставлен',   icon: '📦' },
  CANCELLED:  { color: '#F87171', bg: 'rgba(248, 113, 113, 0.12)', label: 'Отменён',     icon: '❌' },
} as const;

export const COUNTRY_CONFIG = {
  RU: { flag: '🇷🇺', label: 'Россия',   currency: '₽' },
  BY: { flag: '🇧🇾', label: 'Беларусь', currency: 'Br' },
  TR: { flag: '🇹🇷', label: 'Турция',   currency: '₺' },
} as const;

export const DELIVERY_CONFIG = {
  TRUCK:   { icon: '🚛', label: 'Фура' },
  RAILWAY: { icon: '🚂', label: 'Ж/Д' },
  AIR:     { icon: '✈️', label: 'Авиа' },
} as const;
