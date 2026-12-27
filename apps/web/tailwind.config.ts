import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#12365A',
        secondary: '#245B8A',
        background: '#F5F7FA',
        surface: '#FFFFFF',
        foreground: '#172B3D',
        muted: '#64748B',
        border: '#E2E8F0',
        success: '#15803D',
        warning: '#B45309',
        danger: '#B91C1C',
      },
    },
  },
  plugins: [],
};

export default config;
