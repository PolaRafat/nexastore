/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#14110f',
          soft: '#3d3733',
          muted: '#6f665f',
          faint: '#a49a91',
        },
        sand: {
          50: '#fbf9f6',
          100: '#f5f1ea',
          200: '#eae3d8',
          300: '#dcd1c2',
        },
        clay: {
          DEFAULT: '#b4552d',
          dark: '#8f3f1f',
          light: '#f3e3d9',
        },
        olive: {
          DEFAULT: '#3f5140',
          light: '#e4eae2',
        },
        success: '#2f6b45',
        danger: '#a53030',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        display: ['"IBM Plex Sans Arabic"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 17, 15, 0.04), 0 12px 32px -24px rgba(20, 17, 15, 0.45)',
        lift: '0 2px 4px rgba(20, 17, 15, 0.05), 0 24px 48px -32px rgba(20, 17, 15, 0.55)',
      },
      borderRadius: { xl2: '1.25rem' },
      maxWidth: { page: '1280px' },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};
