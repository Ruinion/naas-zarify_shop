'use client';

import { cn } from '@zarify/ui';
import { BottomSheet } from './BottomSheet';

interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}

/** The app's Alert.alert confirmations (log out, delete address) as a sheet. */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title}>
      {message ? <p className="t-body px-5 pb-4 text-[15px] text-cream-dim">{message}</p> : null}
      <div className="flex gap-3 px-5 pt-1">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="t-strong h-12 flex-1 rounded-xl border border-border bg-surface-elevated text-[15px] text-cream"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={cn(
            't-strong h-12 flex-1 rounded-xl text-[15px]',
            destructive ? 'bg-error text-white' : 'bg-primary text-ink',
          )}
        >
          {confirmLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
