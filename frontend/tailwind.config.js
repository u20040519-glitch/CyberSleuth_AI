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
        // Premium palette backed by CSS variables (src/index.css) so the
        // dark/light theme switch (html.light) re-tints every utility at
        // runtime. Dark values live in :root/.dark, light values in .light.
        // Opacity modifiers (bg-card/60) keep working via <alpha-value>.
        background: 'rgb(var(--c-background) / <alpha-value>)',
        sidebar: 'rgb(var(--c-sidebar) / <alpha-value>)',
        'sidebar-bg': 'rgb(var(--c-sidebar) / <alpha-value>)',
        card: 'rgb(var(--c-card) / <alpha-value>)',
        'card-hover': 'rgb(var(--c-card-hover) / <alpha-value>)',
        secondary: 'rgb(var(--c-secondary) / <alpha-value>)',
        // Default border alpha (0.10 dark / 0.14 light) scales with the modifier.
        border: 'rgb(var(--c-border) / calc(<alpha-value> * var(--c-border-a, 0.1)))',
        primary: {
          blue: 'rgb(var(--c-primary-blue) / <alpha-value>)',
          cyan: 'rgb(var(--c-primary-cyan) / <alpha-value>)',
          purple: 'rgb(var(--c-primary-purple) / <alpha-value>)',
        },
        text: {
          main: 'rgb(var(--c-text-main) / <alpha-value>)',
          secondary: 'rgb(var(--c-text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--c-text-muted) / <alpha-value>)',
        },
        'muted-fg': 'rgb(var(--c-muted-fg) / <alpha-value>)',
        success: 'rgb(var(--c-success) / <alpha-value>)',
        warning: 'rgb(var(--c-warning) / <alpha-value>)',
        error: 'rgb(var(--c-error) / <alpha-value>)',
        danger: 'rgb(var(--c-error) / <alpha-value>)',
        info: 'rgb(var(--c-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['Syne', 'Inter', 'Georgia', 'serif'],
        // Kept for any legacy `font-display` usage referring to the old stack.
        poppins: ['Poppins', 'Inter', 'sans-serif'],
      },
      borderRadius: {
        lg: '0.6rem',
        xl: '0.85rem',
        xs: '0.3rem',
      },
      boxShadow: {
        'cyber': '0 4px 20px rgba(0, 0, 0, 0.45)',
        'cyber-cyan': '0 0 24px rgba(225, 75, 255, 0.18)',
        'cyber-cyan-strong': '0 0 36px rgba(225, 75, 255, 0.32)',
        'glow-blue': '0 0 20px rgba(71, 123, 255, 0.35)',
        'glow-cyan': '0 0 20px rgba(225, 75, 255, 0.30)',
        'glow-purple': '0 0 20px rgba(255, 92, 168, 0.30)',
        'glow-amber': '0 0 20px rgba(245, 158, 11, 0.28)',
        'inset-glow': 'inset 0 0 20px rgba(225, 75, 255, 0.08)',
        'card-shadow': '0 4px 20px rgba(0, 0, 0, 0.4)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scan-line': 'scan 3s linear infinite',
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'hover-lift': 'hoverLift 0.2s ease-out',
      },
      keyframes: {
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
        fadeIn: {
          '0%': { opacity: 0, transform: 'translateY(10px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        slideUp: {
          '0%': { opacity: 0, transform: 'translateY(20px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        hoverLift: {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(-2px)' },
        },
      },
    },
  },
  plugins: [
    function ({ addUtilities, addComponents, theme }) {
      // Add custom glassmorphism utility
      addComponents({
        '.glass-card': {
          background: 'var(--background, rgba(8, 11, 22, 0.6))',
          backdropFilter: 'blur(12px)',
          '-webkit-backdrop-filter': 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '0.6rem',
        },
        '.glass-panel': {
          background: 'rgba(16, 22, 41, 0.7)',
          backdropFilter: 'blur(8px)',
          '-webkit-backdrop-filter': 'blur(8px)',
          border: '1px solid rgba(255, 255, 255, 0.05)',
          borderRadius: '0.6rem',
        },
        '.gradient-bg': {
          background: 'linear-gradient(135deg, #080B14 0%, #101626 100%)',
        },
        '.cyber-hero': {
          background: 'linear-gradient(180deg, #080B14, #101626)',
        },
        '.btn-primary': {
          background: 'linear-gradient(135deg, #A855F7, #E14BFF)',
          color: '#080B14',
          '&:hover': {
            background: 'linear-gradient(135deg, #E14BFF, #A855F7)',
            boxShadow: '0 0 24px rgba(225, 75, 255, 0.4)',
          },
        },
        '.btn-secondary': {
          background: 'rgba(255, 92, 168, 0.15)',
          color: '#FF5CA8',
          border: '1px solid rgba(255, 92, 168, 0.3)',
          '&:hover': {
            background: 'rgba(255, 92, 168, 0.25)',
            borderColor: '#FF5CA8',
          },
        },
        '.nav-link': {
          position: 'relative',
          '&::after': {
            content: '""',
            position: 'absolute',
            bottom: '0',
            left: '0',
            width: '0',
            height: '2px',
            background: 'linear-gradient(90deg, #A855F7, #E14BFF)',
            transition: 'width 0.3s ease',
          },
          '&:hover::after': {
            width: '100%',
          },
        },
        '.badge': {
          fontSize: '0.7rem',
          fontWeight: '500',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        },
        '.card-hover': {
          transition: 'all 0.2s ease',
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: '0 8px 25px rgba(0, 0, 0, 0.3)',
          },
        },
      })
    },
  ],
}