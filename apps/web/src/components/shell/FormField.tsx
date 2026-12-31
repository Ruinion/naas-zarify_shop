import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@zarify/ui';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

/**
 * The app's form input: a 48 px field recessed on the `field` surface with a
 * 10 px radius, a 13 px label above. 16 px text so iOS Safari never zooms in
 * on focus.
 */
export const FormField = forwardRef<HTMLInputElement, FieldProps>(function FormField(
  { label, hint, error, className, id, ...props },
  ref,
) {
  return (
    <label className="block">
      {label ? <span className="t-label mb-1.5 block text-[13px] text-cream-dim">{label}</span> : null}
      <input
        ref={ref}
        id={id}
        className={cn(
          't-body h-12 w-full rounded-[10px] border bg-field px-3.5 text-base text-cream outline-none transition-colors placeholder:text-muted focus:border-primary disabled:opacity-50',
          error ? 'border-error' : 'border-border',
          className,
        )}
        {...props}
      />
      {error ? (
        <span className="t-body mt-1.5 block text-[13px] text-error">{error}</span>
      ) : hint ? (
        <span className="t-body mt-1.5 block text-[13px] text-cream-dim">{hint}</span>
      ) : null}
    </label>
  );
});

interface PrimaryButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  busy?: boolean;
  className?: string;
  testId?: string;
}

/** 52 px gold CTA with ink text; keeps its height while busy. */
export function PrimaryButton({ children, onClick, type = 'button', disabled, busy, className, testId }: PrimaryButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy}
      data-testid={testId}
      className={cn(
        't-strong flex h-[52px] w-full items-center justify-center rounded-xl bg-primary px-4 text-base text-ink transition-opacity active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:bg-surface-elevated disabled:text-cream-dim',
        className,
      )}
    >
      {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/30 border-t-ink" /> : children}
    </button>
  );
}
