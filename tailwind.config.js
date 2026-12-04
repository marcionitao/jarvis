/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
    './src/app/**/*.{js,jsx,ts,tsx}',
    './src/components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  // Dark mode controlado pela app (colorScheme.set no ThemeProvider),
  // não apenas pelo tema do sistema.
  darkMode: 'class',
  theme: {
    extend: {
      // Tokens de tema -> variáveis CSS definidas em global.css (:root / .dark:root).
      // Permitem que as classes Tailwind sigam o tema light/dark da app.
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--color-secondary) / <alpha-value>)',
        },
        background: {
          DEFAULT: 'rgb(var(--color-background) / <alpha-value>)',
          alt: 'rgb(var(--color-background-alt) / <alpha-value>)',
        },
        foreground: {
          DEFAULT: 'rgb(var(--color-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--color-muted) / <alpha-value>)',
          foreground: 'rgb(var(--color-muted-foreground) / <alpha-value>)',
        },
        border: {
          DEFAULT: 'rgb(var(--color-border) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--color-destructive) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--color-success) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--color-warning) / <alpha-value>)',
        },
        card: {
          DEFAULT: 'rgb(var(--color-card) / <alpha-value>)',
          foreground: 'rgb(var(--color-card-foreground) / <alpha-value>)',
        },
        input: {
          DEFAULT: 'rgb(var(--color-input) / <alpha-value>)',
        },
        inputBorder: 'rgb(var(--color-input-border) / <alpha-value>)',
        ring: 'rgb(var(--color-ring) / <alpha-value>)',
        // Cores estáticas (não mudam com o tema)
        'date-today': '#2f9d23',
        'date-tomorrow': '#9d6023',
        'date-weekend': '#233d9d',
        'date-other': '#54239d',
        'project-1': '#0079bf',
        'project-2': '#d29034',
        'project-3': '#519839',
        'project-4': '#b04632',
        'project-5': '#89609e',
        'project-6': '#cd5a91',
        'project-7': '#4bbf6b',
        'project-8': '#00aecc',
        'project-9': '#838c91',
      },
    },
  },
  plugins: [],
};
