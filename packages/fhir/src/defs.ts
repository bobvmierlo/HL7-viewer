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

export type FixedValue = string | number | boolean | FixedValue[] | { [name: string]: FixedValue };

/** How to recognise a slice: by a value, a datatype or the presence of an element. */
export interface SliceMatch {
  /** Below the element; absent for the element itself. */
  path?: string;
  value?: FixedValue;
  types?: string[];
  exists?: boolean;
}

/** What a profile adds to the base standard for one element. */
export interface ProfileRule {
  min?: number;
  max?: number;
  /** Datatypes left for a choice such as `value[x]`. */
  types?: string[];
  /** Profile for the element itself, by URL. */
  profile?: string;
  /** Must at least hold this. */
  value?: FixedValue;
  children?: Record<string, ProfileRule>;
  slices?: Record<string, ProfileRule & { match: SliceMatch[] }>;
}

export interface ProfileDefinitions {
  version: string;
  /** By canonical URL. */
  profiles: Record<string, ProfileRule & { type: string }>;
}

export interface FhirDefinitions {
  version: string;
  types: Record<string, TypeDef>;
  codes: Record<string, Record<string, string>>;
  /** The Dutch profiles of Nictiz. */
  nl: ProfileDefinitions;
}

let loading: Promise<FhirDefinitions> | undefined;

/** FHIR R4 and the Dutch profiles: static assets of the site itself, like the HL7 v2 definitions. */
export function loadFhirDefinitions(): Promise<FhirDefinitions> {
  loading ??= Promise.all([import('../data/r4.json'), import('../data/nl-core.json')]).then(
    ([r4, nl]) => ({
      ...(r4.default as unknown as Omit<FhirDefinitions, 'nl'>),
      nl: nl.default as unknown as ProfileDefinitions,
    }),
  );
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
