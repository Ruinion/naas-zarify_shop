'use client';

import { useEffect, useRef } from 'react';
import { Bell, Package, Megaphone, MessageCircle, CheckCheck } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import type { NotificationItem } from '@zarify/shared-types';

// ── helpers ────────────────────────────────────────────────────────────────

/**
 * Insert non-breaking-space thousands separators into price-like tokens
 * (4+ digits followed by exactly two decimal places, e.g. "527675.00").
 * Leaves order IDs and other digit sequences untouched.
 */
function formatPricesInText(text: string): string {
  return text.replace(/\d{4,}\.\d{2}/g, (match) => {
    const [intPart, decPart] = match.split('.');
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${grouped}.${decPart}`;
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
}: {
  item: NotificationItem;
  onRead: (id: string) => void;
}) {
  const Icon = TYPE_ICON[item.type] ?? Megaphone;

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
          {item.title}
        </span>
        {item.body && (
          <span className="block text-xs text-cream/40 mt-0.5 line-clamp-2">
            {formatPricesInText(item.body)}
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
  /** Pass false when the user is not authenticated */
  authenticated?: boolean;
}

export function NotificationBell({ authenticated = true }: NotificationBellProps) {
  const { items, unread, open, setOpen, markRead, markAllRead } =
    useNotifications(authenticated);

  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close on outside click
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

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, setOpen]);

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Уведомления"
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

      {/* Dropdown panel — right edge aligned with logout icon */}
      {open && (
        <div
          ref={panelRef}
          className="absolute right-[-240px] top-full mt-2 w-[32rem] rounded-xl border border-primary/10 bg-surface shadow-xl shadow-black/10 z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-primary/10">
            <span className="text-sm font-semibold text-cream">
              Уведомления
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
                Прочитать все
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[22rem] overflow-y-auto divide-y divide-primary/5">
            {items.length === 0 ? (
              <div className="py-10 text-center text-cream/30 text-sm">
                Нет уведомлений
              </div>
            ) : (
              items.map((item) => (
                <NotificationRow key={item.id} item={item} onRead={markRead} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
