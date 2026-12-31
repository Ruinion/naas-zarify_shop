import { DeliveryType } from '@zarify/shared-types';
import type { IonIconName } from '@/components/shell/IonIcon';

/**
 * Presentation metadata for the API's delivery types, like the app's
 * src/lib/delivery.ts. Transit windows are planning estimates shown as
 * "~N days" — the API prices delivery but does not promise dates.
 */
export interface DeliveryMeta {
  icon: IonIconName;
  /** i18n key of the type's label. */
  labelKey: string;
  /** Estimated transit window, days. */
  days: string;
}

export const DELIVERY_META: Record<DeliveryType, DeliveryMeta> = {
  [DeliveryType.AIR]: { icon: 'airplane-outline', labelKey: 'shell.checkoutDeliveryAir', days: '7–12' },
  [DeliveryType.RAILWAY]: { icon: 'train-outline', labelKey: 'shell.checkoutDeliveryRailway', days: '18–25' },
  [DeliveryType.TRUCK]: { icon: 'bus-outline', labelKey: 'shell.checkoutDeliveryTruck', days: '10–20' },
};

/** Display order: fastest first, like the app's radio cards. */
export const DELIVERY_ORDER: readonly DeliveryType[] = [
  DeliveryType.AIR,
  DeliveryType.TRUCK,
  DeliveryType.RAILWAY,
];

/** Weight to one decimal and volume to three — the precision the app shows. */
export function formatKg(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

export function formatM3(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : '—';
}
