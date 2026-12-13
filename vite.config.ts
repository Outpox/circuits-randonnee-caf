import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig } from 'vitest/config';
import solid from '@solidjs/vite-plugin';

// Sub-path on GitHub Pages ("/<repo>/") until the site gets its own domain.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    // SSR start mode: `vite build` emits dist/server (a request handler) and
    // dist/client. scripts/prerender.ts then renders every route to static HTML.
    solid({ start: true, ssr: true, extensions: ['.jsx', '.tsx'], diagnostics: true }),
    fileRoutes({ types: true }),
  ],
  // .ts.net: lets `tailscale serve` proxy the dev server to the tailnet.
  server: { port: 3000, allowedHosts: ['.ts.net'] },
  build: { target: 'esnext', assetsInlineLimit: 0 },
  test: {
    environment: 'node',
    include: ['scripts/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
