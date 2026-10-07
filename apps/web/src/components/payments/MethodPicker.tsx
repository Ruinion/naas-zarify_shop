'use client';

import { Building2, CreditCard } from 'lucide-react';
import type { PaymentMethodOption } from '@zarify/shared-types';

interface Props {
  methods: PaymentMethodOption[];
  selected: string | null;
  onSelect: (code: string) => void;
  disabled?: boolean;
  legend: string;
}

/** Radio cards — a real radio group, so arrow keys and screen readers work. */
export function MethodPicker({ methods, selected, onSelect, disabled = false, legend }: Props) {
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="mb-3 font-display text-base font-medium text-cream">{legend}</legend>
      {methods.map((method) => {
        const checked = method.code === selected;
        const Icon = method.flow === 'offline' ? Building2 : CreditCard;
        return (
          <label
            key={method.code}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors focus-within:ring-2 focus-within:ring-primary/50 ${
              checked
                ? 'border-primary/40 bg-primary/10'
                : 'border-primary/10 bg-surface hover:border-primary/25'
            }`}
          >
            <input
              type="radio"
              name="payment-method"
              value={method.code}
              checked={checked}
              onChange={() => onSelect(method.code)}
              className="sr-only"
            />
            <Icon aria-hidden className={`h-5 w-5 shrink-0 ${checked ? 'text-primary' : 'text-cream/40'}`} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-cream">{method.name}</span>
              {method.description ? (
                <span className="mt-0.5 block text-xs text-cream/50">{method.description}</span>
              ) : null}
            </span>
            <span
              aria-hidden
              className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                checked ? 'border-primary bg-primary shadow-[inset_0_0_0_2px_var(--surface,#1f1f1f)]' : 'border-cream/30'
              }`}
            />
          </label>
        );
      })}
    </fieldset>
  );
}
