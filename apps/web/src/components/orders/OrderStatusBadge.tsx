import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';

// The app's STATUS_COLOR map: warning for new / confirmed, info for paid /
// processing, accent for shipped, success for delivered, error for cancelled.
const STATUS_CLASS: Record<string, string> = {
  NEW: 'bg-warning/15 text-warning',
  CONFIRMED: 'bg-warning/15 text-warning',
  PAID: 'bg-info/15 text-info',
  PROCESSING: 'bg-info/15 text-info',
  SHIPPED: 'bg-accent/15 text-accent',
  DELIVERED: 'bg-success/15 text-success',
  CANCELLED: 'bg-error/15 text-error',
};

/** Order lifecycle chip, like the app's badge on order cards and details. */
export function OrderStatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useI18n();
  const key = `orders.status.${status.toLowerCase()}`;
  const label = t(key);
  return (
    <span
      className={cn(
        't-strong shrink-0 truncate rounded-full px-2.5 py-1 text-xs',
        STATUS_CLASS[status] ?? STATUS_CLASS.NEW,
        className,
      )}
    >
      {label === key ? status : label}
    </span>
  );
}

/** "hh:mm dd.mm.yyyy" like the storefront's notifications, Latin digits. */
export function formatOrderDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
