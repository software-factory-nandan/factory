import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page runs only its own files and talks only to GitHub's API and the factory's own function, so a token in it can go nowhere else. Not in
// development, where Vite adds scripts of its own.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src https://api.github.com https://factory-webhook.devadula-nandan.workers.dev; base-uri 'none'; form-action 'none'";

export default defineConfig({
  base: './',
  // A fixed port: GitHub sends a sign-in back only to an address that the App factory-sign-in lists.
  server: { port: 4327, strictPort: true },
  plugins: [
    react(),
    { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
  ],
  resolve: {
    // Carbon's font faces point at '~@ibm/plex/…' (webpack's package prefix); without this IBM Plex never loads.
    alias: [{ find: /^~@ibm\/plex/, replacement: fileURLToPath(new URL('./node_modules/@ibm/plex', import.meta.url)) }],
  },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  css: { preprocessorOptions: { scss: { quietDeps: true, silenceDeprecations: ['mixed-decls', 'import', 'global-builtin'] } } },
});
