/** The reference of FHIR R4 and DICOM: lists, definitions and where they are used. */
import { formatTag, tagKey, type DicomDictionary } from '@hl7-viewer/dicom';
import { elementsOf, plainType, type FhirDefinitions } from '@hl7-viewer/fhir';

/** Definitions of FHIR and DICOM. */
export interface DocDefinitions {
  fhir: FhirDefinitions;
  dicom: DicomDictionary;
}

export type DocStandard = 'fhir' | 'dicom';
export type DocKind = 'resource' | 'type' | 'code' | 'tag' | 'uid';

/** A place in this part of the reference; without an id the list of its kind. */
export interface DocRef {
  kind: DocKind;
  id?: string;
}

/** Kinds per standard; the first one is what the standard opens with. */
export const DOC_KINDS: Record<DocStandard, readonly DocKind[]> = {
  fhir: ['resource', 'type', 'code'],
  dicom: ['tag', 'uid'],
};

export const standardOf = (kind: DocKind): DocStandard =>
  kind === 'tag' || kind === 'uid' ? 'dicom' : 'fhir';

export interface DocEntry {
  id: string;
  /** What to show for the id: a tag as `(0010,0010)`. */
  label: string;
  desc: string;
}

/** `Patient.contact` is part of Patient: shown there, not as a datatype of its own. */
const isPart = (type: string) => type.includes('.');

export function docEntries(defs: DocDefinitions, kind: DocKind): DocEntry[] {
  switch (kind) {
    case 'resource':
    case 'type':
      return Object.entries(defs.fhir.types)
        .filter(([id, d]) => !isPart(id) && (d.kind === 'resource') === (kind === 'resource'))
        .map(([id, d]) => ({ id, label: id, desc: d.desc }))
        .sort((a, b) => a.id.localeCompare(b.id));
    case 'code':
      return Object.entries(defs.fhir.codes)
        .map(([id, values]) => ({ id, label: id, desc: Object.keys(values).join(', ') }))
        .sort((a, b) => a.id.localeCompare(b.id));
    case 'tag':
      // An object puts keys that look like a number (20000010) first, so sort.
      return Object.entries(defs.dicom.tags)
        .map(([id, d]) => ({ id, label: formatTag(id), desc: d[2] }))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    case 'uid':
      return Object.entries(defs.dicom.uids).map(([id, desc]) => ({ id, label: id, desc }));
  }
}

export function docEntry(defs: DocDefinitions, ref: DocRef): DocEntry | undefined {
  const { kind, id } = ref;
  if (!id) return undefined;
  switch (kind) {
    case 'resource':
    case 'type': {
      const d = Object.hasOwn(defs.fhir.types, id) ? defs.fhir.types[id] : undefined;
      return d && !isPart(id) && (d.kind === 'resource') === (kind === 'resource')
        ? { id, label: id, desc: d.desc }
        : undefined;
    }
    case 'code': {
      const known = Object.hasOwn(defs.fhir.codes, id);
      return known ? { id, label: id, desc: '' } : undefined;
    }
    case 'tag': {
      const d = Object.hasOwn(defs.dicom.tags, id) ? defs.dicom.tags[id] : undefined;
      return d ? { id, label: formatTag(id), desc: d[2] } : undefined;
    }
    case 'uid': {
      const desc = Object.hasOwn(defs.dicom.uids, id) ? defs.dicom.uids[id] : undefined;
      return desc === undefined ? undefined : { id, label: id, desc };
    }
  }
}

/** All words have to occur; `0010,0010`, `(0010,0010)` and `00100010` find the same tag. */
export function filterDocEntries(list: DocEntry[], query: string): DocEntry[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/^\(?([\da-fx]{4}),([\da-fx]{0,4})\)?$/, '$1$2'));
  if (!words.length) return list;
  return list.filter((e) => {
    const text = `${e.id} ${e.desc}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Where a type is defined: `Patient.contact` on the page of Patient. */
export function typeRef(fhir: FhirDefinitions, type: string): DocRef | undefined {
  const id = plainType(type).split('.')[0]!;
  const def = Object.hasOwn(fhir.types, id) ? fhir.types[id] : undefined;
  return def ? { kind: def.kind === 'resource' ? 'resource' : 'type', id } : undefined;
}

/** `Reference(Patient|Group)` → `Reference` and its targets. */
export function splitType(type: string): { name: string; targets: string[] } {
  const m = /^([^(]+)\(([^)]*)\)$/.exec(type);
  return { name: m?.[1] ?? type, targets: m?.[2]?.split('|') ?? [] };
}

/** The elements of a type itself and of its parts (`Patient`, `Patient.contact`, …). */
export function partsOf(fhir: FhirDefinitions, id: string): string[] {
  return Object.keys(fhir.types).filter((t) => t.startsWith(`${id}.`));
}

export interface DocUsage {
  /** `Observation.subject` */
  path: string;
  ref: DocRef;
}

/** Elements with this datatype or code list, or that may refer to this resource. */
export function docUsages(fhir: FhirDefinitions, ref: DocRef): DocUsage[] {
  const out: DocUsage[] = [];
  for (const [type, def] of Object.entries(fhir.types)) {
    const owner = typeRef(fhir, type);
    if (!owner) continue;
    for (const [name, [, , types, , codes]] of Object.entries(def.el)) {
      const hit =
        ref.kind === 'code'
          ? codes === ref.id
          : types.some((t) => {
              const { name: plain, targets } = splitType(t);
              return ref.kind === 'resource' ? targets.includes(ref.id!) : plain === ref.id;
            });
      if (hit) out.push({ path: `${type}.${name}`, ref: owner });
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** The definition of a DICOM tag as it stands in a file, also for a repeating group (60xx). */
export function tagRef(dicom: DicomDictionary, tag: string): DocRef | undefined {
  const id = tagKey(dicom, tag);
  return id ? { kind: 'tag', id } : undefined;
}

export { elementsOf };
