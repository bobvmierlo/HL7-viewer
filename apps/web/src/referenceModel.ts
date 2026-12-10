import type { ElementDef, StructureNode, Tables, VersionDefinitions } from '@hl7-viewer/hl7v2-defs';
import type { Profile } from '@hl7-viewer/hl7v2-profiles';

/** What the reference browser can show. */
export type RefKind = 'message' | 'segment' | 'datatype' | 'table';

export interface RefTarget {
  kind: RefKind;
  id: string;
  /** HL7 version; absent keeps the version currently shown. */
  version?: string;
}

export interface RefEntry {
  id: string;
  desc: string;
  /** For a trigger event: the structure it uses (`ADT_A04` → `ADT_A01`). */
  alias?: string;
}

/** `[1..1]`, `[0..*]`. */
export function cardinality(min: number, max: number): string {
  return `[${min}..${max === -1 ? '*' : max}]`;
}

/** Repetitions of a field: absent means once, -1 unbounded. */
export function repeats(def: ElementDef): string {
  return def.max === -1 ? '*' : String(def.max ?? 1);
}

/** Entries of one kind, sorted by id. Messages include trigger events that share a structure. */
export function entries(defs: VersionDefinitions, tables: Tables, kind: RefKind): RefEntry[] {
  let list: RefEntry[];
  switch (kind) {
    case 'message':
      list = [
        ...Object.entries(defs.messages).map(([id, m]) => ({ id, desc: m.desc })),
        ...Object.entries(defs.events)
          .filter(([id]) => !defs.messages[id])
          .map(([id, alias]) => ({ id, desc: defs.messages[alias]?.desc ?? '', alias })),
      ];
      break;
    case 'segment':
      list = Object.entries(defs.segments).map(([id, s]) => ({ id, desc: s.desc }));
      break;
    case 'datatype':
      list = Object.entries(defs.datatypes).map(([id, d]) => ({ id, desc: d.desc }));
      break;
    case 'table':
      list = Object.entries(tables).map(([id, tb]) => ({ id, desc: tb.desc }));
      break;
  }
  return list.sort((a, b) => a.id.localeCompare(b.id));
}

/** Case-insensitive match on id and description; every word must match. */
export function filterEntries(list: RefEntry[], query: string): RefEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const text = `${e.id} ${e.alias ?? ''} ${e.desc}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Trigger events that use structure `name` (`ADT_A01` → `ADT_A04`, `ADT_A08`, …). */
export function eventsUsing(defs: VersionDefinitions, name: string): string[] {
  return Object.entries(defs.events)
    .filter(([id, alias]) => alias === name && id !== name)
    .map(([id]) => id)
    .sort();
}

export interface Usage {
  /** `PID-8` or `CX.4`. */
  path: string;
  kind: 'segment' | 'datatype';
  /** Segment or datatype that holds it. */
  owner: string;
  name: string;
}

/** Fields and components with datatype `dt`, or bound to table `table`. */
export function usages(defs: VersionDefinitions, match: { dt?: string; table?: string }): Usage[] {
  const hit = (e: ElementDef | null): e is ElementDef =>
    !!e && (match.dt ? e.dt === match.dt : e.table === match.table);
  const out: Usage[] = [];
  for (const [seg, s] of Object.entries(defs.segments)) {
    s.fields.forEach((f, i) => {
      if (hit(f)) out.push({ path: `${seg}-${i + 1}`, kind: 'segment', owner: seg, name: f.name });
    });
  }
  for (const [dt, d] of Object.entries(defs.datatypes)) {
    d.components?.forEach((c, i) => {
      if (hit(c)) out.push({ path: `${dt}.${i + 1}`, kind: 'datatype', owner: dt, name: c.name });
    });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}

/** Messages whose structure contains segment `seg`. */
export function messagesWithSegment(defs: VersionDefinitions, seg: string): string[] {
  const contains = (nodes: StructureNode[]): boolean =>
    nodes.some((n) => n.seg === seg || (n.children ? contains(n.children) : false));
  return Object.entries(defs.messages)
    .filter(([, m]) => contains(m.children))
    .map(([id]) => id)
    .sort();
}

/** Every key a fully expanded structure tree would have (groups and segments, not fields). */
export function structureKeys(nodes: StructureNode[], prefix = ''): string[] {
  return nodes.flatMap((n, i) => {
    const key = `${prefix}/${i}`;
    return [key, ...(n.children ? structureKeys(n.children, key) : [])];
  });
}

/** Which profile added or changed a definition, per HL7 version. */
export interface Origins {
  /** Segment id → profile that defines it (Z-segments). */
  segments: Map<string, Profile>;
  /** `PID-31` or `XPN.11` → profile that changed it. */
  elements: Map<string, Profile>;
  /** Table id → profile that added or replaced values. */
  tables: Map<string, Profile>;
  /** `0001|X` → profile that added this value. */
  values: Map<string, Profile>;
}

/** Origins for `version`; later profiles win, as in `applyProfiles`. */
export function profileOrigins(profiles: readonly Profile[], version: string): Origins {
  const o: Origins = {
    segments: new Map(),
    elements: new Map(),
    tables: new Map(),
    values: new Map(),
  };
  for (const p of profiles) {
    if (p.versions && !p.versions.includes(version)) continue;
    for (const id of Object.keys(p.segments ?? {})) o.segments.set(id, p);
    for (const key of Object.keys(p.elements ?? {})) o.elements.set(key, p);
    for (const [id, tb] of Object.entries(p.tables ?? {})) {
      o.tables.set(id, p);
      for (const code of Object.keys(tb.values)) o.values.set(`${id}|${code}`, p);
    }
  }
  return o;
}

/** Whether version `defs` (or the version-independent tables) defines `id` of this kind. */
export function defines(
  defs: VersionDefinitions,
  tables: Tables,
  kind: RefKind,
  id: string,
): boolean {
  switch (kind) {
    case 'message':
      return id in defs.messages || id in defs.events;
    case 'segment':
      return id in defs.segments;
    case 'datatype':
      return id in defs.datatypes;
    case 'table':
      return id in tables;
  }
}

/** HL7 versions that define `id`, oldest first. */
export function versionsWith(
  versions: ReadonlyMap<string, VersionDefinitions>,
  tables: Tables,
  kind: RefKind,
  id: string,
): string[] {
  return [...versions.values()]
    .filter((defs) => defines(defs, tables, kind, id))
    .map((defs) => defs.version);
}

/**
 * The version a definition is shown in when the URL names none: the default version when it has
 * the definition, otherwise the newest version that does (or the default, when none has it).
 */
export function canonicalVersion(
  versions: ReadonlyMap<string, VersionDefinitions>,
  tables: Tables,
  kind: RefKind,
  id: string | undefined,
  fallback: string,
): string {
  if (!id || kind === 'table') return fallback;
  const fallbackDefs = versions.get(fallback);
  if (fallbackDefs && defines(fallbackDefs, tables, kind, id)) return fallback;
  return versionsWith(versions, tables, kind, id).at(-1) ?? fallback;
}

/**
 * The URL form of a place in the reference: the version is left out when it is the one the page
 * shows anyway, so every definition has one address. Without the reference (still loading) the
 * default version counts as that one.
 */
export function refRouteOf(
  nav: { version: string; kind: RefKind; id?: string | undefined },
  reference: { versions: ReadonlyMap<string, VersionDefinitions>; tables: Tables } | null,
  defaultVersion: string,
): { kind: RefKind; id?: string; version?: string } {
  const shown = reference
    ? canonicalVersion(reference.versions, reference.tables, nav.kind, nav.id, defaultVersion)
    : defaultVersion;
  return {
    kind: nav.kind,
    ...(nav.id ? { id: nav.id } : {}),
    ...(nav.version !== shown ? { version: nav.version } : {}),
  };
}
