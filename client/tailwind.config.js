/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'neon-violet': '#8b5cf6',
        'neon-cyan': '#06b6d4',
        'bg-dark': '#0a0a0f',
        'surface': '#13131a',
        'surface-2': '#1e1e2e',
      },
      keyframes: {
        ticker: {
          '0%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.15)', opacity: '0.8' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        fadeSlideIn: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 8px #8b5cf6' },
          '50%': { boxShadow: '0 0 24px #8b5cf6, 0 0 48px #8b5cf640' },
        },
      },
      animation: {
        ticker: 'ticker 0.4s ease-in-out',
        fadeSlideIn: 'fadeSlideIn 0.4s ease-out forwards',
        pulseGlow: 'pulseGlow 2s ease-in-out infinite',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
