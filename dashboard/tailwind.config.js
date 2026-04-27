/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        khmer: {
          blue: '#003f87',
          red: '#d90012',
          gold: '#f5a623'
        }
      },
      fontFamily: {
        sans: [
          'Hanuman',      // Khmer script
          'Battambang',   // Khmer script fallback
          'system-ui',
          'sans-serif'
        ]
      }
    }
  },
  plugins: []
};
