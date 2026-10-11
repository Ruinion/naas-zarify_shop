'use client';

import { useEffect, useState } from 'react';
import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { IonIcon } from './IonIcon';

/** Mirrors the cart store's ceiling so a typed quantity never exceeds it. */
export const MAX_QUANTITY = 9999;

export function clampQuantity(raw: number, min: number): number {
  if (!Number.isFinite(raw)) return min;
  return Math.min(MAX_QUANTITY, Math.max(min, Math.floor(raw)));
}

/** Persian / Arabic keyboards emit their own digits; normalise before parsing. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

interface StepperProps {
  value: number;
  /** The B2B minimum: a line never drops below it. */
  min: number;
  /** When the line is already in the cart, hitting the minimum removes it. */
  inCart?: boolean;
  onChange: (next: number) => void;
  onRemove?: () => void;
  /** 'footer' is the product page's 52 px box; 'row' the cart's 40 px one. */
  size?: 'footer' | 'row';
  className?: string;
}

/**
 * [−][ qty ][+] in one soft box. The middle is a numeric input so a buyer can
 * type "500" instead of tapping fifty times; the decrement turns into a trash
 * icon once a cart line sits at its minimum.
 */
export function Stepper({
  value,
  min,
  inCart = false,
  onChange,
  onRemove,
  size = 'footer',
  className,
}: StepperProps) {
  const { t } = useI18n();
  const [text, setText] = useState(String(value));

  // Keep the typed text in sync when the value changes from outside
  // (buttons, tier chips, store-side clamping).
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const atMinimum = value <= min;
  const showTrash = inCart && atMinimum;
  const canDecrement = inCart || !atMinimum;
  const canIncrement = value < MAX_QUANTITY;

  const commitTyped = () => {
    const parsed = Number.parseInt(text, 10);
    const next = clampQuantity(parsed, min);
    setText(String(next));
    if (next !== value) onChange(next);
  };

  const decrement = () => {
    if (showTrash) {
      onRemove?.();
      return;
    }
    if (canDecrement) onChange(clampQuantity(value - 1, min));
  };

  const footer = size === 'footer';
  const buttonClass = cn(
    'flex shrink-0 items-center justify-center text-cream transition-opacity active:opacity-60 disabled:text-muted',
    footer ? 'h-[52px] w-12' : 'h-10 w-11',
  );

  return (
    <div
      className={cn(
        'flex shrink-0 items-center overflow-hidden rounded-[10px] border border-border bg-surface-elevated',
        className,
      )}
    >
      <button
        type="button"
        onClick={decrement}
        disabled={!canDecrement}
        aria-label={showTrash ? t('shell.cartRemove') : t('shell.decrease')}
        className={buttonClass}
      >
        {showTrash ? <IonIcon name="trash-outline" size={20} /> : <IonIcon name="remove" size={24} />}
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={text}
        maxLength={4}
        onChange={(e) => setText(toAsciiDigits(e.target.value).replace(/[^0-9]/g, ''))}
        onBlur={commitTyped}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        onFocus={(e) => e.target.select()}
        aria-label={t('shell.productQuantity')}
        data-testid="stepper-value"
        // Fixed width like the app's 44 pt value column: the CTA next to the
        // stepper takes the remaining room, not the other way round.
        className={cn(
          't-strong bg-transparent text-center text-base tabular-nums text-cream outline-none',
          footer ? 'h-[52px] w-14' : 'h-10 w-10',
        )}
      />
      <button
        type="button"
        onClick={() => canIncrement && onChange(clampQuantity(value + 1, min))}
        disabled={!canIncrement}
        aria-label={t('shell.increase')}
        className={buttonClass}
      >
        <IonIcon name="add" size={24} />
      </button>
    </div>
  );
}
