/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'canvas': 'rgb(var(--c-canvas) / <alpha-value>)',
        'surface': 'rgb(var(--c-surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--c-surface-2) / <alpha-value>)',
        'surface-3': 'rgb(var(--c-surface-3) / <alpha-value>)',
        'line': 'rgb(var(--c-line) / <alpha-value>)',
        'line-strong': 'rgb(var(--c-line-strong) / <alpha-value>)',
        'ink': 'rgb(var(--c-ink) / <alpha-value>)',
        'ink-muted': 'rgb(var(--c-ink-muted) / <alpha-value>)',
        'ink-subtle': 'rgb(var(--c-ink-subtle) / <alpha-value>)',
        'brand': 'rgb(var(--c-brand) / <alpha-value>)',
        'accent': 'rgb(var(--c-accent) / <alpha-value>)',
        'accent-hover': 'rgb(var(--c-accent-hover) / <alpha-value>)',
        'on-accent': 'rgb(var(--c-on-accent) / <alpha-value>)',
        'accent-soft': 'rgb(var(--c-accent-soft) / <alpha-value>)',
        'accent-ink': 'rgb(var(--c-accent-ink) / <alpha-value>)',
        'success': 'rgb(var(--c-success) / <alpha-value>)',
        'on-success': 'rgb(var(--c-on-success) / <alpha-value>)',
        'success-soft': 'rgb(var(--c-success-soft) / <alpha-value>)',
        'success-ink': 'rgb(var(--c-success-ink) / <alpha-value>)',
        'warning': 'rgb(var(--c-warning) / <alpha-value>)',
        'on-warning': 'rgb(var(--c-on-warning) / <alpha-value>)',
        'warning-soft': 'rgb(var(--c-warning-soft) / <alpha-value>)',
        'warning-ink': 'rgb(var(--c-warning-ink) / <alpha-value>)',
        'danger': 'rgb(var(--c-danger) / <alpha-value>)',
        'on-danger': 'rgb(var(--c-on-danger) / <alpha-value>)',
        'danger-soft': 'rgb(var(--c-danger-soft) / <alpha-value>)',
        'danger-ink': 'rgb(var(--c-danger-ink) / <alpha-value>)',
        'info': 'rgb(var(--c-info) / <alpha-value>)',
        'info-soft': 'rgb(var(--c-info-soft) / <alpha-value>)',
        'info-ink': 'rgb(var(--c-info-ink) / <alpha-value>)',
        // Legacy Okami names map onto the tokens
        okami: {
          bg: 'rgb(var(--c-canvas) / <alpha-value>)',
          panel: 'rgb(var(--c-surface) / <alpha-value>)',
          border: 'rgb(var(--c-line) / <alpha-value>)',
          accent: 'rgb(var(--c-accent) / <alpha-value>)',
          'accent-hover': 'rgb(var(--c-accent-hover) / <alpha-value>)',
          muted: 'rgb(var(--c-ink-muted) / <alpha-value>)',
          success: 'rgb(var(--c-success) / <alpha-value>)',
          warning: 'rgb(var(--c-warning) / <alpha-value>)',
          danger: 'rgb(var(--c-danger) / <alpha-value>)',
        },
      },
      // Bare `border` / `divide-*` classes use the theme line colour, not Tailwind's gray-200
      borderColor: {
        DEFAULT: 'rgb(var(--c-line) / <alpha-value>)',
      },
      borderRadius: {
        card: 'var(--radius-card)',
        panel: 'var(--radius-card)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        panel: 'var(--shadow-card)',
        pop: 'var(--shadow-pop)',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Outfit"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
