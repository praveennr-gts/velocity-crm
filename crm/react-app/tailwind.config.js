/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary:   { DEFAULT: '#5a52e0', hover: '#4a43c9', light: '#eef0ff' },
        brand: {
          navy:    '#1e3a5f',
          dark:    '#283345',
          black:   '#000',
        },
        status: {
          new:      '#6366f1',
          active:   '#22c55e',
          inactive: '#94a3b8',
          hot:      '#ef4444',
        },
      },
      fontFamily: {
        sans: ["'Open Sans'", 'sans-serif'],
      },
      fontSize: {
        '2xs': ['11px', '16px'],
        xs:    ['12px', '18px'],
        sm:    ['13px', '20px'],
      },
    },
  },
  plugins: [],
}

