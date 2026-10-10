'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';

const THEME_KEY = 'zarify-theme';

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function readServerTheme(): Theme {
  return 'dark';
}

// <html data-theme="…"> is the single source of truth. Every control (the
// header toggle, the phone menu) subscribes to it, so a switch made in one
// shows in all of them.
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

/**
 * The active color theme and a setter. The initial value is applied before
 * paint by the inline script in layout.tsx; this hook mirrors and updates it.
 */
export function useTheme(): [Theme, (next: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, readServerTheme);

  const setTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore storage failures (private mode, etc.)
    }
  }, []);

  return [theme, setTheme];
}
