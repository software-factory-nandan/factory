import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Only our own files, and only GitHub's API. Not in development, where Vite injects its own scripts.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src https://api.github.com; base-uri 'none'; form-action 'none'";

export default defineConfig({
  base: './',
  plugins: [
    react(),
    { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
  ],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
