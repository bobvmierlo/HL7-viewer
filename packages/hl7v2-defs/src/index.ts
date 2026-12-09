import type { Tables, VersionDefinitions } from './types.js';

export type * from './types.js';
export * from './lookup.js';

/**
 * Each version is a separate chunk. They are static assets from our own origin, precached by the
 * service worker; never fetched from third parties.
 */
const loaders: Record<string, () => Promise<{ default: unknown }>> = {
  '2.1': () => import('../data/v2.1.json'),
  '2.2': () => import('../data/v2.2.json'),
  '2.3': () => import('../data/v2.3.json'),
  '2.3.1': () => import('../data/v2.3.1.json'),
  '2.4': () => import('../data/v2.4.json'),
  '2.5': () => import('../data/v2.5.json'),
  '2.5.1': () => import('../data/v2.5.1.json'),
  '2.6': () => import('../data/v2.6.json'),
  '2.7': () => import('../data/v2.7.json'),
  '2.7.1': () => import('../data/v2.7.1.json'),
  '2.8': () => import('../data/v2.8.json'),
  '2.8.1': () => import('../data/v2.8.1.json'),
  '2.8.2': () => import('../data/v2.8.2.json'),
  '2.9': () => import('../data/v2.9.json'),
};

export const AVAILABLE_VERSIONS: readonly string[] = Object.keys(loaders);
export const DEFAULT_VERSION = '2.5.1';

const cache = new Map<string, Promise<VersionDefinitions>>();
let tablesPromise: Promise<Tables> | undefined;

export function loadDefinitions(version: string): Promise<VersionDefinitions> {
  const loader = loaders[version];
  if (!loader) return Promise.reject(new Error(`No definitions for HL7 v${version}`));
  let p = cache.get(version);
  if (!p) {
    p = loader().then((m) => m.default as VersionDefinitions);
    cache.set(version, p);
  }
  return p;
}

export function loadTables(): Promise<Tables> {
  tablesPromise ??= import('../data/tables.json').then((m) => m.default as Tables);
  return tablesPromise;
}

export interface Reference {
  versions: Map<string, VersionDefinitions>;
  tables: Tables;
}

/** Load every version and the tables, so no request is needed once a message is pasted. */
export async function preloadAll(): Promise<Reference> {
  const [all, tables] = await Promise.all([
    Promise.all(AVAILABLE_VERSIONS.map(loadDefinitions)),
    loadTables(),
  ]);
  return { versions: new Map(all.map((d) => [d.version, d])), tables };
}

/**
 * Pick the definitions for a version from MSH-12. Unknown versions fall back to the newest
 * version with the same major.minor (`2.5.2` → `2.5.1`), then to the nearest lower version,
 * then to the default.
 */
export function resolveVersion(requested: string): { version: string; exact: boolean } {
  const want = requested.trim();
  if (AVAILABLE_VERSIONS.includes(want)) return { version: want, exact: true };
  const mm = /^(\d+)\.(\d+)/.exec(want);
  if (mm) {
    const prefix = `${mm[1]}.${mm[2]}`;
    const same = AVAILABLE_VERSIONS.filter((v) => v === prefix || v.startsWith(prefix + '.'));
    if (same.length) return { version: same[same.length - 1]!, exact: false };
    const lower = AVAILABLE_VERSIONS.filter((v) => compareVersions(v, want) < 0);
    if (lower.length) return { version: lower[lower.length - 1]!, exact: false };
  }
  return { version: DEFAULT_VERSION, exact: false };
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
