import {
  BUILT_IN_PROFILES,
  parseProfile,
  type Localized,
  type Profile,
} from '@hl7-viewer/hl7v2-profiles';

const ACTIVE_KEY = 'hl7viewer.profiles.active';
const OWN_KEY = 'hl7viewer.profiles.own';

/** Active by default: the Dutch base profile; IHE PAM and own profiles are opt-in. */
export const DEFAULT_ACTIVE = ['nl-base'];

export function localized(value: Localized | undefined, lang: string): string {
  if (value === undefined) return '';
  return typeof value === 'string'
    ? value
    : (value[lang] ?? value['en'] ?? Object.values(value)[0] ?? '');
}

/**
 * Own profiles live only in this browser (localStorage), as the JSON the user imported. Nothing
 * is stored until a profile is imported; removing the last one removes the key.
 */
export function loadOwnProfiles(): Profile[] {
  try {
    const list = JSON.parse(localStorage.getItem(OWN_KEY) ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((text) => {
      try {
        return [parseProfile(String(text))];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export function saveOwnProfiles(profiles: Profile[]): void {
  if (profiles.length === 0) localStorage.removeItem(OWN_KEY);
  else localStorage.setItem(OWN_KEY, JSON.stringify(profiles.map((p) => JSON.stringify(p))));
}

export function loadActive(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? 'null') as unknown;
    return Array.isArray(list) ? list.map(String) : DEFAULT_ACTIVE;
  } catch {
    return DEFAULT_ACTIVE;
  }
}

export function saveActive(ids: string[]): void {
  const same =
    ids.length === DEFAULT_ACTIVE.length && ids.every((id, i) => id === DEFAULT_ACTIVE[i]);
  if (same) localStorage.removeItem(ACTIVE_KEY);
  else localStorage.setItem(ACTIVE_KEY, JSON.stringify(ids));
}

/** Back to the default choice; own profiles stay available. */
export const resetActive = () => localStorage.removeItem(ACTIVE_KEY);

/** Built-in profiles first, then own ones; an own profile cannot take a built-in id. */
export function allProfiles(own: Profile[]): Profile[] {
  const builtIn = new Set(BUILT_IN_PROFILES.map((p) => p.id));
  return [...BUILT_IN_PROFILES, ...own.filter((p) => !builtIn.has(p.id))];
}

export const isBuiltIn = (id: string) => BUILT_IN_PROFILES.some((p) => p.id === id);
