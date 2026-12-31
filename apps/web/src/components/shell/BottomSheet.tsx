'use client';

import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { IonIcon } from './IonIcon';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}

/**
 * Selector sheet used for the language / currency pickers and filters: dimmed
 * backdrop, grabber, title, scrollable body — the app's BottomSheet (24 px top
 * radius, ~72 % max height) on phones, a centred dialog from `md` up.
 */
export function BottomSheet({ open, onOpenChange, title, children }: BottomSheetProps) {
  const { t } = useI18n();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/60" />
        {/* Portalled out of <main>, so masked in Webvisor here: confirm
            sheets can quote an address or other account data. */}
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            'ym-hide-content fixed inset-x-0 bottom-0 z-50 flex max-h-[72dvh] flex-col rounded-t-3xl border-t border-border-strong bg-surface pb-[max(env(safe-area-inset-bottom),22px)] pt-2 shadow-2xl shadow-black/50 outline-none animate-sheet-up',
            'md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[26rem] md:max-h-[80vh] md:-translate-x-1/2 md:-translate-y-1/2 md:animate-fade-in md:rounded-2xl md:border md:pb-4',
          )}
        >
          <div aria-hidden className="mx-auto mb-2.5 mt-1 h-1 w-9 rounded-full bg-border-strong md:hidden" />
          <div className="flex items-center justify-between px-5 pb-2.5">
            <Dialog.Title className="t-strong text-[17px] text-cream">{title}</Dialog.Title>
            <Dialog.Close
              aria-label={t('shell.close')}
              className="hidden h-9 w-9 items-center justify-center rounded-full text-cream-dim hover:bg-cream/5 md:flex"
            >
              <IonIcon name="close" size={20} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface SheetRowProps {
  leading?: ReactNode;
  code: string;
  name: string;
  /** Face for `name` when the session font cannot render its script. */
  nameClassName?: string;
  trailing?: string;
  selected: boolean;
  onSelect: () => void;
}

/** One selectable row: [flag] CODE  Name ........ sym ✓ */
export function SheetRow({ leading, code, name, nameClassName, trailing, selected, onSelect }: SheetRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'flex min-h-12 w-full items-center gap-3 px-5 py-3 text-start transition-colors active:bg-surface-elevated focus-visible:outline-none focus-visible:bg-cream/5',
        selected ? 'bg-primary/10' : 'hover:bg-cream/5',
      )}
    >
      <span className="flex w-[26px] shrink-0 justify-center">{leading}</span>
      <span
        className={cn(
          't-title min-w-[42px] text-[15px] tabular-nums',
          selected ? 'text-primary-light' : 'text-cream',
        )}
      >
        {code}
      </span>
      <span className={cn('t-body min-w-0 flex-1 truncate text-sm text-cream-dim', nameClassName)}>{name}</span>
      {trailing ? <span className="text-[15px] text-cream-dim">{trailing}</span> : null}
      {selected ? <IonIcon name="checkmark" size={18} className="text-primary" /> : null}
    </button>
  );
}

export function SheetCaption({ children }: { children: ReactNode }) {
  return (
    <p className="t-label px-5 pb-1 pt-1.5 text-xs uppercase tracking-wider text-muted">{children}</p>
  );
}

export function SheetDivider() {
  return <div aria-hidden className="mx-5 my-1.5 h-px bg-border" />;
}
