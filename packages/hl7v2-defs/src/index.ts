import type { VersionDefinitions } from './types.js';

export type * from './types.js';

/**
 * Each version is a separate chunk. They are bundled static assets (served from our own
 * origin and precached by the service worker), never fetched from third parties.
 */
const loaders: Record<string, () => Promise<{ default: unknown }>> = {
  '2.5.1': () => import('../data/v2.5.1.json'),
};

export const AVAILABLE_VERSIONS: readonly string[] = Object.keys(loaders);

const cache = new Map<string, Promise<VersionDefinitions>>();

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

/** Load every available version, so no request is needed once a message is pasted. */
export function preloadAllDefinitions(): Promise<VersionDefinitions[]> {
  return Promise.all(AVAILABLE_VERSIONS.map(loadDefinitions));
}
