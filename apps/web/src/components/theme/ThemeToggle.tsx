'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

type Theme = 'dark' | 'light';

const THEME_KEY = 'zarify-theme';

/**
 * Dark / light theme toggle. The active theme is reflected on
 * <html data-theme="…">, which globals.css reads to swap color tokens.
 * The initial value is set before paint by the inline script in layout.tsx,
 * so this component only mirrors and updates it.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const current = (document.documentElement.dataset.theme as Theme) ?? 'dark';
    setTheme(current === 'light' ? 'light' : 'dark');
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore storage failures (private mode, etc.)
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle color theme"
      title="Toggle theme"
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/15 text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
