import type { Diagnostic, Severity } from '@hl7-viewer/core';
import { isValidBsn } from '@hl7-viewer/hl7v2-tools';
import { parseJson, parseXml, walkXml } from '@hl7-viewer/markup';
import {
  elementsOf,
  findElement,
  plainType,
  type ElementDef,
  type FhirDefinitions,
} from './defs.js';
import { checkProfiles, type ProfileCheck } from './profiles.js';
import { jsonTypeOf, validPrimitive } from './primitives.js';
import { FHIR_NS, fromJson, resource, type RawItem } from './raw.js';

/** NamingSystem of the BSN in the Dutch profiles, and its OID. */
export const BSN_SYSTEMS = [
  'http://fhir.nl/fhir/NamingSystem/bsn',
  'urn:oid:2.16.840.1.113883.2.4.6.3',
];

export interface FhirNode {
  name: string;
  /** FHIRPath, e.g. `Bundle.entry[0].resource.name[0].family`. */
  path: string;
  /** `name[0]` for an element that can repeat, otherwise the name. */
  label: string;
  /** Datatype or resource type; empty when unknown. */
  type: string;
  resource: boolean;
  desc: string;
  def?: ElementDef;
  /** Not in the FHIR R4 definition. */
  unknown?: boolean;
  value?: string;
  json?: RawItem['json'];
  start: number;
  end: number;
  valueStart?: number;
  valueEnd?: number;
  parent?: FhirNode;
  children: FhirNode[];
}

export interface FhirResult {
  format: 'json' | 'xml';
  root: FhirNode | undefined;
  diagnostics: Diagnostic[];
  /** The profiles the resources say they follow, each once. */
  profiles: ProfileCheck[];
}

export function* walk(node: FhirNode): Generator<FhirNode> {
  yield node;
  for (const c of node.children) yield* walk(c);
}

export const child = (node: FhirNode | undefined, name: string): FhirNode | undefined =>
  node?.children.find((c) => c.name === name);
export const childValue = (node: FhirNode | undefined, name: string): string =>
  child(node, name)?.value ?? '';

/** Where to report something missing: the whole element would underline everything in it. */
export const startOf = (n: FhirNode) => ({
  path: n.path,
  start: n.start,
  end: Math.min(n.end, n.start + (n.name || n.type).length + 2),
});

/** Enough to work with; a file of another kind or version could give one per element. */
const MAX_FINDINGS = 1000;

/** Read a FHIR resource (JSON or XML) and check it against the base definitions of R4. */
export function parseFhir(
  input: string,
  format: 'json' | 'xml',
  defs: FhirDefinitions,
): FhirResult {
  const all: Diagnostic[] = [];
  const report = (code: string, severity: Severity, d: Omit<Diagnostic, 'severity' | 'code'>) => {
    if (all.length < MAX_FINDINGS) all.push({ code, severity, ...d });
  };
  const rawReport = ({ code, ...d }: Omit<Diagnostic, 'severity'>) => report(code, 'error', d);

  let raw: RawItem | undefined;
  if (format === 'json') {
    const r = parseJson(input);
    all.push(...r.diagnostics);
    if (r.root) raw = fromJson('', r.root, r.root.start, rawReport);
  } else {
    const r = parseXml(input);
    all.push(...r.diagnostics);
    // The resource may be wrapped, e.g. in a SOAP envelope.
    if (r.root) {
      for (const el of walkXml(r.root)) {
        if (el.ns !== FHIR_NS) continue;
        raw = resource(el, input, rawReport);
        break;
      }
    }
  }
  if (!raw) return { format, root: undefined, diagnostics: all, profiles: [] };

  let unknown = 0;
  const at = (n: FhirNode) => ({ path: n.path, start: n.start, end: n.end });

  const build = (
    item: RawItem,
    place: { type: string; path: string; label: string; parent?: FhirNode; def?: ElementDef },
  ): FhirNode => {
    // ExampleScenario.instance has an ordinary element called `resourceType`.
    if (item.typeItem && place.type && findElement(defs, plainType(place.type), 'resourceType')) {
      item = { ...item, children: [item.typeItem, ...item.children] };
      delete item.resourceType;
    }
    const isResource = item.resourceType !== undefined;
    const type = item.resourceType ?? plainType(place.type);
    const typeDef = Object.hasOwn(defs.types, type) ? defs.types[type] : undefined;
    const node: FhirNode = {
      name: item.name,
      path: place.path,
      label: place.label,
      type,
      resource: isResource,
      desc: (isResource ? typeDef?.desc : place.def?.desc) ?? '',
      ...(place.def ? { def: place.def } : {}),
      ...(place.parent ? { parent: place.parent } : {}),
      ...(item.value !== undefined ? { value: item.value } : {}),
      ...(item.json ? { json: item.json } : {}),
      start: item.start,
      end: item.end,
      ...(item.valueStart !== undefined
        ? { valueStart: item.valueStart, valueEnd: item.valueEnd! }
        : {}),
      children: [],
    };

    if (isResource && typeDef?.kind !== 'resource') {
      report('FHIR-001', 'error', {
        message: 'fhir.unknownResource',
        params: { type },
        ...at(node),
        end: Math.min(node.end, node.start + 200),
      });
    }

    const totals = new Map<string, number>();
    for (const c of item.children) totals.set(c.name, (totals.get(c.name) ?? 0) + 1);
    const seen = new Map<string, number>();
    const present = new Map<string, FhirNode>();
    let order = -1;
    for (const c of item.children) {
      const hit = typeDef ? findElement(defs, type, c.name) : undefined;
      const i = seen.get(c.name) ?? 0;
      seen.set(c.name, i + 1);
      const total = totals.get(c.name)!;
      const repeats = hit ? hit.def.max !== 1 : !!c.array || total > 1;
      const label = repeats || total > 1 ? `${c.name}[${i}]` : c.name;
      const n = build(c, {
        type: hit?.type ?? '',
        path: `${place.path}.${label}`,
        label,
        parent: node,
        ...(hit ? { def: hit.def } : {}),
      });
      node.children.push(n);
      if (!hit) {
        if (!typeDef || (c.name === 'fhir_comments' && format === 'json')) continue;
        n.unknown = true;
        unknown++;
        report('FHIR-002', 'error', {
          message: 'fhir.unknownElement',
          params: { name: c.name, type },
          ...at(n),
        });
        continue;
      }
      const { def } = hit;
      const other = present.get(def.name);
      if (other && other.name !== c.name) {
        report('FHIR-008', 'error', {
          message: 'fhir.choice',
          params: { name: def.name, first: other.name, second: c.name },
          ...at(n),
        });
      }
      present.set(def.name, other ?? n);
      if (def.max && i === def.max) {
        report('FHIR-004', 'error', {
          message: 'fhir.tooMany',
          params: { name: c.name, count: total, max: def.max },
          ...at(n),
        });
      }
      if (format === 'json' && i === 0 && !!c.array !== (def.max !== 1)) {
        report('FHIR-004', 'error', {
          message: c.array ? 'fhir.isArray' : 'fhir.notArray',
          params: { name: c.name },
          ...at(n),
        });
      }
      if (format === 'xml' && !c.attribute) {
        if (def.order < order) {
          report('FHIR-009', 'error', {
            message: 'fhir.order',
            params: { name: c.name },
            ...at(n),
          });
        }
        order = Math.max(order, def.order);
      }
    }

    if (typeDef && typeDef.kind !== 'primitive' && (isResource || item.children.length)) {
      for (const def of elementsOf(defs, type)) {
        if (def.min === 0 || present.has(def.name)) continue;
        report('FHIR-003', 'error', {
          message: 'fhir.missing',
          params: { name: def.name, type },
          ...startOf(node),
        });
      }
    }
    checkValue(node, typeDef?.kind);
    if (type === 'Identifier') checkBsn(node);
    return node;
  };

  const checkValue = (n: FhirNode, kind: string | undefined) => {
    const spot = {
      path: n.path,
      start: n.valueStart ?? n.start,
      end: n.valueEnd ?? n.end,
    };
    if (kind === undefined || n.type === 'xhtml') return;
    if (kind !== 'primitive') {
      if (n.value !== undefined) {
        report('FHIR-005', 'error', {
          message: 'fhir.notObject',
          params: { name: n.name, type: n.type },
          ...spot,
        });
      } else if (format === 'xml' && !n.children.length) {
        report('FHIR-011', 'error', { message: 'fhir.empty', params: { name: n.name }, ...spot });
      }
      return;
    }
    if (n.value === undefined) {
      if (!n.children.length && n.json !== 'null') {
        report('FHIR-011', 'error', { message: 'fhir.empty', params: { name: n.name }, ...spot });
      }
      return;
    }
    const expected = jsonTypeOf(n.type);
    if (n.json && n.json !== expected) {
      report('FHIR-005', 'error', {
        message: `fhir.json.${expected}`,
        params: { name: n.name, type: n.type },
        ...spot,
      });
      return;
    }
    if (!validPrimitive(n.type, n.value)) {
      report('FHIR-006', 'error', {
        message: n.value === '' ? 'fhir.empty' : 'fhir.invalid',
        params: { name: n.name, value: n.value.slice(0, 80), type: n.type },
        ...spot,
      });
      return;
    }
    if (n.def?.codes && !Object.hasOwn(n.def.codes, n.value)) {
      const list = Object.keys(n.def.codes);
      report('FHIR-007', 'error', {
        message: 'fhir.code',
        params: {
          name: n.name,
          value: n.value,
          codes: list.slice(0, 12).join(', ') + (list.length > 12 ? ', …' : ''),
        },
        ...spot,
      });
    }
  };

  const checkBsn = (n: FhirNode) => {
    const value = child(n, 'value');
    if (!value?.value || !BSN_SYSTEMS.includes(childValue(n, 'system'))) return;
    if (isValidBsn(value.value)) return;
    report('FHIR-NL-001', 'error', {
      message: 'fhir.bsn',
      params: { value: value.value },
      ...at(value),
    });
  };

  const type = raw.resourceType;
  if (type === undefined) {
    report('FHIR-001', 'error', {
      message: 'fhir.noResource',
      start: raw.start,
      end: raw.start + 1,
    });
  }
  const name = type ?? 'resource';
  const root = build({ ...raw, name }, { type: '', path: name, label: name });
  checkReferences(root, report);
  const profiles = checkProfiles(root, defs, report);
  if (unknown > 0) {
    report('FHIR-012', 'info', { message: 'fhir.version', params: { count: unknown } });
  }
  return { format, root, diagnostics: all, profiles };
}

/** The resource a node is in: contained resources belong to the one around them. */
function container(node: FhirNode): FhirNode | undefined {
  let n: FhirNode | undefined = node;
  while (n && !(n.resource && n.name !== 'contained')) n = n.parent;
  return n;
}

const index = new WeakMap<FhirNode, Map<string, FhirNode>>();

/** Resources in the input by `fullUrl` and by `Type/id`. */
function resourcesOf(root: FhirNode): Map<string, FhirNode> {
  let map = index.get(root);
  if (map) return map;
  map = new Map();
  for (const n of walk(root)) {
    if (!n.resource || n.name === 'contained') continue;
    const id = childValue(n, 'id');
    const url = n.name === 'resource' ? childValue(n.parent, 'fullUrl') : '';
    if (url && !map.has(url)) map.set(url, n);
    if (id && !map.has(`${n.type}/${id}`)) map.set(`${n.type}/${id}`, n);
  }
  index.set(root, map);
  return map;
}

/** The resource in the same input that a reference points at. */
export function resolveReference(node: FhirNode, reference: string): FhirNode | undefined {
  if (reference.startsWith('#')) {
    const around = container(node);
    if (reference === '#') return around;
    return around?.children.find(
      (c) => c.name === 'contained' && childValue(c, 'id') === reference.slice(1),
    );
  }
  let root = node;
  while (root.parent) root = root.parent;
  const map = resourcesOf(root);
  const plain = reference.split('/_history/', 1)[0]!;
  // `https://server/fhir/Patient/123` also finds `Patient/123`.
  return map.get(plain) ?? map.get(plain.split('/').slice(-2).join('/'));
}

function checkReferences(
  root: FhirNode,
  report: (code: string, severity: Severity, d: Omit<Diagnostic, 'severity' | 'code'>) => void,
) {
  for (const n of walk(root)) {
    if (n.type !== 'Reference') continue;
    const ref = child(n, 'reference');
    // An address outside the input is normal; `#id` and `urn:uuid:` only exist inside it.
    const value = ref?.value;
    if (!ref || !value || !/^(#|urn:uuid:)/.test(value) || resolveReference(n, value)) continue;
    report('FHIR-010', value.startsWith('#') ? 'error' : 'warning', {
      message: 'fhir.reference',
      params: { reference: value },
      path: ref.path,
      start: ref.valueStart!,
      end: ref.valueEnd!,
    });
  }
}
