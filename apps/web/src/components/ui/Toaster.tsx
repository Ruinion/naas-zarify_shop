'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react';
import { cn } from '@zarify/ui';
import { useToastStore, type Toast } from '@/store/toast';

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
};

// Desktop: a tinted card per type. Phones: the app's neutral dark pill, with
// only the glyph carrying the type color.
const STYLES = {
  success: 'md:border-emerald-500/30 md:bg-emerald-500/10 md:text-emerald-300',
  error: 'md:border-red-500/30 md:bg-red-500/10 md:text-red-300',
  info: 'md:border-primary/30 md:bg-primary/10 md:text-primary',
  warning: 'md:border-amber-500/30 md:bg-amber-500/10 md:text-amber-300',
};

const ICON_STYLES = {
  success: 'text-success md:text-emerald-400',
  error: 'text-error md:text-red-400',
  info: 'text-primary-light md:text-primary',
  warning: 'text-warning md:text-amber-400',
};

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const Icon = ICONS[toast.type];
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      role="status"
      className={cn(
        'pointer-events-auto flex items-start gap-3 border shadow-lg transition-all duration-300',
        // Phone pill
        'max-md:max-w-full max-md:items-center max-md:rounded-full max-md:border-border-strong max-md:bg-surface-elevated max-md:px-4 max-md:py-2.5 max-md:shadow-black/40',
        // Desktop card
        'md:min-w-[280px] md:max-w-[420px] md:rounded-xl md:px-4 md:py-3 md:shadow-black/20 md:backdrop-blur-sm',
        STYLES[toast.type],
        visible
          ? 'translate-y-0 opacity-100 md:translate-x-0'
          : 'translate-y-4 opacity-0 md:translate-x-4 md:translate-y-0',
      )}
    >
      <Icon className={cn('h-5 w-5 shrink-0 md:mt-0.5', ICON_STYLES[toast.type])} />
      <div className="min-w-0 flex-1 text-sm">
        {toast.title && (
          <p className="mb-0.5 hidden font-semibold text-cream md:block">{toast.title}</p>
        )}
        <p className="t-label line-clamp-2 text-cream md:font-normal md:text-cream/80">
          {toast.message}
        </p>
      </div>
      <button
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss"
        className="hidden text-cream/40 transition-colors hover:text-cream md:block"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Toast stack. On phones it is the app's confirmation pill: bottom-centred,
 * lifted above the tab bar and any sticky footer by `--shell-bottom-inset`.
 * From `md` up it keeps the top-right card stack.
 */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    // ym-hide-content: toasts can name the buyer ("Welcome back, …"); they
    // live outside <main>, so they are masked in Webvisor here.
    <div
      aria-live="polite"
      className="ym-hide-content pointer-events-none fixed left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col items-center gap-2 bottom-[calc(var(--shell-bottom-inset)+12px)] md:bottom-auto md:left-auto md:right-6 md:top-20 md:w-auto md:max-w-none md:translate-x-0 md:items-end"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}
