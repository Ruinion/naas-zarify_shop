'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@zarify/ui';

interface StickyFooterProps {
  children: ReactNode;
  className?: string;
}

/**
 * The app's sticky action bar (product stepper + CTA, cart total + Checkout):
 * pinned above the tab bar on tab roots and to the screen bottom elsewhere,
 * with the home-indicator inset. Its measured height is published as
 * `--footer-h` so the page pads for it and the toast pill clears it. From
 * `md` up it is an ordinary block.
 */
export function StickyFooter({ children, className }: StickyFooterProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--footer-h', `${el.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.setProperty('--footer-h', '0px');
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        'fixed inset-x-0 z-30 border-t border-border bg-surface px-[14px] pb-[var(--footer-pad)] pt-3',
        'md:static md:border-0 md:bg-transparent md:p-0',
        className,
      )}
      style={{ bottom: 'calc(var(--tabbar-h) + var(--keyboard-h, 0px))' }}
    >
      {children}
    </div>
  );
}
