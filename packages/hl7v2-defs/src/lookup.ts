import type { ElementDef, MessageDef, Tables, VersionDefinitions } from './types.js';

/** Definition of field `position` (1-based) of a segment. */
export function fieldDef(
  defs: VersionDefinitions,
  segment: string,
  position: number,
): ElementDef | undefined {
  return defs.segments[segment]?.fields[position - 1] ?? undefined;
}

/** Definition of component `position` (1-based) of a datatype. */
export function componentDef(
  defs: VersionDefinitions,
  datatype: string | undefined,
  position: number,
): ElementDef | undefined {
  if (!datatype) return undefined;
  return defs.datatypes[datatype]?.components?.[position - 1] ?? undefined;
}

export function isComposite(defs: VersionDefinitions, datatype: string | undefined): boolean {
  return !!datatype && !!defs.datatypes[datatype]?.components?.length;
}

/** Description of a coded value, e.g. table `0001`, code `F` → `Female`. */
export function tableValue(
  tables: Tables,
  table: string | undefined,
  code: string,
): string | undefined {
  if (!table || code === '') return undefined;
  return tables[table]?.values[code];
}

/**
 * The message structure for MSH-9: MSH-9.3 when given and known, otherwise `TYPE_EVENT`
 * resolved through the event aliases (`ADT_A04` → `ADT_A01`), otherwise the type alone (`ACK`).
 */
export function resolveStructure(
  defs: VersionDefinitions,
  type: string,
  event: string,
  structure: string,
): { name: string; def: MessageDef } | undefined {
  const candidates = [structure, event ? `${type}_${event}` : '', type].filter(Boolean);
  for (const c of candidates) {
    const name = defs.messages[c] ? c : defs.events[c];
    if (name && defs.messages[name]) return { name, def: defs.messages[name] };
  }
  return undefined;
}
