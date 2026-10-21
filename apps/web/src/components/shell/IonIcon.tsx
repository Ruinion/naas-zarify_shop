import type { ComponentType } from 'react';
import type { IconBaseProps } from 'react-icons';
import {
  IoAdd,
  IoAirplaneOutline,
  IoAlertCircleOutline,
  IoArrowDown,
  IoArrowUp,
  IoBagHandleOutline,
  IoBasketOutline,
  IoBusOutline,
  IoBusinessOutline,
  IoCallOutline,
  IoCarOutline,
  IoCardOutline,
  IoCart,
  IoCartOutline,
  IoCashOutline,
  IoChatbubbleEllipses,
  IoChatbubbleEllipsesOutline,
  IoChatbubblesOutline,
  IoCheckmark,
  IoCheckmarkCircle,
  IoChevronBack,
  IoChevronDown,
  IoChevronForward,
  IoClose,
  IoCloseCircle,
  IoColorPaletteOutline,
  IoCopyOutline,
  IoCreateOutline,
  IoCube,
  IoCubeOutline,
  IoDiamondOutline,
  IoDocumentTextOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoFilterOutline,
  IoFootstepsOutline,
  IoGlobeOutline,
  IoGrid,
  IoGridOutline,
  IoHeart,
  IoHeartOutline,
  IoHelpCircleOutline,
  IoHome,
  IoHomeOutline,
  IoImageOutline,
  IoInformationCircleOutline,
  IoLanguageOutline,
  IoLayersOutline,
  IoLocationOutline,
  IoLockClosedOutline,
  IoLogOutOutline,
  IoMailOutline,
  IoMapOutline,
  IoMoonOutline,
  IoNotifications,
  IoNotificationsOutline,
  IoOptionsOutline,
  IoPerson,
  IoPersonOutline,
  IoPricetagsOutline,
  IoReceiptOutline,
  IoRefresh,
  IoRemove,
  IoRibbonOutline,
  IoSearch,
  IoSearchOutline,
  IoSettingsOutline,
  IoShareOutline,
  IoShieldCheckmarkOutline,
  IoShirtOutline,
  IoSparklesOutline,
  IoStorefrontOutline,
  IoSunnyOutline,
  IoTimeOutline,
  IoTrainOutline,
  IoTrashOutline,
  IoWalletOutline,
  IoWarningOutline,
} from 'react-icons/io5';

/**
 * Ionicons for the web shell, keyed by the same glyph names the mobile app
 * passes to `<Ionicons name=…>`, so a screen ported from the app keeps its
 * icon names verbatim. Filled glyphs mark the active state, outlines the idle
 * one. Add a glyph here (and only here) when a screen needs a new one.
 */
const ICONS = {
  add: IoAdd,
  'airplane-outline': IoAirplaneOutline,
  'alert-circle-outline': IoAlertCircleOutline,
  'arrow-down': IoArrowDown,
  'arrow-up': IoArrowUp,
  'bag-handle-outline': IoBagHandleOutline,
  'basket-outline': IoBasketOutline,
  'bus-outline': IoBusOutline,
  'business-outline': IoBusinessOutline,
  'call-outline': IoCallOutline,
  'car-outline': IoCarOutline,
  'card-outline': IoCardOutline,
  cart: IoCart,
  'cart-outline': IoCartOutline,
  'cash-outline': IoCashOutline,
  'chatbubble-ellipses': IoChatbubbleEllipses,
  'chatbubble-ellipses-outline': IoChatbubbleEllipsesOutline,
  'chatbubbles-outline': IoChatbubblesOutline,
  checkmark: IoCheckmark,
  'checkmark-circle': IoCheckmarkCircle,
  'chevron-back': IoChevronBack,
  'chevron-down': IoChevronDown,
  'chevron-forward': IoChevronForward,
  close: IoClose,
  'close-circle': IoCloseCircle,
  'color-palette-outline': IoColorPaletteOutline,
  'copy-outline': IoCopyOutline,
  'create-outline': IoCreateOutline,
  cube: IoCube,
  'cube-outline': IoCubeOutline,
  'diamond-outline': IoDiamondOutline,
  'document-text-outline': IoDocumentTextOutline,
  'eye-off-outline': IoEyeOffOutline,
  'eye-outline': IoEyeOutline,
  'filter-outline': IoFilterOutline,
  'footsteps-outline': IoFootstepsOutline,
  'globe-outline': IoGlobeOutline,
  grid: IoGrid,
  'grid-outline': IoGridOutline,
  heart: IoHeart,
  'heart-outline': IoHeartOutline,
  'help-circle-outline': IoHelpCircleOutline,
  home: IoHome,
  'home-outline': IoHomeOutline,
  'image-outline': IoImageOutline,
  'information-circle-outline': IoInformationCircleOutline,
  'language-outline': IoLanguageOutline,
  'layers-outline': IoLayersOutline,
  'location-outline': IoLocationOutline,
  'lock-closed-outline': IoLockClosedOutline,
  'log-out-outline': IoLogOutOutline,
  'mail-outline': IoMailOutline,
  'map-outline': IoMapOutline,
  'moon-outline': IoMoonOutline,
  notifications: IoNotifications,
  'notifications-outline': IoNotificationsOutline,
  'options-outline': IoOptionsOutline,
  person: IoPerson,
  'person-outline': IoPersonOutline,
  'pricetags-outline': IoPricetagsOutline,
  'receipt-outline': IoReceiptOutline,
  refresh: IoRefresh,
  remove: IoRemove,
  'ribbon-outline': IoRibbonOutline,
  search: IoSearch,
  'search-outline': IoSearchOutline,
  'settings-outline': IoSettingsOutline,
  'share-outline': IoShareOutline,
  'shield-checkmark-outline': IoShieldCheckmarkOutline,
  'shirt-outline': IoShirtOutline,
  'sparkles-outline': IoSparklesOutline,
  'storefront-outline': IoStorefrontOutline,
  'sunny-outline': IoSunnyOutline,
  'time-outline': IoTimeOutline,
  'train-outline': IoTrainOutline,
  'trash-outline': IoTrashOutline,
  'wallet-outline': IoWalletOutline,
  'warning-outline': IoWarningOutline,
} satisfies Record<string, ComponentType<IconBaseProps>>;

export type IonIconName = keyof typeof ICONS;

interface IonIconProps {
  name: IonIconName;
  /** Pixel size; the app's common sizes are 16, 18, 20, 22, 24 and 26. */
  size?: number;
  className?: string;
  /** Icons are decorative unless a label is passed. */
  label?: string;
}

export function IonIcon({ name, size = 24, className, label }: IonIconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      size={size}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
    />
  );
}
