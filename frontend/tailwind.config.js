/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Reference-matched forensic palette (dark charcoal / teal / cyan).
        // Values are CSS variables so the light theme can override them.
        background: 'rgb(var(--background) / <alpha-value>)',
        sidebar: 'rgb(var(--sidebar) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        secondary: 'rgb(var(--secondary) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        primary: {
          blue: 'rgb(var(--primary-blue) / <alpha-value>)',
          cyan: 'rgb(var(--primary-cyan) / <alpha-value>)',
        },
        text: {
          main: 'rgb(var(--text-main) / <alpha-value>)',
          secondary: 'rgb(var(--text-secondary) / <alpha-value>)',
        },
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        error: 'rgb(var(--error) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        lg: '0.6rem',
        xl: '0.85rem',
      },
      boxShadow: {
        'cyber': '0 0 24px rgba(0, 0, 0, 0.35)',
        'cyber-cyan': '0 0 24px rgba(34, 211, 238, 0.16)',
        'glow-blue': '0 0 18px rgba(59, 130, 246, 0.28)',
        'glow-cyan': '0 0 18px rgba(34, 211, 238, 0.28)',
        'glow-amber': '0 0 18px rgba(245, 158, 11, 0.28)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scan': 'scan 2s linear infinite',
      },
      keyframes: {
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
    },
  },
  plugins: [],
}
