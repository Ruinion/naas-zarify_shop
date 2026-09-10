import type Ionicons from '@expo/vector-icons/Ionicons';
import { isolateLTR } from '@/lib/rtl';
import type { DeliveryType } from '@/types';

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Presentation metadata for the API's delivery types. Transit windows are
 * planning estimates shown as "~N days" — the API prices delivery but does
 * not promise dates, so the copy is deliberately soft.
 */
export interface DeliveryMeta {
  icon: IoniconName;
  /** i18n key under checkout.deliveryTypes */
  labelKey: string;
  /** Estimated transit window, days. */
  days: string;
}

// The ranges use an en dash, which has no bidi weight of its own: inside a
// Persian sentence "7–12" would reorder to "12–7", so each range is isolated.
export const DELIVERY_META: Record<DeliveryType, DeliveryMeta> = {
  AIR: { icon: 'airplane-outline', labelKey: 'checkout.deliveryTypes.air', days: isolateLTR('7–12') },
  RAILWAY: { icon: 'train-outline', labelKey: 'checkout.deliveryTypes.railway', days: isolateLTR('18–25') },
  TRUCK: { icon: 'bus-outline', labelKey: 'checkout.deliveryTypes.truck', days: isolateLTR('10–20') },
};

/** Display order: fastest first, like the prototype's radio cards. */
export const DELIVERY_ORDER: readonly DeliveryType[] = ['AIR', 'TRUCK', 'RAILWAY'];
