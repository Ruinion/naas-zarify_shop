import type { ThemeConfig } from 'antd';

/**
 * Zarify Shop Design System — Alibaba-inspired B2B wholesale theme
 *
 * Brand palette:
 *   Primary Orange: #FF6A00 (Alibaba signature)
 *   Dark Orange:    #E55D00 (hover/active)
 *   Light Orange:   #FFF7E6 (backgrounds)
 *   Success Green:  #52C41A (verified, in-stock)
 *   Warning Amber:  #FAAD14 (low stock, pending)
 *   Error Red:      #FF4D4F (out of stock, cancelled)
 *   Price Red:      #CC0C39 (price display — Alibaba uses red for prices)
 *   Text Primary:   #1A1A1A
 *   Text Secondary: #666666
 *   Text Tertiary:  #999999
 *   Border:         #E8E8E8
 *   Background:     #F5F5F5
 */

export const theme: ThemeConfig = {
  token: {
    // ─── Brand ───
    colorPrimary: '#FF6A00',
    colorLink: '#FF6A00',
    colorLinkHover: '#E55D00',
    colorLinkActive: '#CC5200',

    // ─── Typography ───
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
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
    colorSuccess: '#52C41A',
    colorWarning: '#FAAD14',
    colorError: '#FF4D4F',
    colorInfo: '#1890FF',

    colorBgContainer: '#FFFFFF',
    colorBgLayout: '#F5F5F5',
    colorBgElevated: '#FFFFFF',

    colorBorder: '#E8E8E8',
    colorBorderSecondary: '#F0F0F0',

    colorText: '#1A1A1A',
    colorTextSecondary: '#666666',
    colorTextTertiary: '#999999',
    colorTextQuaternary: '#BFBFBF',

    // ─── Shadows ───
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
    boxShadowSecondary: '0 4px 16px rgba(0, 0, 0, 0.08)',
  },
  components: {
    Button: {
      colorPrimary: '#FF6A00',
      colorPrimaryHover: '#FF8533',
      colorPrimaryActive: '#E55D00',
      borderRadius: 4,
      controlHeight: 40,
      fontWeight: 500,
    },
    Table: {
      headerBg: '#FAFAFA',
      headerColor: '#666666',
      headerSortActiveBg: '#FFF7E6',
      rowHoverBg: '#FFF7E6',
      borderColor: '#F0F0F0',
      cellPaddingBlock: 12,
      cellPaddingInline: 16,
    },
    Card: {
      borderRadiusLG: 8,
      paddingLG: 20,
    },
    Input: {
      controlHeight: 40,
      borderRadius: 4,
      activeBorderColor: '#FF6A00',
      hoverBorderColor: '#FF8533',
    },
    Select: {
      controlHeight: 40,
      borderRadius: 4,
    },
    Menu: {
      itemSelectedBg: '#FFF7E6',
      itemSelectedColor: '#FF6A00',
      itemHoverBg: '#FFF7E6',
      itemActiveBg: '#FFE7CC',
    },
    Tag: {
      borderRadiusSM: 4,
    },
    Modal: {
      borderRadiusLG: 12,
    },
    Tabs: {
      inkBarColor: '#FF6A00',
      itemSelectedColor: '#FF6A00',
      itemHoverColor: '#FF8533',
    },
    Badge: {
      colorBgContainer: '#FF4D4F',
    },
    Statistic: {
      titleFontSize: 13,
      contentFontSize: 28,
    },
  },
};

// ─── Semantic color tokens for custom components ───
export const colors = {
  brand: {
    primary: '#FF6A00',
    primaryHover: '#FF8533',
    primaryActive: '#E55D00',
    primaryBg: '#FFF7E6',
    primaryBorder: '#FFD591',
  },
  price: {
    main: '#CC0C39',       // Alibaba-style red price
    discount: '#FF4D4F',   // Sale price
    original: '#999999',   // Strikethrough price
    tier: '#FF6A00',       // Tier pricing highlight
    tierBg: '#FFF7E6',     // Tier pricing background
  },
  status: {
    new: '#1890FF',
    paid: '#52C41A',
    processing: '#FAAD14',
    shipped: '#13C2C2',
    delivered: '#52C41A',
    cancelled: '#FF4D4F',
  },
  stock: {
    inStock: '#52C41A',
    lowStock: '#FAAD14',
    outOfStock: '#FF4D4F',
  },
  badge: {
    verified: '#52C41A',
    topSupplier: '#FF6A00',
    new: '#1890FF',
  },
} as const;

// ─── Status config for order management ───
export const ORDER_STATUS = {
  NEW:        { color: '#1890FF', bg: '#E6F7FF', label: 'Новый',       icon: '🆕' },
  PAID:       { color: '#52C41A', bg: '#F6FFED', label: 'Оплачен',     icon: '✅' },
  PROCESSING: { color: '#FAAD14', bg: '#FFFBE6', label: 'В обработке', icon: '⚙️' },
  SHIPPED:    { color: '#13C2C2', bg: '#E6FFFB', label: 'Отправлен',   icon: '🚚' },
  DELIVERED:  { color: '#52C41A', bg: '#F6FFED', label: 'Доставлен',   icon: '📦' },
  CANCELLED:  { color: '#FF4D4F', bg: '#FFF2F0', label: 'Отменён',     icon: '❌' },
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
