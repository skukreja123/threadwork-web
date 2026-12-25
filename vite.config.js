import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
// the site's own address, for link previews (they need full addresses); set VITE_SITE_URL for your own domain
const siteUrl = (mode) =>
  (loadEnv(mode, process.cwd()).VITE_SITE_URL || 'https://threadwork-web.vercel.app').replace(
    /\/+$/,
    ''
  );
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: 'site-url',
      transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl(mode)),
    },
  ],
  // @/ means src/: import { api } from '@/api/client' works the same from any folder
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173 },
  build: {
    rollupOptions: {
      // three.js changes rarely: its own file stays cached in the browser when the site's code changes
      output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) },
    },
  },
}));
