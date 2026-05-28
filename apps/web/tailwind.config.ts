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
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Playfair Display', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
export default config;
