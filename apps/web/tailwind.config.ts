import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#D4AF37', light: '#F0D060', dark: '#B8952A' },
        surface: { DEFAULT: '#111111', deep: '#0A0A0A', elevated: '#1A1A14' },
        cream: { DEFAULT: '#F5F2E8', dim: '#AAA' },
        gold: { DEFAULT: '#D4AF37', light: '#F0D060' },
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
