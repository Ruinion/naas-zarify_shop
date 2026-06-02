import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Theme-aware tokens: values come from CSS variables in globals.css,
        // so the same utility classes work in both dark and light themes.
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
        cream: {
          DEFAULT: 'rgb(var(--color-cream) / <alpha-value>)',
          dim: 'rgb(var(--color-cream-dim) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--color-gold) / <alpha-value>)',
          light: 'rgb(var(--color-gold-light) / <alpha-value>)',
        },
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        success: '#388E3C',
        error: '#D32F2F',
      },
      fontFamily: {
        // One app-wide font: both aliases resolve to the same family so any
        // existing `font-display` usage renders in the unified typeface.
        sans: ['var(--font-app)', 'system-ui', 'sans-serif'],
        display: ['var(--font-app)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
