import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Files in `public/` the app needs offline; the build adds its own files to the list. */
const PUBLIC_FILES = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

/**
 * Writes `sw.js` into the build: the template in `pwa/sw.js` with this release's file list and a
 * version taken from the content of everything the worker saves — the page, the public files and the
 * template included — so a change to any of them, even an icon or a meta tag alone, is a new release.
 */
function serviceWorker(): Plugin {
  return {
    name: 'finans-defterim-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle)
        .filter((file) => !file.endsWith('.map') && file !== 'index.html')
        .map((file) => `/${file}`)
        .sort();
      const files = [...PUBLIC_FILES, ...built];
      const template = readFileSync(new URL('./pwa/sw.js', import.meta.url), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        if (!item || name.endsWith('.map')) continue;
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const file of PUBLIC_FILES) {
        hash.update(file).update(readFileSync(new URL(`./public${file}`, import.meta.url)));
      }
      const version = hash.digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace("'__FD_VERSION__'", JSON.stringify(version))
          .replace('__FD_FILES__', JSON.stringify(files)),
      });
    },
  };
}

/** `npm run dev:api`: the server on this machine, under the app's own address. */
const proxy = { '/api': 'http://localhost:5182' };

export default defineConfig({
  server: { proxy },
  preview: { proxy },
  plugins: [react(), tailwindcss(), serviceWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
    css: false,
  },
});
