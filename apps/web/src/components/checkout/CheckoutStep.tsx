'use client';

import type { ReactNode } from 'react';
import { cn } from '@zarify/ui';
import { IonIcon, type IonIconName } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

interface CheckoutStepProps {
  title: string;
  backHref: string;
  children: ReactNode;
}

/** Frame shared by the three checkout steps: stack header on phones, centred column on desktop. */
export function CheckoutStep({ title, backHref, children }: CheckoutStepProps) {
  return (
    <div className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-2xl md:px-6 md:py-8">
      <StackHeader title={title} backHref={backHref} />
      <h1 className="t-hero hidden pb-4 text-cream md:block">{title}</h1>
      {children}
    </div>
  );
}

/** 8 px section band with a caption, like the app's checkout sections. */
export function SectionBand({ children }: { children: ReactNode }) {
  return (
    <div className="border-y border-border bg-surface px-4 py-2">
      <p className="t-label text-xs uppercase tracking-wider text-cream-dim">{children}</p>
    </div>
  );
}

interface RadioCardProps {
  selected: boolean;
  onSelect: () => void;
  icon: IonIconName;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
}

/** The app's radio card: 52 px icon tile, title + subtitle, 26 px radio ring. */
export function RadioCard({ selected, onSelect, icon, title, subtitle, trailing, disabled }: RadioCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3.5 rounded-xl border p-3.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50',
        selected ? 'border-primary bg-primary/10' : 'border-border bg-surface active:bg-surface-elevated',
      )}
    >
      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface-elevated">
        <IonIcon name={icon} size={24} className="text-primary-light" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="t-title block truncate text-base text-cream">{title}</span>
        {subtitle ? <span className="t-body mt-0.5 block text-[13px] leading-[18px] text-cream-dim">{subtitle}</span> : null}
      </span>
      {trailing}
      <span
        className={cn(
          'flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2',
          selected ? 'border-primary' : 'border-border-strong',
        )}
      >
        {selected ? <span className="h-[13px] w-[13px] rounded-full bg-primary" /> : null}
      </span>
    </button>
  );
}

export function TotalsRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className={cn('t-body text-sm', strong ? 't-strong text-base text-cream' : 'text-cream-dim')}>{label}</span>
      <span className={cn('tabular-nums', strong ? 't-price text-xl' : 't-label text-sm text-cream')}>{value}</span>
    </div>
  );
}
