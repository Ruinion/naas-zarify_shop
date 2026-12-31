import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  // Preflight is disabled so Tailwind's base reset does not override Ant Design
  // styles while the admin is migrated incrementally to the buyer UI kit.
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        // Same theme-aware tokens as the buyer storefront (values come from
        // CSS variables in globals.css), so both apps share one design system.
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
        sans: ['var(--font-app)', 'system-ui', 'sans-serif'],
        display: ['var(--font-app)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
