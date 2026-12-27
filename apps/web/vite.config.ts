import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { notices } from './scripts/notices.ts';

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
      // A browser reads a NUL character as another one, and then the hash of the script below does
      // not match. Libraries have it in strings, where the escape means the same.
      html = html.replaceAll('\0', '\\x00');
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
      writeFileSync(join(dir, 'interop-viewer-offline.html'), html);
      rmSync(join(dir, 'index.html'));
    },
  };
}

/**
 * The policy of public/_headers also in the page itself: a copy on an intranet may be on a server that
 * does not know that file. Without what only works as a header, and without `upgrade-insecure-requests`,
 * which would break a copy that is served over http.
 */
function metaCsp(): Plugin {
  const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8');
  const csp = /Content-Security-Policy: (.*)/.exec(headers)![1]!;
  const content = csp
    .split('; ')
    .filter((d) => !/^(frame-ancestors|upgrade-insecure-requests)/.test(d))
    .join('; ');
  return {
    name: 'hl7viewer-meta-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${content}" />`,
        ),
    },
  };
}

/**
 * Writes a static HTML page per URL (home, reference overview, every message, segment, datatype
 * and table, in Dutch and English) plus sitemap.xml, from the built index.html. Search engines
 * and visitors without JavaScript read those; the app bundle on each page then takes over.
 * Runs in writeBundle, so before vite-plugin-pwa builds the service worker in closeBundle: only
 * index.html is precached (globIgnores below), the other pages fall back to it offline.
 */
function prerender(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'hl7viewer-prerender',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle: {
      sequential: true,
      async handler() {
        // src/prerender.ts imports the workspace packages as TypeScript: load it through Vite.
        const server = await createServer({
          root,
          configFile: false,
          logLevel: 'error',
          appType: 'custom',
          server: { middlewareMode: true, hmr: false, ws: false },
        });
        try {
          const mod = (await server.ssrLoadModule('/src/prerender.ts')) as {
            generate: (template: string, appVersion: string) => Promise<Map<string, string>>;
          };
          const template = readFileSync(join(outDir, 'index.html'), 'utf8');
          const files = await mod.generate(template, pkg.version);
          for (const [file, content] of files) {
            const path = join(outDir, file);
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, content);
          }
          this.info(`prerendered ${files.size} files`);
        } finally {
          await server.close();
        }
      },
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
    notices({
      root: fileURLToPath(new URL('.', import.meta.url)),
      serviceWorker: mode !== 'offline',
    }),
    ...(mode === 'offline'
      ? [viteSingleFile({ removeViteModuleLoader: true }), offlineHtml()]
      : []),
    mode !== 'offline' && metaCsp(),
    mode !== 'offline' && prerender(),
    mode !== 'offline' &&
      VitePWA({
        registerType: 'autoUpdate',
        // Registered in src/sw-register.ts through a Trusted Types policy (CSP).
        injectRegister: false,
        includeAssets: ['icon.svg'],
        manifest: {
          name: 'Interop Viewer',
          short_name: 'Interop Viewer',
          description:
            'HL7 v2, FHIR, CDA, EDIFACT en DICOM bekijken en controleren, volledig in je browser.',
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
          // The prerendered pages are for search engines; offline, every page is index.html.
          globIgnores: ['naslag.html', 'naslag/**', 'en/**', 'sitemap.xml'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: 'index.html',
          // Files, not pages: never answer these with the app.
          navigateFallbackDenylist: [
            /^\/(sitemap\.xml|robots\.txt|licenses\.txt|og-image\.png)$/,
            /^\/bezoekers(\?|$)/,
            /^\/\.well-known\//,
            // Cloudflare's own addresses: the login of Access returns through /cdn-cgi/access/.
            /^\/cdn-cgi\//,
          ],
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
