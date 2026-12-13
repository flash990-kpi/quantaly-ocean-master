import type { Config } from 'tailwindcss';

export default {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
        body: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        headline: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
        lexend: ['var(--font-lexend)', 'system-ui', 'sans-serif'],
        atkinson: ['var(--font-atkinson)', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: '#000000',
        surface: {
          DEFAULT: '#0D0E10',
          raised: '#141518',
          subtle: '#050506',
        },
        line: {
          DEFAULT: '#222429',
          subtle: '#1E2026',
        },
        copper: {
          DEFAULT: '#FF6B2B',
          hover: '#FF7E45',
          muted: '#1A120E',
        },
        cerulean: {
          DEFAULT: '#FF6B2B',
          hover: '#FF7E45',
          muted: '#1A120E',
        },
        ice: {
          DEFAULT: '#38BDF8',
          muted: '#0B1D2A',
        },
        ledger: {
          DEFAULT: '#FF6B2B',
          muted: '#1A120E',
        },
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;