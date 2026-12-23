/** Definition of an element: [min, max (0 = unbounded), types, description, code list]. */
export type ElementTuple = [
  min: number,
  max: number,
  types: string[],
  desc: string,
  codes?: string,
];

export interface TypeDef {
  kind: 'resource' | 'type' | 'primitive';
  base?: string;
  abstract?: boolean;
  desc: string;
  el: Record<string, ElementTuple>;
}

export interface FhirDefinitions {
  version: string;
  types: Record<string, TypeDef>;
  codes: Record<string, Record<string, string>>;
}

let loading: Promise<FhirDefinitions> | undefined;

/** The FHIR R4 definitions: a static asset of the site itself, like the HL7 v2 definitions. */
export function loadFhirDefinitions(): Promise<FhirDefinitions> {
  loading ??= import('../data/r4.json').then((m) => m.default as unknown as FhirDefinitions);
  return loading;
}

export interface ElementDef {
  /** Name in the definition, e.g. `value[x]`. */
  name: string;
  /** Position within the type, for the order XML requires. */
  order: number;
  min: number;
  max: number;
  types: string[];
  desc: string;
  codes?: Record<string, string>;
  /** Name of that code list. */
  codeList?: string;
}

const cache = new WeakMap<FhirDefinitions, Map<string, ElementDef[]>>();

/** `Reference(Patient|Group)` → `Reference`. */
export const plainType = (type: string): string => type.replace(/\(.*/, '');

/** All elements of a type in order, inherited ones first. */
export function elementsOf(defs: FhirDefinitions, type: string): ElementDef[] {
  let byType = cache.get(defs);
  if (!byType) cache.set(defs, (byType = new Map()));
  let list = byType.get(type);
  if (!list) {
    const def = Object.hasOwn(defs.types, type) ? defs.types[type] : undefined;
    list = def?.base ? [...elementsOf(defs, def.base)] : [];
    for (const [name, [min, max, types, desc, codes]] of Object.entries(def?.el ?? {})) {
      const values = codes ? defs.codes[codes] : undefined;
      list.push({
        name,
        order: list.length,
        min,
        max,
        types,
        desc,
        ...(codes && values ? { codes: values, codeList: codes } : {}),
      });
    }
    byType.set(type, list);
  }
  return list;
}

/** The element with this name as it appears in a message: `valueQuantity` finds `value[x]`. */
export function findElement(
  defs: FhirDefinitions,
  type: string,
  name: string,
): { def: ElementDef; type: string } | undefined {
  for (const def of elementsOf(defs, type)) {
    if (def.name === name) return { def, type: def.types[0] ?? '' };
    if (!def.name.endsWith('[x]')) continue;
    const prefix = def.name.slice(0, -3);
    if (!name.startsWith(prefix)) continue;
    const suffix = name.slice(prefix.length);
    const hit = def.types.find((t) => {
      const plain = plainType(t);
      return plain[0]!.toUpperCase() + plain.slice(1) === suffix;
    });
    if (hit) return { def, type: hit };
  }
  return undefined;
}
