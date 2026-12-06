import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F6F8',
        ink: '#1C1C1E',
        sub: '#86868B',
        hair: '#E5E5EA',
        fill: '#EEEFF2',
        owed: '#14A06C',
        owe: '#F2602A',
        cover: {
          tide: '#CFE3F5', moss: '#D8EBC6', peach: '#FBDCC9', lilac: '#E2DAF5',
          sand: '#F1E6CF', rose: '#F7D5E0', fog: '#DCE1E8',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
        round: ['ui-rounded', '"SF Pro Rounded"', '-apple-system', '"Nunito"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { tile: '22px', sheet: '28px' },
      boxShadow: {
        sheet: '0 -8px 40px rgba(28,28,30,.12)',
        lift: '0 1px 2px rgba(28,28,30,.06), 0 8px 24px rgba(28,28,30,.06)',
      },
      keyframes: {
        rise: { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        pop: { from: { transform: 'scale(.96)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        rise: 'rise .32s cubic-bezier(.2,.9,.3,1)',
        pop: 'pop .22s cubic-bezier(.2,.9,.3,1)',
        fade: 'fade .2s ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
