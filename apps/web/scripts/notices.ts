import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import type { Plugin } from 'vite';

/** The placeholder in src/notices.ts that becomes the full text at build time. */
export const NOTICES_PLACEHOLDER = '__HL7VIEWER_THIRD_PARTY_NOTICES__';

interface Pkg {
  name: string;
  version: string;
  license: string;
  text: string;
}

function readPackage(dir: string): Pkg | undefined {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) return undefined;
  const json = JSON.parse(readFileSync(file, 'utf8')) as {
    name?: string;
    version?: string;
    license?: string | { type?: string };
  };
  if (!json.name) return undefined;
  const licenseFile = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  const license = typeof json.license === 'string' ? json.license : (json.license?.type ?? '');
  const text = licenseFile ? readFileSync(join(dir, licenseFile), 'utf8').trim() : '';
  if (!text) throw new Error(`notices: ${json.name} has no licence file`);
  return { name: json.name, version: json.version ?? '', license, text };
}

/** `…/node_modules/@scope/name/dist/x.js` → `…/node_modules/@scope/name`. */
function packageDir(id: string): string | undefined {
  const marker = `${sep}node_modules${sep}`;
  const at = id.lastIndexOf(marker);
  if (at < 0) return undefined;
  const rest = id.slice(at + marker.length).split(sep);
  const parts = rest[0]!.startsWith('@') ? rest.slice(0, 2) : rest.slice(0, 1);
  return id.slice(0, at + marker.length) + parts.join(sep);
}

/**
 * Third-party notices: THIRD_PARTY.md (the data sources) followed by the name, version and licence
 * text of every npm package that ends up in the bundle, plus the Workbox runtime in sw.js (web
 * build). The text replaces the placeholder in the notices chunk, so the app can show it (also in
 * the offline file); the web build also writes it to licenses.txt.
 */
export function notices({ root, serviceWorker }: { root: string; serviceWorker: boolean }): Plugin {
  return {
    name: 'hl7viewer-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const dirs = new Set<string>();
      let vite = false;
      for (const out of Object.values(bundle)) {
        if (out.type !== 'chunk') continue;
        for (const id of out.moduleIds) {
          // Vite's own helpers (module preload) are virtual modules: credit Vite itself.
          if (id.startsWith('\0vite/')) vite = true;
          const dir = packageDir(id.replace(/^\0/, '').split('?')[0]!);
          if (dir) dirs.add(dir);
        }
      }
      if (vite) {
        dirs.add(dirname(createRequire(join(root, 'package.json')).resolve('vite/package.json')));
      }
      if (serviceWorker) {
        const require = createRequire(join(root, 'package.json'));
        const pwa = dirname(require.resolve('vite-plugin-pwa/package.json'));
        const fromPwa = createRequire(join(pwa, 'package.json'));
        const build = dirname(fromPwa.resolve('workbox-build/package.json'));
        const fromBuild = createRequire(join(build, 'package.json'));
        for (const name of ['workbox-core', 'workbox-precaching', 'workbox-routing']) {
          dirs.add(dirname(fromBuild.resolve(`${name}/package.json`)));
        }
      }
      const byName = new Map<string, Pkg>();
      for (const dir of dirs) {
        const pkg = readPackage(dir);
        if (pkg && !pkg.name.startsWith('@hl7-viewer/')) byName.set(pkg.name, pkg);
      }
      const packages = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
      const header = readFileSync(join(root, '../../THIRD_PARTY.md'), 'utf8').trim();
      const text = [
        header,
        '## Software in this build',
        packages.map((p) => `- ${p.name} ${p.version} (${p.license})`).join('\n'),
        ...packages.map((p) => `### ${p.name} ${p.version}\n\n${p.text}`),
      ].join('\n\n');

      let replaced = 0;
      for (const out of Object.values(bundle)) {
        if (out.type !== 'chunk' || !out.code.includes(NOTICES_PLACEHOLDER)) continue;
        out.code = out.code.replace(new RegExp(`(["'\`])${NOTICES_PLACEHOLDER}\\1`), () =>
          JSON.stringify(text),
        );
        replaced++;
      }
      if (replaced !== 1) throw new Error(`notices: placeholder found in ${replaced} chunks`);
      if (serviceWorker)
        this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: text + '\n' });
    },
  };
}
