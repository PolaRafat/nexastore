/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Warm white page, near black type, one electric blue accent. Everything
        // else is a neutral: no second accent, no decorative colour.
        paper: '#FAFAF8',
        ink: {
          DEFAULT: '#171717',
          soft: '#333333',
          muted: '#777777',
          faint: '#A3A3A3',
        },
        line: '#E8E8E8',
        // The older token names stay mapped onto the same palette so a page that
        // was not redesigned yet still looks like the same shop.
        sand: {
          50: '#FAFAF8',
          100: '#F4F4F1',
          200: '#E8E8E8',
          300: '#DCDCD7',
        },
        clay: {
          DEFAULT: '#315EF4',
          dark: '#2447C4',
          light: '#EAEFFE',
        },
        accent: {
          DEFAULT: '#315EF4',
          soft: '#EAEFFE',
          ink: '#2447C4',
        },
        olive: {
          DEFAULT: '#1F6B4A',
          light: '#E8F2EC',
        },
        success: '#1F6B4A',
        danger: '#C02929',
      },
      fontFamily: {
        sans: ['Inter', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['Inter', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 23, 23, 0.04)',
        lift: '0 24px 48px -32px rgba(23, 23, 23, 0.45)',
        drawer: '-24px 0 48px -24px rgba(23, 23, 23, 0.25)',
      },
      borderRadius: {
        lg: '8px',
        xl: '10px',
        '2xl': '12px',
        '3xl': '16px',
        xl2: '12px',
      },
      maxWidth: { page: '1320px' },
      letterSpacing: { tightest: '-0.03em' },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-up': 'fade-up 0.4s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.3s ease-out both',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};
