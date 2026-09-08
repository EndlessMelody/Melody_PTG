import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

export const melodyTheme = defineTheme({
  name: 'melody',
  extends: neutralTheme,
  color: {
    accent: ['#1668e8', '#48a5ff'],
    neutralStyle: 'cool',
    contrast: 'high',
  },
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: {
      family: 'Be Vietnam Pro',
      fallbacks: 'ui-sans-serif, system-ui, sans-serif',
    },
    heading: {
      family: 'Be Vietnam Pro',
      fallbacks: 'ui-sans-serif, system-ui, sans-serif',
      weight: 'bold',
    },
    code: {
      family: 'Be Vietnam Pro',
      fallbacks: 'ui-sans-serif, system-ui, sans-serif',
    },
  },
  radius: { base: 2, multiplier: 0 },
  motion: {
    fast: 150,
    medium: 420,
    ratio: 0.72,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  tokens: {
    '--color-background-body': ['#f4f8ff', '#05070a'],
    '--color-background-surface': ['#ffffff', '#0d1219'],
    '--color-background-muted': ['#e5edf8', '#111923'],
    '--color-text-primary': ['#07101c', '#f4f8ff'],
    '--color-text-secondary': ['#455568', '#9aaabc'],
    '--color-border': ['#9db1c9', '#263647'],
    '--color-accent': ['#1668e8', '#48a5ff'],
    '--color-on-accent': ['#ffffff', '#03101f'],
    '--focus-outline-color': ['#1668e8', '#79b8ff'],
  },
  components: {
    button: {
      base: {
        borderRadius: '0px',
        fontWeight: '700',
        letterSpacing: '0em',
        textTransform: 'none',
      },
    },
    collapsible: {
      base: { borderRadius: '0px' },
    },
    'segmented-control': {
      base: { borderRadius: '0px' },
    },
  },
});
