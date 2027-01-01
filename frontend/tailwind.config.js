/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      borderColor: {
        DEFAULT: 'rgb(var(--okami-border) / <alpha-value>)',
      },
      colors: {
        okami: {
          bg: 'rgb(var(--okami-bg) / <alpha-value>)',
          panel: 'rgb(var(--okami-panel) / <alpha-value>)',
          subtle: 'rgb(var(--okami-subtle) / <alpha-value>)',
          border: 'rgb(var(--okami-border) / <alpha-value>)',
          text: 'rgb(var(--okami-text) / <alpha-value>)',
          muted: 'rgb(var(--okami-muted) / <alpha-value>)',
          accent: 'rgb(var(--okami-accent) / <alpha-value>)',
          'accent-hover': 'rgb(var(--okami-accent-hover) / <alpha-value>)',
          success: 'rgb(var(--okami-success) / <alpha-value>)',
          warning: 'rgb(var(--okami-warning) / <alpha-value>)',
          danger: 'rgb(var(--okami-danger) / <alpha-value>)',
        },
      },
      borderRadius: {
        panel: 'var(--okami-radius)',
      },
      boxShadow: {
        panel: 'var(--okami-shadow)',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Outfit"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
