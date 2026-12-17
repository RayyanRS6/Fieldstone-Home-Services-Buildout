import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Preloads the Geist latin subset with the entry, so a cold load paints its first text in Geist instead of a
 * system font that Geist then replaces (a visible swap and a reflow — CLS 0.2 on the launcher's hero with
 * reduced motion). Build only: the dev server serves the fonts from node_modules.
 */
function preloadGeistLatin(): Plugin {
  let base = '/'
  let warn = (message: string): void => console.warn(message)
  return {
    name: 'preload-geist-latin',
    apply: 'build',
    configResolved(config) {
      base = config.base
      warn = (message) => config.logger.warn(message)
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const font = Object.keys(ctx.bundle ?? {}).find((file) => /(^|\/)geist-latin-wght-normal-[\w-]+\.woff2$/.test(file))
        if (!font) {
          // A changed font import (src/index.css) would otherwise lose the preload silently.
          warn('preload-geist-latin: no geist-latin-wght-normal-*.woff2 in the build — the Geist preload is missing')
          return []
        }
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', href: `${base}${font}`, as: 'font', type: 'font/woff2', crossorigin: true },
            // After the charset and viewport; the preload scanner still finds it with the entry.
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

/** Libraries every surface's screens share (Base UI and its positioning, icons, dates, class helpers). */
const KIT_LIBS =
  /\/node_modules\/(@base-ui|@floating-ui|tabbable|date-fns|@date-fns|lucide-react|tailwind-merge|clsx|class-variance-authority|use-sync-external-store|zustand|@daypicker|react-day-picker)\//
/** Our own shared building blocks. The lazy layouts and the inbox composer stay out. */
const KIT_SRC = /\/src\/(components\/(ui|shared|shell)\/|lib\/|hooks\/)/
const KIT_EXCLUDED = /(-layout\.tsx|composer)/

/** A module of the shared kit chunk (only those used by at least two lazy pages are captured). */
function isKitModule(id: string): boolean {
  const path = id.replaceAll('\\', '/')
  return KIT_LIBS.test(path) || (KIT_SRC.test(path) && !KIT_EXCLUDED.test(path))
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    preloadGeistLatin(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered by the app itself (src/app/service-worker.ts): after load, and not on the public estimator.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Fieldstone — Home services OS',
        short_name: 'Fieldstone',
        description:
          'Leads, estimates, scheduling, field teams and job costing in one place — powered by GoHighLevel.',
        lang: 'en-US',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        // The technician app is portrait-first but works sideways (and the office opens on tablets).
        orientation: 'any',
        scope: '/',
        // Installed on a phone, the app opens straight into the technician view.
        start_url: '/field',
        categories: ['business', 'productivity'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: "Today's schedule", short_name: 'Today', url: '/field' },
          { name: 'Pipeline', short_name: 'Pipeline', url: '/app/pipeline' },
          { name: 'Dashboard', short_name: 'Dashboard', url: '/app' },
        ],
      },
      workbox: {
        // Precache the app shell and every route chunk, so the technician app opens and navigates offline;
        // only the latin font subsets (the rest load on demand).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}', '**/*-latin-wght-normal-*.woff2'],
        // Any navigation without a network answer gets the app shell; the router takes it from there.
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // Take over the open page as soon as the precache is in, so a technician who loses signal in the
        // same visit keeps moving between screens (lazy chunks come from the cache).
        clientsClaim: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Left alone, the 50 lazy pages split their shared code into ~300 chunks (99 of them single icons): a
        // phone on 4G spent seconds on round trips. These groups keep a route to ~6–15 requests (measured with
        // .shots/qa-harden/cold.mjs: LCP −15–38 % on a throttled phone) and cache well across surfaces.
        codeSplitting: {
          groups: [
            // The entry's own needs (React, the router, toasts, tooltips) stay in the entry chunk.
            { name: 'boot', tags: ['$initial'], priority: 50 },
            // Store, demo-data generator and industry modules: every surface reads them.
            { name: 'data', test: /[\\/]src[\\/](store|data)[\\/]/, priority: 45 },
            { name: 'motion', test: /[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/, priority: 40 },
            // The UI kit shared by the pages. recharts, dnd-kit and the chat composer stay in their own chunks.
            { name: 'kit', test: isKitModule, minShareCount: 2, priority: 30 },
          ],
        },
      },
    },
  },
  // Fixed ports (5173 is often taken by other projects on this machine).
  server: {
    port: 5183,
    strictPort: true,
  },
  preview: {
    port: 4183,
    strictPort: true,
  },
})
