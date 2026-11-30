import type { Config } from 'tailwindcss';

// Brand palette: red #D92323 / white / black #0A0A0A. Semantic colours are an
// intentional exception, not brand drift — green = success, amber = warning,
// red = error/destructive states (e.g. form errors, delete actions). Do not
// "fix" green/amber usage by recolouring it into the brand palette.
const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#D92323', dark: '#B91C1C', light: '#FDECEC' },
        coral: { DEFAULT: '#D92323', dark: '#B91C1C' },
        ink: '#0A0A0A',
        navy: '#0A0A0A',
        text: '#111113',
        dim: '#595963',
        faint: '#8E8E99',
        line: '#E7E7EA',
        bgsoft: '#F7F7F7',
        surface2: '#F4F4F5',
        segprop: '#D92323',
        segmarket: '#141414',
        segstay: '#9B1C1C',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        display: ['var(--font-jakarta)', '"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { '4xl': '24px' },
      boxShadow: {
        card: '0 2px 10px rgba(0,0,0,0.05), 0 14px 34px -18px rgba(0,0,0,0.2)',
        lift: '0 6px 16px rgba(0,0,0,0.09), 0 24px 48px -20px rgba(0,0,0,0.3)',
      },
    },
  },
  plugins: [],
};
export default config;
