import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/types.ts'],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F5F1',
        ink: '#1D1B16',
        sub: '#66635A',
        hair: '#E3E1D9',
        fill: '#EDECE6',
        // The one accent, and the darker shade of it that is readable as text
        marmalade: { DEFAULT: '#FF9F2E', soft: '#FFE8CA', deep: '#964700' },
        owed: '#1D1B16',
        owe: '#964700',
        danger: '#B3261E',
        cover: {
          tide: '#CFE0EE', moss: '#D6E6C8', peach: '#F8DCCB', lilac: '#DFD9F0',
          sand: '#EFE4CC', rose: '#F3D5DE', fog: '#DBDFE4',
        },
      },
      fontFamily: {
        sans: ['"Figtree Variable"', 'system-ui', 'sans-serif'],
        display: ['"Gabarito Variable"', '"Figtree Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { tile: '22px', sheet: '28px' },
      boxShadow: {
        sheet: '0 -8px 40px rgba(29,27,22,.14)',
        lift: '0 1px 2px rgba(29,27,22,.05), 0 10px 30px rgba(29,27,22,.07)',
      },
      keyframes: {
        rise: { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        pop: { from: { transform: 'scale(.96)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        rise: 'rise .26s cubic-bezier(.2,.9,.3,1)',
        pop: 'pop .2s cubic-bezier(.2,.9,.3,1)',
        fade: 'fade .16s ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
