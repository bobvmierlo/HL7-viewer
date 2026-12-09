import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered in src/sw-register.ts through a Trusted Types policy (CSP).
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'HL7 Viewer',
        short_name: 'HL7 Viewer',
        description: 'HL7 v2 berichten ontleden en valideren, volledig in je browser.',
        lang: 'nl',
        theme_color: '#0f766e',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // Precache everything, including all definition chunks: after the first visit the app
        // works offline and never needs the network.
        globPatterns: ['**/*.{js,css,html,svg,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Bundle the Workbox runtime into sw.js: importScripts() would be blocked by the
        // Trusted Types policy (require-trusted-types-for 'script') that also applies to workers.
        inlineWorkboxRuntime: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: true,
    // Definition chunks are large by nature (one per HL7 version) and loaded once.
    chunkSizeWarningLimit: 1024,
  },
});
