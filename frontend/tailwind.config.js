/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        apple: {
          bg: '#F5F5F7',
          surface: '#FFFFFF',
          border: '#E5E7EB',
          title: '#09090B',
          text: '#18181B',
          secondary: '#52525B',
        },
        apex: {
          purple: '#9D00FF',
          violet: '#6D28D9',
          soft: '#F3E8FF',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'ios-card': '0 10px 30px -10px rgba(9, 9, 11, 0.06), 0 2px 8px -2px rgba(9, 9, 11, 0.03)',
        'ios-island': '0 16px 40px -12px rgba(9, 9, 11, 0.12), 0 2px 10px -2px rgba(9, 9, 11, 0.04)',
      },
    },
  },
  plugins: [],
};
