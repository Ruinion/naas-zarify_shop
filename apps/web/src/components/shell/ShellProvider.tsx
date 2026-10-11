'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** Tailwind's `md` breakpoint: below it the page runs in the mobile app shell. */
export const MOBILE_SHELL_QUERY = '(max-width: 767px)';

interface ShellState {
  /** True below `md`: bottom tab bar, stack headers, big screen titles. */
  isMobile: boolean;
  /** False during SSR and the first client render, before matchMedia ran.
   *  Screens whose React tree differs between shells render a skeleton
   *  until this flips, so the server and client markup never disagree. */
  ready: boolean;
}

const ShellContext = createContext<ShellState>({ isMobile: false, ready: false });

/**
 * Tracks which shell the viewport is in. `html[data-shell]` is set before
 * paint by the inline script in layout.tsx so CSS can act immediately; this
 * provider keeps that attribute in sync on resize and exposes the same value
 * to React.
 */
export function ShellProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ShellState>({ isMobile: false, ready: false });

  useEffect(() => {
    const query = window.matchMedia(MOBILE_SHELL_QUERY);
    const apply = () => {
      document.documentElement.dataset.shell = query.matches ? 'mobile' : 'desktop';
      setState({ isMobile: query.matches, ready: true });
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  return <ShellContext.Provider value={state}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  return useContext(ShellContext);
}
