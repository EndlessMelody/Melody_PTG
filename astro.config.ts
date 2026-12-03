import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { publicOrigin } from './src/lib/site-url';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: publicOrigin(),
  integrations: [
    react(),
    {
      name: 'melody-isolated-vite-cache',
      hooks: {
        'astro:config:setup': ({ command, updateConfig }) => {
          // Checking/building must not replace the running dev server's React runtime.
          updateConfig({ vite: { cacheDir: `.astro/vite-${command}` } });
        },
      },
    },
  ],
  output: 'server',
  adapter: vercel({ excludeFiles: ['.melody-local/**', 'artifacts/**', 'supabase/**'] }),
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
