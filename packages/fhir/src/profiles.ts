import type { Diagnostic, Severity } from '@hl7-viewer/core';
import type { FhirDefinitions, FixedValue, ProfileRule, SliceMatch } from './defs.js';
import { startOf, walk, type FhirNode } from './parse.js';

export interface ProfileCheck {
  /** As in `meta.profile`, without the version. */
  url: string;
  /** False when the rules of this profile are not included. */
  known: boolean;
}

/** Last part of the address, which is how people know a profile. */
export const shortProfile = (url: string): string => url.split('/').pop() || url;

const BASE = 'http://hl7.org/fhir/StructureDefinition/';

type Report = (code: string, severity: Severity, d: Omit<Diagnostic, 'severity' | 'code'>) => void;

/** Does the element hold at least this value? Order and extra content do not matter. */
function holds(n: FhirNode, value: FixedValue): boolean {
  if (typeof value !== 'object') return n.value === String(value);
  return Object.entries(value).every(([name, wanted]) => {
    const present = n.children.filter((c) => c.name === name);
    return (Array.isArray(wanted) ? wanted : [wanted]).every((w) =>
      present.some((c) => holds(c, w)),
    );
  });
}

/** `system|code` for a coding, otherwise the values in it. */
function valueText(value: FixedValue): string {
  if (typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return value.map(valueText).join(', ');
  return Object.values(value).map(valueText).join('|');
}

function matches(n: FhirNode, { path, value, types, exists }: SliceMatch): boolean {
  let at = [n];
  for (const name of path?.split('.') ?? []) {
    at = at.flatMap((x) => x.children.filter((c) => c.name === name));
  }
  if (exists !== undefined) return at.length > 0 === exists;
  if (types) return at.some((x) => types.includes(x.type));
  return value !== undefined && at.some((x) => holds(x, value));
}

/** Check every resource against the Dutch profiles it says it follows in `meta.profile`. */
export function checkProfiles(
  root: FhirNode,
  defs: FhirDefinitions,
  report: Report,
): ProfileCheck[] {
  const { profiles } = defs.nl;
  const found = new Map<string, ProfileCheck>();
  // Profiles build on each other, so the same thing can be wrong according to several.
  const reported = new Set<string>();

  const say = (
    code: string,
    message: string,
    source: string,
    params: Record<string, string | number>,
    spot: Pick<Diagnostic, 'path' | 'start' | 'end'>,
  ) => {
    const key = JSON.stringify([message, spot.path, params]);
    if (reported.has(key)) return;
    reported.add(key);
    report(code, 'error', { message: `fhir.profile.${message}`, params, source, ...spot });
  };

  const checkCount = (
    list: FhirNode[],
    rule: ProfileRule,
    name: string,
    parent: FhirNode,
    source: string,
  ) => {
    const { min = 0, max } = rule;
    // A required slice that is missing says it more precisely.
    const precise = Object.values(rule.slices ?? {}).some((s) => s.min) && !list.length;
    if (list.length < min && !precise) {
      const params = { name, count: list.length, min };
      say('FHIR-NL-002', list.length ? 'tooFew' : 'missing', source, params, startOf(parent));
    }
    if (max !== undefined && list.length > max) {
      const n = list[max]!;
      const params = { name, count: list.length, max };
      say('FHIR-NL-003', max ? 'tooMany' : 'notAllowed', source, params, startOf(n));
    }
  };

  const check = (n: FhirNode, rule: ProfileRule, source: string) => {
    if (rule.types && n.type && !rule.types.includes(n.type)) {
      const params = { name: n.name, types: rule.types.join(', ') };
      say('FHIR-NL-004', 'type', source, params, startOf(n));
      return;
    }
    if (rule.value !== undefined && !holds(n, rule.value)) {
      const params = { name: n.name, value: valueText(rule.value) };
      const spot = { path: n.path, start: n.valueStart ?? n.start, end: n.valueEnd ?? n.end };
      say('FHIR-NL-005', 'value', source, params, n.value === undefined ? startOf(n) : spot);
    }
    for (const [name, childRule] of Object.entries(rule.children ?? {})) {
      const list = n.children.filter((c) => (c.def?.name ?? c.name) === name);
      const label = name.replace('[x]', '');
      checkCount(list, childRule, label, n, source);
      for (const c of list) check(c, childRule, source);
      for (const [slice, sliceRule] of Object.entries(childRule.slices ?? {})) {
        const part = list.filter((c) => sliceRule.match.every((m) => matches(c, m)));
        checkCount(part, sliceRule, `${label} (${slice})`, n, source);
        for (const c of part) check(c, sliceRule, source);
      }
    }
    const profile = rule.profile ? profiles[rule.profile] : undefined;
    if (profile) check(n, profile, shortProfile(rule.profile!));
  };

  for (const n of walk(root)) {
    if (!n.resource) continue;
    const meta = n.children.find((c) => c.name === 'meta');
    for (const p of meta?.children ?? []) {
      if (p.name !== 'profile' || !p.value) continue;
      const url = p.value.split('|')[0]!;
      // The resource of the standard itself: already checked.
      if (url === BASE + n.type) continue;
      const profile = Object.hasOwn(profiles, url) ? profiles[url] : undefined;
      const source = shortProfile(url);
      const spot = { path: p.path, start: p.valueStart ?? p.start, end: p.valueEnd ?? p.end };
      if (!found.has(url)) {
        found.set(url, { url, known: !!profile });
        if (!profile) {
          report('FHIR-NL-006', 'info', {
            message: 'fhir.profile.unknown',
            params: { profile: source },
            ...spot,
          });
        }
      }
      if (!profile) continue;
      if (profile.type !== n.type) {
        say('FHIR-NL-007', 'resource', source, { profile: source, type: profile.type }, spot);
      } else {
        check(n, profile, source);
      }
    }
  }
  return [...found.values()];
}
