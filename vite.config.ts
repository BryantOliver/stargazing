import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The browser itself enforces the privacy promise: the page can contact these hosts and no others.
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "base-uri 'none'",
  "form-action 'none'",
  'connect-src https://api.open-meteo.com https://ensemble-api.open-meteo.com https://air-quality-api.open-meteo.com ' +
    'https://geocoding-api.open-meteo.com https://services.swpc.noaa.gov https://celestrak.org',
].join('; ');

export default defineConfig({
  // A relative base lets the same build run locally and under a GitHub Pages sub-path.
  base: './',
  plugins: [
    react(),
    {
      // satellite.js re-exports threaded WebAssembly builds that cannot be bundled here and are never used.
      name: 'satellite-without-wasm',
      enforce: 'pre',
      load: (id) => (id.replaceAll('\\', '/').includes('satellite.js/dist/wasm/index.js') ? 'export {};' : null),
    },
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' },
      ],
    },
  ],
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx'], pool: 'threads' },
});
