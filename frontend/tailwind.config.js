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
        // Premium dark palette - hex values match the CSS custom properties
        // defined in src/index.css (:root and .dark blocks).
        background: '#080B16',
        sidebar: '#0e121a',
        'sidebar-bg': '#0e121a',
        card: '#181E2F',
        'card-hover': '#212A3C',
        secondary: '#101629',
        border: '#1E293B',
        primary: {
          blue: '#3867FF',
          cyan: '#00D9FF',
          purple: '#8B5CF6',
        },
        text: {
          main: '#F8FAFC',
          secondary: '#94A3B8',
          muted: '#64748B',
        },
        'muted-fg': '#94A3B8',
        success: '#22C55E',
        warning: '#F59E0B',
        error: '#EF4444',
        danger: '#EF4444',
        info: '#64748B',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['Poppins', 'Georgia', 'serif'],
      },
      borderRadius: {
        lg: '0.6rem',
        xl: '0.85rem',
        xs: '0.3rem',
      },
      boxShadow: {
        'cyber': '0 4px 20px rgba(0, 0, 0, 0.45)',
        'cyber-cyan': '0 0 24px rgba(0, 217, 255, 0.18)',
        'cyber-cyan-strong': '0 0 36px rgba(0, 217, 255, 0.32)',
        'glow-blue': '0 0 20px rgba(56, 103, 255, 0.35)',
        'glow-cyan': '0 0 20px rgba(0, 217, 255, 0.30)',
        'glow-purple': '0 0 20px rgba(139, 92, 246, 0.30)',
        'glow-amber': '0 0 20px rgba(245, 158, 11, 0.28)',
        'inset-glow': 'inset 0 0 20px rgba(0, 217, 255, 0.08)',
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
          background: 'linear-gradient(135deg, #080B16 0%, #101629 100%)',
        },
        '.cyber-hero': {
          background: 'linear-gradient(180deg, #080B16, #101629)',
        },
        '.btn-primary': {
          background: 'linear-gradient(135deg, #3867FF, #00D9FF)',
          color: '#080B16',
          '&:hover': {
            background: 'linear-gradient(135deg, #00D9FF, #3867FF)',
            boxShadow: '0 0 24px rgba(0, 217, 255, 0.4)',
          },
        },
        '.btn-secondary': {
          background: 'rgba(139, 92, 246, 0.15)',
          color: '#8B5CF6',
          border: '1px solid rgba(139, 92, 246, 0.3)',
          '&:hover': {
            background: 'rgba(139, 92, 246, 0.25)',
            borderColor: '#8B5CF6',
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
            background: 'linear-gradient(90deg, #3867FF, #00D9FF)',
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