import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1.25rem', lg: '2rem' }, screens: { '2xl': '1280px' } },
    extend: {
      colors: {
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        gold: { DEFAULT: 'rgb(var(--gold) / <alpha-value>)', deep: 'rgb(var(--gold-deep) / <alpha-value>)', soft: 'rgb(var(--gold-soft) / <alpha-value>)' },
        navy: { DEFAULT: '#0E1A35', 900: '#081024', 800: '#0E1A35', 700: '#18264A' },
        success: 'rgb(var(--success) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['var(--font-manrope)', 'system-ui', 'sans-serif'],
        display: ['var(--font-unbounded)', 'var(--font-manrope)', 'sans-serif'],
      },
      fontSize: {
        // modular scale ~1.25
        'display-xl': ['clamp(1.9rem, 4.2vw, 3.4rem)', { lineHeight: '1.02', letterSpacing: '-0.035em' }],
        'display-lg': ['clamp(1.55rem, 2.7vw, 2.3rem)', { lineHeight: '1.08', letterSpacing: '-0.03em' }],
        'display-md': ['clamp(1.25rem, 1.8vw, 1.6rem)', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
      },
      boxShadow: {
        lift: '0 1px 0 rgb(var(--line)), 0 18px 40px -24px rgb(var(--shadow) / 0.45)',
        ball: 'inset 0 -6px 12px rgb(0 0 0 / 0.18), inset 0 6px 10px rgb(255 255 255 / 0.55), 0 6px 14px -6px rgb(var(--shadow) / 0.5)',
      },
      borderRadius: { ticket: '18px' },
      keyframes: {
        drift: { '0%': { backgroundPosition: '0 0' }, '100%': { backgroundPosition: '44px 44px' } },
        glint: { '0%,100%': { opacity: '0.35' }, '50%': { opacity: '0.8' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        bob: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        shine: { '0%': { transform: 'translateX(-120%) skewX(-20deg)' }, '100%': { transform: 'translateX(220%) skewX(-20deg)' } },
      },
      animation: { drift: 'drift 18s linear infinite', glint: 'glint 5s ease-in-out infinite', bob: 'bob 4.5s ease-in-out infinite', marquee: 'marquee 40s linear infinite', shine: 'shine 0.9s ease-out' },
    },
  },
  plugins: [],
};
export default config;
