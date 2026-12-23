/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0E0E0D',
        charcoal: '#1C1B19',
        graphite: '#3D3B37',
        stone: {
          DEFAULT: '#7A756C',
          light: '#A8A298',
        },
        sand: {
          DEFAULT: '#D8CFC2',
          light: '#EAE3D8',
          pale: '#F3EEE6',
        },
        ivory: '#FAF8F5',
        porcelain: '#FFFFFF',
        espresso: '#4A392C',
        bronze: '#8C6E4E',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      letterSpacing: {
        editorial: '0.18em',
        widest: '0.24em',
        tighter: '-0.025em',
      },
      transitionTimingFunction: {
        luxury: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      aspectRatio: {
        editorial: '3 / 4',
        campaign: '16 / 10',
      },
    },
  },
  plugins: [],
};
