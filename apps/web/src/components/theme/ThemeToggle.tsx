'use client';

import { Sun, Moon } from 'lucide-react';
import { useTheme } from './useTheme';

/**
 * Dark / light theme toggle. The active theme is reflected on
 * <html data-theme="…">, which globals.css reads to swap color tokens.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label="Toggle color theme"
      title="Toggle theme"
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/15 text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
