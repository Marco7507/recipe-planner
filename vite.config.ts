import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt', not 'autoUpdate': the auto-update client reloads the page
      // under the user's thumb (losing a half-typed item) and never raised the
      // banner. The page now shows "Nouvelle version disponible" and reloads
      // only when asked (§10).
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'Recipe Planner',
        short_name: 'Recettes',
        description: 'Carnet de recettes et liste de courses, hors ligne.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f7fcf9',
        theme_color: '#007f55',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // The app shell is precached; every screen must work in airplane mode
        // on first load after installation (§10).
        // The chef catalogue (§5.11) too: « Découvrir » must work offline.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}', 'catalog/*.json'],
        // Workbox skips files over 2 MiB by default; the catalogue is ~1 MB.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // A new worker takes over as soon as it is installed. Waiting for the
        // tap instead left phones on an old build: the pages already open run
        // the previous client, which never asks a waiting worker to take over,
        // and an installed PWA is rarely fully closed. The banner then offers
        // the reload (update-banner.tsx), so nothing reloads by itself.
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // The import proxy is the only network call the app makes, and it
            // must never be served stale. No business data goes through the
            // service worker — all of it lives in IndexedDB.
            urlPattern: ({ url }) => url.origin !== self.location.origin,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['tests/support/setup-indexeddb.ts', 'tests/support/setup-dom.ts'],
    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'tests/**/*.test.ts',
      // Component tests, which opt into a DOM with a per-file docblock.
      'tests/**/*.test.tsx',
    ],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
})
