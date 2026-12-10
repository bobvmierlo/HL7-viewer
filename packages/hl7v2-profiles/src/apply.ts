import type {
  DatatypeDef,
  MessageDef,
  Reference,
  SegmentDef,
  StructureNode,
  Tables,
  VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import type { Profile, ProfilePlacement } from './types.js';

function appliesTo(profile: Profile, version: string): boolean {
  return !profile.versions || profile.versions.includes(version);
}

function applyTables(tables: Tables, profiles: Profile[]): Tables {
  if (!profiles.some((p) => p.tables)) return tables;
  const out: Tables = { ...tables };
  for (const p of profiles) {
    for (const [id, t] of Object.entries(p.tables ?? {})) {
      const base = out[id];
      out[id] = {
        desc: t.desc ?? base?.desc ?? id,
        values: t.replace ? { ...t.values } : { ...base?.values, ...t.values },
      };
    }
  }
  return out;
}

/** Insert `pl.segment` after the given occurrence of `pl.after`, in a copy of the structure. */
function place(children: StructureNode[], pl: ProfilePlacement): StructureNode[] | undefined {
  if (pl.group) {
    const gi = children.findIndex((c) => c.group === pl.group);
    const g = children[gi];
    const inner = g?.children && place(g.children, { ...pl, group: undefined });
    if (!g || !inner) return undefined;
    return children.map((c, i) => (i === gi ? { ...g, children: inner } : c));
  }
  const anchors = Array.isArray(pl.after) ? pl.after : [pl.after];
  const anchor = anchors.find((a) => children.some((c) => c.seg === a));
  let seen = 0;
  const i = children.findIndex((c) => c.seg === anchor && ++seen === (pl.occurrence ?? 1));
  if (i < 0 || children[i + 1]?.seg === pl.segment) return undefined;
  const node: StructureNode = { seg: pl.segment, min: pl.min ?? 0, max: pl.max ?? 1 };
  return [...children.slice(0, i + 1), node, ...children.slice(i + 1)];
}

function applyVersion(defs: VersionDefinitions, profiles: Profile[]): VersionDefinitions {
  const active = profiles.filter((p) => appliesTo(p, defs.version));
  if (active.length === 0) return defs;
  let segments: Record<string, SegmentDef> = defs.segments;
  let datatypes: Record<string, DatatypeDef> = defs.datatypes;
  let messages: Record<string, MessageDef> = defs.messages;

  for (const p of active) {
    if (p.segments) segments = { ...segments, ...p.segments };
    for (const [key, override] of Object.entries(p.elements ?? {})) {
      const field = /^([A-Z][A-Z0-9]{2})-(\d+)$/.exec(key);
      const comp = /^([A-Z][A-Z0-9]{1,4})\.(\d+)$/.exec(key);
      if (field) {
        const seg = segments[field[1]!];
        const i = Number(field[2]) - 1;
        const old = seg?.fields[i];
        if (!seg || !old) continue;
        const fields = [...seg.fields];
        fields[i] = { ...old, ...override };
        segments = { ...segments, [field[1]!]: { ...seg, fields } };
      } else if (comp) {
        const dt = datatypes[comp[1]!];
        const i = Number(comp[2]) - 1;
        const old = dt?.components?.[i];
        if (!dt?.components || !old) continue;
        const components = [...dt.components];
        components[i] = { ...old, ...override };
        datatypes = { ...datatypes, [comp[1]!]: { ...dt, components } };
      }
    }
    for (const pl of p.placements ?? []) {
      if (pl.versions && !pl.versions.includes(defs.version)) continue;
      const names = Object.keys(messages).filter((n) =>
        pl.structures.some((s) => s === n || (s.endsWith('*') && n.startsWith(s.slice(0, -1)))),
      );
      for (const name of names) {
        const msg = messages[name];
        const children = msg && place(msg.children, pl);
        if (children) messages = { ...messages, [name]: { ...msg, children } };
      }
    }
  }
  return { ...defs, segments, datatypes, messages };
}

const cache = new WeakMap<Reference, Map<string, Reference>>();

/** The reference definitions with the profiles applied in order (later profiles win). */
export function applyProfiles(ref: Reference, profiles: Profile[]): Reference {
  if (profiles.length === 0) return ref;
  const key = profiles.map((p) => p.id).join('|');
  let byKey = cache.get(ref);
  if (!byKey) cache.set(ref, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const versions = new Map(
    [...ref.versions].map(([v, defs]) => [v, applyVersion(defs, profiles)] as const),
  );
  const out: Reference = { versions, tables: applyTables(ref.tables, profiles) };
  byKey.set(key, out);
  return out;
}
