'use client';

import { useState, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';

interface QuantityInputProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  /** Called when − is pressed at min or user types below min. If omitted, button disables at min. */
  onBelowMin?: () => void;
  size?: 'sm' | 'md';
}

export function QuantityInput({
  value,
  min = 1,
  max,
  onChange,
  onBelowMin,
  size = 'md',
}: QuantityInputProps) {
  const [draft, setDraft] = useState(String(value));

  // Keep draft in sync when value changes externally (e.g. store update)
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const n = parseInt(raw.trim(), 10);
    if (isNaN(n) || raw.trim() === '') {
      setDraft(String(value));
      return;
    }
    if (n < min) {
      if (onBelowMin) {
        onBelowMin();
      } else {
        onChange(min);
        setDraft(String(min));
      }
      return;
    }
    const clamped = max !== undefined ? Math.min(max, n) : n;
    onChange(clamped);
    setDraft(String(clamped));
  };

  const decrement = () => {
    if (value <= min) {
      onBelowMin?.();
    } else {
      onChange(value - 1);
    }
  };

  const increment = () => {
    const next = value + 1;
    onChange(max !== undefined ? Math.min(max, next) : next);
  };

  const atMin = value <= min;
  const atMax = max !== undefined && value >= max;

  if (size === 'sm') {
    return (
      <div className="flex items-center rounded-md border border-primary/25 bg-surface-deep p-0.5">
        <button
          type="button"
          aria-label="Decrease quantity"
          disabled={atMin && !onBelowMin}
          onClick={decrement}
          className="flex h-7 w-7 items-center justify-center rounded text-cream/70 transition-colors hover:bg-surface-elevated hover:text-primary disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label="Quantity"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onFocus={(e) => e.target.select()}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'ArrowUp') { e.preventDefault(); increment(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); decrement(); }
          }}
          className="w-[1.75rem] text-center text-sm font-semibold tabular-nums text-cream bg-transparent border-0 outline-none"
        />
        <button
          type="button"
          aria-label="Increase quantity"
          disabled={atMax}
          onClick={increment}
          className="flex h-7 w-7 items-center justify-center rounded text-cream/70 transition-colors hover:bg-surface-elevated hover:text-primary disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center rounded-lg border border-primary/15">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={atMin && !onBelowMin}
        onClick={decrement}
        className="px-3 py-2 text-cream/40 hover:text-cream disabled:opacity-40 transition-colors"
      >
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label="Quantity"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
        onFocus={(e) => e.target.select()}
        onBlur={() => commit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp') { e.preventDefault(); increment(); }
          if (e.key === 'ArrowDown') { e.preventDefault(); decrement(); }
        }}
        className="w-12 text-center text-sm font-semibold tabular-nums text-cream bg-transparent border-0 outline-none"
      />
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={atMax}
        onClick={increment}
        className="px-3 py-2 text-cream/40 hover:text-cream disabled:opacity-40 transition-colors"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
