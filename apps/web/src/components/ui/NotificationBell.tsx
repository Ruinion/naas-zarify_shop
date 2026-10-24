'use client';

import { useEffect, useRef } from 'react';
import { Bell, Package, Megaphone, MessageCircle, CheckCheck } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { useI18n } from '@/lib/i18n';
import type { NotificationItem } from '@zarify/shared-types';

// ── helpers ────────────────────────────────────────────────────────────────

function formatTotal(n: number): string {
  // Order totals are roubles shown whole, like every price in the storefront.
  const [int, dec] = n.toFixed(0).split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (dec ? '.' + dec : '');
}

const ORDER_STATUS_MAP: Record<string, string> = {
  NEW: 'orders.status.new',
  CONFIRMED: 'orders.status.confirmed',
  PROCESSING: 'orders.status.processing',
  SHIPPED: 'orders.status.shipped',
  DELIVERED: 'orders.status.delivered',
  CANCELLED: 'orders.status.cancelled',
  PAID: 'orders.status.paid',
};

const PAYMENT_STATUS_MAP: Record<string, string> = {
  UNPAID: 'orders.paymentStatus.unpaid',
  PARTIAL: 'orders.paymentStatus.partial',
  PAID: 'orders.paymentStatus.paid',
};

function buildBody(item: NotificationItem, t: (k: string) => string): string | null {
  const meta = (item.metadata ?? {}) as Record<string, unknown>;
  const orderNum = meta.orderNumber as string | undefined;
  const isPayment = meta.isPaymentUpdate === true;

  if (orderNum && item.type === 'order_status') {
    const toStatus = meta.status as string | undefined;

    if (isPayment && toStatus) {
      const label = t(PAYMENT_STATUS_MAP[toStatus] ?? `orders.paymentStatus.${toStatus.toLowerCase()}`);
      return `${t('notifications.order')} ${orderNum}: ${t('notifications.paymentStatusLabel')} → ${label}`;
    }

    // Confirmation: the manager fixed the final price; a balance may be due.
    const finalTotal = meta.finalTotal;
    if (typeof finalTotal === 'number') {
      const amountDue = typeof meta.amountDue === 'number' ? meta.amountDue : 0;
      const cur = typeof meta.currency === 'string' ? meta.currency : 'RUB';
      const head = `${t('notifications.order')} ${orderNum}: ${t('notifications.confirmedTotal')} ${formatTotal(finalTotal)} ${cur}`;
      return amountDue > 0
        ? `${head}, ${t('notifications.balanceDue')} ${formatTotal(amountDue)} ${cur}`
        : `${head} — ${t('notifications.paidInFull')}`;
    }

    const fromStatus = meta.fromStatus as string | undefined;
    if (fromStatus && toStatus) {
      const from = t(ORDER_STATUS_MAP[fromStatus] ?? `orders.status.${fromStatus.toLowerCase()}`);
      const to = t(ORDER_STATUS_MAP[toStatus] ?? `orders.status.${toStatus.toLowerCase()}`);
      return `${t('notifications.order')} ${orderNum}: ${from} → ${to}`;
    }

    // Creation notification (status NEW, has total)
    const total = meta.total as number | undefined;
    const currency = meta.currency as string | undefined;
    if (total !== undefined && currency) {
      return `${t('notifications.order')} ${orderNum}: ${formatTotal(total)} ${currency} — ${t('notifications.createdAwaitingPayment')}`;
    }
  }

  if (orderNum && item.type === 'new_order') {
    const total = meta.total as number | undefined;
    const currency = meta.currency as string | undefined;
    if (total !== undefined && currency) {
      return `${t('notifications.newOrderReceived')} ${orderNum}: ${formatTotal(total)} ${currency}`;
    }
  }

  // Fallback for old notifications: translate status tokens in stored body
  if (!item.body) return null;
  return item.body.replace(/\b(NEW|CONFIRMED|PROCESSING|SHIPPED|DELIVERED|CANCELLED|PAID|UNPAID|PARTIAL)\b/g, (token) => {
    const key = isPayment
      ? (PAYMENT_STATUS_MAP[token] ?? ORDER_STATUS_MAP[token])
      : (ORDER_STATUS_MAP[token] ?? PAYMENT_STATUS_MAP[token]);
    return key ? t(key) : token;
  });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  return `${hh}:${mm} ${dd}.${mo}.${yy}`;
}

const TYPE_ICON: Record<string, React.ElementType> = {
  order_status: Package,
  new_order:    Package,
  new_message:  MessageCircle,
};

function NotificationRow({
  item,
  onRead,
  t,
}: {
  item: NotificationItem;
  onRead: (id: string) => void;
  t: (k: string) => string;
}) {
  const Icon = TYPE_ICON[item.type] ?? Megaphone;
  const meta = (item.metadata ?? {}) as Record<string, unknown>;
  const isPaymentUpdate = meta.isPaymentUpdate === true;

  let displayTitle = item.title;
  if (item.type === 'order_status') {
    displayTitle = isPaymentUpdate
      ? t('notifications.paymentStatusTitle')
      : t('notifications.orderStatusTitle');
  } else if (item.type === 'new_order') {
    displayTitle = t('notifications.newOrderTitle');
  }

  const displayBody = buildBody(item, t);

  return (
    <button
      type="button"
      onClick={() => { if (!item.isRead) onRead(item.id); }}
      className={[
        'w-full text-left px-4 py-3 flex items-start gap-3 transition-colors',
        item.isRead
          ? 'hover:bg-cream/5'
          : 'bg-primary/5 hover:bg-primary/10',
      ].join(' ')}
    >
      <span className={[
        'mt-0.5 flex-shrink-0 rounded-full p-1.5',
        item.isRead
          ? 'bg-cream/10 text-cream/40'
          : 'bg-primary/20 text-primary',
      ].join(' ')}>
        <Icon className="h-3.5 w-3.5" />
      </span>

      <span className="min-w-0 flex-1">
        <span className={[
          'block text-sm leading-snug truncate',
          item.isRead ? 'text-cream/50' : 'text-cream font-medium',
        ].join(' ')}>
          {displayTitle}
        </span>
        {displayBody && (
          <span className="block text-xs text-cream/40 mt-0.5 line-clamp-2">
            {displayBody}
          </span>
        )}
        <span className="block text-[11px] text-cream/30 mt-1">
          {formatDate(item.createdAt)}
        </span>
      </span>

      {!item.isRead && (
        <span className="mt-1.5 flex-shrink-0 h-2 w-2 rounded-full bg-primary" />
      )}
    </button>
  );
}

// ── main component ─────────────────────────────────────────────────────────

interface NotificationBellProps {
  authenticated?: boolean;
  className?: string;
}

export function NotificationBell({ authenticated = true, className }: NotificationBellProps) {
  const { items, unread, open, setOpen, markRead, markAllRead } =
    useNotifications(authenticated);
  const { t } = useI18n();

  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, setOpen]);

  return (
    <div className={className ? `relative ${className}` : 'relative'}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('notifications.panelTitle')}
        aria-expanded={open}
        className="relative flex items-center justify-center rounded-full w-9 h-9 text-cream/70 hover:bg-cream/5 transition-colors"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary px-0.5 text-[10px] font-bold text-white leading-none">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        // Pinned under the header (its backdrop-filter makes it the box
        // `fixed` is relative to, and it sits at the viewport top): 8 px from
        // both screen edges on phones, at the content's end edge on tablets.
        // From lg up it drops from the bell, end-aligned so it stays on screen.
        // ym-hide-content: order numbers, totals and message text, masked in Webvisor.
        <div
          ref={panelRef}
          className="ym-hide-content fixed inset-x-2 top-16 mt-2 rounded-xl border border-primary/10 bg-surface shadow-xl shadow-black/10 z-50 overflow-hidden sm:inset-x-auto sm:end-6 sm:w-[28rem] lg:absolute lg:end-0 lg:top-full lg:w-[32rem]"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-primary/10">
            <span className="text-sm font-semibold text-cream">
              {t('notifications.panelTitle')}
              {unread > 0 && (
                <span className="ml-1.5 rounded-full bg-primary/20 text-primary text-xs px-1.5 py-0.5">
                  {unread}
                </span>
              )}
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs text-cream/40 hover:text-primary transition-colors"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          <div className="max-h-[22rem] overflow-y-auto divide-y divide-primary/5">
            {items.length === 0 ? (
              <div className="py-10 text-center text-cream/30 text-sm">
                {t('notifications.empty')}
              </div>
            ) : (
              items.map((item) => (
                <NotificationRow key={item.id} item={item} onRead={markRead} t={t} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
