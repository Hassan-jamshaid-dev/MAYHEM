/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    screens: {
      xs: '390px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        mayhem: {
          blue: '#0084FF',
          purple: '#8E2DE2',
          yellow: '#FFD200',
          green: '#2ECC71',
          red: '#FF3B3B',
          sky: '#5EC8FF',
          skyDeep: '#3BA8F5',
          navy: '#162A6B',
          coin: '#FFD700',
          magenta: '#E05ACF',
        },
      },
      fontFamily: {
        display: ['"Luckiest Guy"', '"Fredoka"', '"Nunito"', 'system-ui', 'sans-serif'],
        body: ['"Nunito"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        chunky: '0 7px 0 0 rgba(0,0,0,0.32)',
        'chunky-sm': '0 4px 0 0 rgba(0,0,0,0.28)',
        'chunky-pressed': '0 2px 0 0 rgba(0,0,0,0.32)',
        glow: '0 0 24px rgba(255,210,0,0.45)',
      },
      keyframes: {
        bob: {
          '0%, 100%': { transform: 'translateY(0) scaleY(1)' },
          '40%': { transform: 'translateY(-8px) scaleY(1.04)' },
          '55%': { transform: 'translateY(-2px) scaleY(0.96)' },
        },
        wiggle: {
          '0%, 100%': { transform: 'rotate(-4deg) translateY(0)' },
          '50%': { transform: 'rotate(5deg) translateY(-4px)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-14px) rotate(2deg)' },
        },
        squashJump: {
          '0%, 100%': { transform: 'translateY(0) scale(1, 1)' },
          '35%': { transform: 'translateY(-22px) scale(0.94, 1.08)' },
          '55%': { transform: 'translateY(-8px) scale(1.06, 0.92)' },
          '70%': { transform: 'translateY(-18px) scale(0.96, 1.05)' },
        },
        cheerBounce: {
          '0%, 100%': { transform: 'translateY(0) rotate(-2deg)' },
          '50%': { transform: 'translateY(-12px) rotate(4deg)' },
        },
        squatPulse: {
          '0%, 100%': { transform: 'translateY(0) scaleY(1)' },
          '50%': { transform: 'translateY(3px) scaleY(0.94)' },
        },
        crownFloat: {
          '0%, 100%': { transform: 'translate(-50%, 0) rotate(-4deg)' },
          '50%': { transform: 'translate(-50%, -6px) rotate(4deg)' },
        },
        platformPulse: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.015)' },
        },
        confettiFall: {
          '0%': {
            transform: 'translateY(-12vh) translateX(0) rotate(0deg)',
            opacity: '1',
          },
          '100%': {
            transform: 'translateY(112vh) translateX(var(--drift, 12px)) rotate(640deg)',
            opacity: '0.55',
          },
        },
        pulseGlow: {
          '0%, 100%': { filter: 'drop-shadow(0 0 6px rgba(255,210,0,0.55))' },
          '50%': { filter: 'drop-shadow(0 0 18px rgba(255,210,0,1))' },
        },
        cloudDrift: {
          '0%, 100%': { transform: 'translateX(0)' },
          '50%': { transform: 'translateX(18px)' },
        },
        cloudDriftSlow: {
          '0%, 100%': { transform: 'translateX(0)' },
          '50%': { transform: 'translateX(-14px)' },
        },
        panelIn: {
          '0%': { opacity: '0', transform: 'translateY(16px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        btnPop: {
          '0%': { transform: 'scale(0.92)' },
          '60%': { transform: 'scale(1.04)' },
          '100%': { transform: 'scale(1)' },
        },
      },
      animation: {
        bob: 'bob 1.55s ease-in-out infinite',
        wiggle: 'wiggle 1.15s ease-in-out infinite',
        float: 'float 2.4s ease-in-out infinite',
        'squash-jump': 'squashJump 1.35s ease-in-out infinite',
        'cheer-bounce': 'cheerBounce 1.2s ease-in-out infinite',
        'squat-pulse': 'squatPulse 1.4s ease-in-out infinite',
        'crown-float': 'crownFloat 1.6s ease-in-out infinite',
        'platform-pulse': 'platformPulse 2.8s ease-in-out infinite',
        confetti: 'confettiFall linear infinite',
        'pulse-glow': 'pulseGlow 1.8s ease-in-out infinite',
        'cloud-drift': 'cloudDrift 9s ease-in-out infinite',
        'cloud-drift-slow': 'cloudDriftSlow 12s ease-in-out infinite',
        'panel-in': 'panelIn 0.45s cubic-bezier(0.22, 1.2, 0.36, 1) both',
        'btn-pop': 'btnPop 0.35s cubic-bezier(0.22, 1.4, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
