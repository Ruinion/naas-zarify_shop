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

  // On-screen keyboard: iOS Safari shrinks the visual viewport but leaves
  // `position: fixed` boxes behind the keyboard. The height it takes is
  // published as --keyboard-h so sticky footers (stepper, composer) lift
  // above it; Android resizes the layout viewport itself, so it reads 0.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const apply = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty('--keyboard-h', `${Math.round(covered)}px`);
    };
    apply();
    viewport.addEventListener('resize', apply);
    viewport.addEventListener('scroll', apply);
    return () => {
      viewport.removeEventListener('resize', apply);
      viewport.removeEventListener('scroll', apply);
      root.style.removeProperty('--keyboard-h');
    };
  }, []);

  return <ShellContext.Provider value={state}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  return useContext(ShellContext);
}
