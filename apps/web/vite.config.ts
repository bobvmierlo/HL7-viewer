import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

const sha256 = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

/**
 * Offline single-file build: one HTML file that works from disk (file://) or an intranet share.
 * Without HTTP headers the CSP goes into a <meta> tag, with hashes of the inline script and
 * style, and no network access at all (connect-src 'none').
 */
function offlineHtml(): Plugin {
  const icon = readFileSync(new URL('./public/icon.svg', import.meta.url), 'utf8');
  return {
    name: 'hl7viewer-offline-html',
    enforce: 'post',
    // Runs on the written file, after vite-plugin-singlefile has inlined script and stylesheet.
    writeBundle(options) {
      const dir = options.dir ?? 'dist-offline';
      let html = readFileSync(join(dir, 'index.html'), 'utf8');
      const iconUri = `data:image/svg+xml,${encodeURIComponent(icon)}`;
      html = html.replace(/href="[^"]*icon\.svg"/, `href="${iconUri}"`);
      // The bundle itself contains the text "<script>", so only the tags Vite emits are matched;
      // inside the bundle a closing script tag is always escaped.
      const scripts = [...html.matchAll(/<script type="module"[^>]*>([\s\S]*?)<\/script>/g)];
      const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
      if (scripts.length !== 1 || styles.length !== 1) {
        throw new Error(
          `offline build: expected 1 script and 1 style, got ${scripts.length}/${styles.length}`,
        );
      }
      const csp = [
        "default-src 'none'",
        `script-src ${sha256(scripts[0]![1]!)}`,
        `style-src ${sha256(styles[0]![1]!)}`,
        'img-src data: blob:',
        "connect-src 'none'",
        'frame-src blob:',
        "form-action 'none'",
        "base-uri 'none'",
        "object-src 'none'",
        "require-trusted-types-for 'script'",
        "trusted-types 'none'",
      ].join('; ');
      html = html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
      writeFileSync(join(dir, 'hl7-viewer-offline.html'), html);
      rmSync(join(dir, 'index.html'));
    },
  };
}

export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __OFFLINE__: JSON.stringify(mode === 'offline'),
  },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'offline'
      ? [viteSingleFile({ removeViteModuleLoader: true }), offlineHtml()]
      : []),
    mode !== 'offline' &&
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
  build:
    mode === 'offline'
      ? {
          target: 'es2022',
          outDir: 'dist-offline',
          copyPublicDir: false,
          sourcemap: false,
          chunkSizeWarningLimit: 8192,
        }
      : {
          target: 'es2022',
          sourcemap: true,
          // Definition chunks are large by nature (one per HL7 version) and loaded once.
          chunkSizeWarningLimit: 1024,
        },
}));
