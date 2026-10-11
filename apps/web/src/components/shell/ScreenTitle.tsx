import type { ReactNode } from 'react';
import { cn } from '@zarify/ui';

interface ScreenTitleProps {
  children: ReactNode;
  /** Trailing controls on the title row (gear, bell, selector pills). */
  right?: ReactNode;
  className?: string;
}

/**
 * The big 28 pt title every tab root draws under the status bar — the app
 * hides the native header on tab screens and owns its heading. On desktop it
 * doubles as the page heading.
 */
export function ScreenTitle({ children, right, className }: ScreenTitleProps) {
  return (
    <div
      className={cn(
        'flex items-end justify-between gap-3 px-4 pb-1 pt-[calc(env(safe-area-inset-top)+10px)] md:px-0 md:pt-0',
        className,
      )}
    >
      <h1 className="t-hero min-w-0 flex-1 truncate text-cream md:text-[32px] md:leading-[38px]">
        {children}
      </h1>
      {right ? <div className="flex shrink-0 items-center gap-2 pb-0.5">{right}</div> : null}
    </div>
  );
}

/** 16 px section heading with an optional trailing glyph, like the app's sectionRow. */
export function SectionTitle({ children, right, className }: ScreenTitleProps) {
  return (
    <div className={cn('flex items-center justify-between px-4 pb-2.5 pt-3.5 md:px-0', className)}>
      <h2 className="t-strong text-[17px] text-cream">{children}</h2>
      {right}
    </div>
  );
}
