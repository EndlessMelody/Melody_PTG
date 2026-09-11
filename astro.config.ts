import react from '@astrojs/react';
import { publicOrigin } from './src/lib/site-url';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: publicOrigin(),
  integrations: [react()],
  output: 'static',
  devToolbar: {
    enabled: false,
  },
  image: {
    responsiveStyles: true,
  },
  vite: {
    build: {
      cssMinify: 'lightningcss',
      // Keep even small scripts external so the print page honors script-src 'self'.
      assetsInlineLimit: (file) => (file.endsWith('.js') ? false : undefined),
    },
  },
});
