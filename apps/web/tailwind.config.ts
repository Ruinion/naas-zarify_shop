import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Theme-aware tokens: values come from CSS variables in globals.css,
        // so the same utility classes work in both dark and light themes.
        // Names mirror the mobile app's COLORS (apps/mobile/src/lib/config.ts).
        primary: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
          light: 'rgb(var(--color-primary-light) / <alpha-value>)',
          dark: 'rgb(var(--color-primary-dark) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--color-surface) / <alpha-value>)',
          deep: 'rgb(var(--color-surface-deep) / <alpha-value>)',
          elevated: 'rgb(var(--color-surface-elevated) / <alpha-value>)',
        },
        // Inputs recessed inside cards.
        field: 'rgb(var(--color-field) / <alpha-value>)',
        // Hairlines (cards, inputs) and the stronger outline of focused /
        // selected controls that are not gold.
        border: {
          DEFAULT: 'rgb(var(--color-border) / <alpha-value>)',
          strong: 'rgb(var(--color-border-strong) / <alpha-value>)',
        },
        cream: {
          DEFAULT: 'rgb(var(--color-cream) / <alpha-value>)',
          dim: 'rgb(var(--color-cream-dim) / <alpha-value>)',
        },
        // Placeholders, disabled text, decorative icons ONLY (3.7:1 on the
        // deep surface) — informational secondary text is cream-dim.
        muted: 'rgb(var(--color-text-muted) / <alpha-value>)',
        gold: {
          DEFAULT: 'rgb(var(--color-gold) / <alpha-value>)',
          light: 'rgb(var(--color-gold-light) / <alpha-value>)',
        },
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
        error: {
          DEFAULT: 'rgb(var(--color-error) / <alpha-value>)',
          soft: 'rgb(var(--color-error-soft) / <alpha-value>)',
        },
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        info: 'rgb(var(--color-info) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
      },
      fontFamily: {
        // One app-wide font: both aliases resolve to the same family so any
        // existing `font-display` usage renders in the unified typeface.
        sans: ['var(--font-app)', 'system-ui', 'sans-serif'],
        display: ['var(--font-app)', 'system-ui', 'sans-serif'],
      },
      animation: {
        'sheet-up': 'sheet-up 280ms cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fade-in 180ms ease-out',
        'toast-in': 'toast-in 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-soft': 'pulse-soft 1.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
export default config;
