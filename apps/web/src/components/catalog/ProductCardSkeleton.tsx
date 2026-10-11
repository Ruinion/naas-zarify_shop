import { cn } from '@zarify/ui';

interface ProductCardSkeletonProps {
  /** Mirrors ProductCard's variant: 'compact' has no category line. */
  variant?: 'home' | 'compact';
}

function Bar({ className }: { className: string }) {
  return <span className={cn('block rounded-lg bg-surface-elevated animate-pulse-soft', className)} />;
}

/**
 * Reserves exactly the rows ProductCard draws (price 20, min-qty 14, name
 * 2 × 19, category 14) so nothing shifts when real cards replace it.
 */
export function ProductCardSkeleton({ variant = 'home' }: ProductCardSkeletonProps) {
  return (
    <div aria-hidden className="flex flex-col">
      <div className="aspect-[0.86] w-full rounded-[14px] border border-border bg-surface-elevated animate-pulse-soft" />
      <div className="flex flex-col gap-0.5 pt-1.5">
        <span className="flex h-5 items-center"><Bar className="h-3.5 w-1/2" /></span>
        <span className="flex h-3.5 items-center"><Bar className="h-2.5 w-1/3" /></span>
        <span className="flex h-[38px] flex-col justify-center gap-1.5">
          <Bar className="h-3 w-11/12" />
          <Bar className="h-3 w-2/3" />
        </span>
        {variant === 'home' ? (
          <span className="flex h-3.5 items-center"><Bar className="h-2.5 w-1/4" /></span>
        ) : null}
      </div>
    </div>
  );
}

/** 2-column phone grid / 4–6 columns on desktop, 5 px cell padding like the app. */
export function ProductGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-2.5 gap-y-3 px-[10px] md:grid-cols-4 md:gap-5 md:px-0 xl:grid-cols-5 2xl:grid-cols-6',
        className,
      )}
    >
      {children}
    </div>
  );
}
