/**
 * Builds the inspector tree: Segment → Field → Repetition → Component (subveld) →
 * Subcomponent (subsubveld), each node annotated with its definition and table meaning.
 */
import {
  componentDef,
  fieldDef,
  isComposite,
  resolveStructure,
  resolveVersion,
  tableValue,
  type ElementDef,
  type MessageDef,
  type Reference,
  type VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import type { DocRef } from './docReference';
import {
  formatPath,
  getValue,
  unescapeValue,
  type Component,
  type Encoding,
  type Message,
  type Segment,
} from '@hl7-viewer/hl7v2-parser';

export type NodeKind = 'segment' | 'field' | 'repetition' | 'component' | 'subcomponent';

export interface TreeNode {
  /** Unique key and display path, e.g. `PID-3[2].4.1`. */
  path: string;
  kind: NodeKind;
  /** Position label: `PID`, `3`, `[2]`, `4`, `1`. */
  label: string;
  /** Name from the standard, empty when unknown. */
  name: string;
  def?: ElementDef;
  /** Datatype as used here (OBX-5 resolved through OBX-2). */
  dt?: string;
  raw: string;
  /** Escape-decoded value. */
  value: string;
  /** Table description of the value, e.g. `F` → `Female`. */
  meaning?: string;
  /** Field/component present in the message but not in the definition. */
  undefinedInStandard?: boolean;
  segmentDesc?: string;
  /** EDIFACT: definition details of the element or component. */
  edi?: EdiNodeInfo;
  /** EDIFACT: segment group the segment belongs to, e.g. `2.1 › 5.3` (group 5, 3rd time). */
  group?: string;
  /** FHIR, CDA and DICOM: what to show in the tree instead of the path. */
  display?: string;
  /** FHIR, CDA and DICOM: definition details. */
  doc?: DocNodeInfo;
  start: number;
  end: number;
  children: TreeNode[];
}

export interface DocNodeInfo {
  /** Datatype, or value representation for DICOM. */
  type?: string;
  desc?: string;
  /** What a node with children is about, e.g. the name in a `HumanName`. */
  summary?: string;
  /** Facts for the detail pane: key of the label (`doc.row.*`) and text. */
  rows: [key: string, value: string][];
  codes?: Record<string, string>;
  /** Its definition in the reference. */
  ref?: DocRef;
  /** Path of the resource a reference points at, in the same input. */
  target?: string;
  editable: boolean;
}

export interface EdiNodeInfo {
  /** Data element number, e.g. `3035`. */
  id?: string;
  format?: string;
  req?: 'M' | 'C';
  usage?: string;
  note?: string;
  codes?: Record<string, string>;
  openCodes?: boolean;
  /** Segment level: repeat count allowed and status in the message structure. */
  max?: number;
  unexpected?: boolean;
}

export interface MessageView {
  defs: VersionDefinitions;
  requestedVersion: string;
  exactVersion: boolean;
  /** The version MSH-12 leads to; `defs` can be another one, chosen by the user. */
  ownVersion: string;
  messageType: string;
  eventDesc?: string;
  structure?: { name: string; def: MessageDef };
  controlId: string;
  processingId: string;
  timestamp: string;
  sending: string;
  receiving: string;
  segments: TreeNode[];
}

/** With `forcedVersion` the message is shown by that version instead of the one in MSH-12. */
export function buildMessageView(
  message: Message,
  ref: Reference,
  forcedVersion?: string,
): MessageView {
  const enc = message.encoding;
  const requestedVersion = getValue(message, 'MSH', 12);
  const { version: ownVersion, exact } = resolveVersion(requestedVersion);
  const version = forcedVersion && ref.versions.has(forcedVersion) ? forcedVersion : ownVersion;
  const defs = ref.versions.get(version)!;
  const type = getValue(message, 'MSH', 9, 1);
  const event = getValue(message, 'MSH', 9, 2);
  const structureName = getValue(message, 'MSH', 9, 3);

  const counts = new Map<string, number>();
  const segments = message.segments.map((seg) => {
    const n = (counts.get(seg.id) ?? 0) + 1;
    counts.set(seg.id, n);
    return segmentNode(seg, n, enc, defs, ref);
  });

  return {
    defs,
    requestedVersion,
    exactVersion: exact,
    ownVersion,
    messageType: [type, event].filter(Boolean).join('^'),
    ...optional('eventDesc', event ? tableValue(ref.tables, '0003', event) : undefined),
    ...withStructure(resolveStructure(defs, type, event, structureName)),
    controlId: getValue(message, 'MSH', 10),
    processingId: getValue(message, 'MSH', 11),
    timestamp: getValue(message, 'MSH', 7),
    sending: [getValue(message, 'MSH', 3), getValue(message, 'MSH', 4)].filter(Boolean).join(' / '),
    receiving: [getValue(message, 'MSH', 5), getValue(message, 'MSH', 6)]
      .filter(Boolean)
      .join(' / '),
    segments,
  };
}

function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };
}

function withStructure(s: { name: string; def: MessageDef } | undefined) {
  return s ? { structure: s } : {};
}

function segmentNode(
  seg: Segment,
  occurrence: number,
  enc: Encoding,
  defs: VersionDefinitions,
  ref: Reference,
): TreeNode {
  const segDef = defs.segments[seg.id];
  const path = occurrence > 1 ? `${seg.id}[${occurrence}]` : seg.id;
  const obx2 =
    seg.id === 'OBX'
      ? (seg.fields.find((f) => f.position === 2)?.raw.split(enc.component)[0] ?? '')
      : '';

  const fields: TreeNode[] = seg.fields.map((field) => {
    const def = fieldDef(defs, seg.id, field.position);
    let dt = def?.dt;
    if (dt === 'varies' && obx2 && defs.datatypes[obx2]) dt = obx2;
    const base = { segment: seg.id, segmentIndex: occurrence, field: field.position };
    const literal = seg.id === 'MSH' && field.position <= 2;

    const showRepetition = field.repetitions.length > 1;
    const repNodes = field.repetitions.map((rep, ri) => {
      const repetition = ri + 1;
      return {
        path: formatPath({ ...base, repetition, showRepetition }),
        kind: 'repetition' as const,
        label: `[${repetition}]`,
        name: def?.name ?? '',
        ...(def ? { def } : {}),
        ...(dt ? { dt } : {}),
        raw: rep.raw,
        value: literal ? rep.raw : unescapeValue(rep.raw, enc),
        ...meaningOf(ref, def?.table, rep.raw, dt, defs),
        start: rep.start,
        end: rep.end,
        children: literal
          ? []
          : componentNodes(
              rep.components,
              dt,
              { ...base, repetition, showRepetition },
              enc,
              defs,
              ref,
            ),
      };
    });

    const single = repNodes.length === 1 ? repNodes[0]! : undefined;
    return {
      path: formatPath(base),
      kind: 'field' as const,
      label: String(field.position),
      name: def?.name ?? '',
      ...(def ? { def } : {}),
      ...(dt ? { dt } : {}),
      raw: field.raw,
      value: literal ? field.raw : unescapeValue(field.raw, enc),
      ...(single ? meaningOf(ref, def?.table, field.raw, dt, defs) : {}),
      ...(segDef && !def ? { undefinedInStandard: true } : {}),
      start: field.start,
      end: field.end,
      children: single ? single.children : repNodes,
    };
  });

  return {
    path,
    kind: 'segment',
    label: seg.id,
    name: segDef?.desc ?? '',
    ...(segDef ? { segmentDesc: segDef.desc } : {}),
    raw: '',
    value: '',
    start: seg.start,
    end: seg.end,
    children: fields,
  };
}

function componentNodes(
  components: Component[],
  dt: string | undefined,
  base: {
    segment: string;
    segmentIndex: number;
    field: number;
    repetition: number;
    showRepetition: boolean;
  },
  enc: Encoding,
  defs: VersionDefinitions,
  ref: Reference,
): TreeNode[] {
  // A primitive value without component separators has no subvelden to show.
  if (components.length <= 1 && !isComposite(defs, dt)) return [];
  return components.map((comp, ci) => {
    const component = ci + 1;
    const def = componentDef(defs, dt, component);
    const subs =
      comp.subcomponents.length > 1 || isComposite(defs, def?.dt)
        ? comp.subcomponents.map((sub, si) => {
            const subcomponent = si + 1;
            const sdef = componentDef(defs, def?.dt, subcomponent);
            return {
              path: formatPath({ ...base, component, subcomponent }),
              kind: 'subcomponent' as const,
              label: String(subcomponent),
              name: sdef?.name ?? '',
              ...(sdef ? { def: sdef, dt: sdef.dt } : {}),
              raw: sub.raw,
              value: unescapeValue(sub.raw, enc),
              ...meaningOf(ref, sdef?.table, sub.raw, sdef?.dt, defs),
              ...(isComposite(defs, def?.dt) && !sdef ? { undefinedInStandard: true } : {}),
              start: sub.start,
              end: sub.end,
              children: [],
            };
          })
        : [];
    return {
      path: formatPath({ ...base, component }),
      kind: 'component' as const,
      label: String(component),
      name: def?.name ?? '',
      ...(def ? { def, dt: def.dt } : {}),
      raw: comp.raw,
      value: unescapeValue(comp.raw, enc),
      ...(subs.length ? {} : meaningOf(ref, def?.table, comp.raw, def?.dt, defs)),
      ...(isComposite(defs, dt) && !def ? { undefinedInStandard: true } : {}),
      start: comp.start,
      end: comp.end,
      children: subs,
    };
  });
}

/** Table meaning for a leaf value (composite values are explained by their parts). */
function meaningOf(
  ref: Reference,
  table: string | undefined,
  raw: string,
  dt: string | undefined,
  defs: VersionDefinitions,
): { meaning?: string } {
  if (!table || isComposite(defs, dt)) return {};
  const meaning = tableValue(ref.tables, table, raw);
  return meaning ? { meaning } : {};
}

/** Depth-first search for a node by path. */
export function findNode(nodes: TreeNode[], path: string): TreeNode | undefined {
  for (const n of nodes) {
    if (n.path === path) return n;
    const hit = findNode(n.children, path);
    if (hit) return hit;
  }
  return undefined;
}

/** Deepest node whose range contains `pos` (end inclusive, so empty values can be hit). */
export function nodeAt(nodes: TreeNode[], pos: number): TreeNode | undefined {
  for (const n of nodes) {
    if (pos >= n.start && pos <= n.end) {
      return nodeAt(n.children, pos) ?? n;
    }
  }
  return undefined;
}

/** Paths of all ancestors of `path` (outermost first), or [] when not found. */
export function ancestorsOf(nodes: TreeNode[], path: string, trail: string[] = []): string[] {
  for (const n of nodes) {
    if (n.path === path) return trail;
    const hit = ancestorsOf(n.children, path, [...trail, n.path]);
    if (hit.length || n.children.some((c) => c.path === path)) return hit;
  }
  return [];
}

/** All nodes depth-first. */
export function flatten(nodes: TreeNode[], out: TreeNode[] = []): TreeNode[] {
  for (const n of nodes) {
    out.push(n);
    flatten(n.children, out);
  }
  return out;
}

const PATH_QUERY = /^[A-Z0-9]{3}(\[\d+\])?(-[\d[\].]*)?$/i;

/** Normalise a path for comparison: upper case, without the implicit `[1]`. */
const normalisePath = (p: string) => p.toUpperCase().replaceAll('[1]', '');

/**
 * Search by path prefix (`PID-3`, `pid-5.1`, `OBX[2]-5`) or by text in names and values.
 */
export function searchNodes(nodes: TreeNode[], query: string, limit = 200): TreeNode[] {
  const q = query.trim();
  if (!q) return [];
  const all = flatten(nodes);
  if (PATH_QUERY.test(q)) {
    const nq = normalisePath(q);
    const stripIndex = (p: string) => p.replace(/\[\d+\]$/, '');
    if (!nq.includes('-')) {
      // Segment query: `OBX` matches every OBX, `OBX[2]` only the second one.
      const withIndex = nq !== stripIndex(nq);
      const segments = all.filter((n) => {
        if (n.kind !== 'segment') return false;
        const np = normalisePath(n.path);
        return withIndex ? np === nq : stripIndex(np) === nq;
      });
      // A three-letter word like "Jan" is more likely a value: fall back to text search.
      if (segments.length) return segments;
      return textSearch(all, q, limit);
    }
    return all
      .filter((n) => {
        const np = normalisePath(n.path);
        return np === nq || np.startsWith(nq + '.') || np.startsWith(nq + '[');
      })
      .filter((n) => n.raw !== '' || n.kind === 'segment')
      .slice(0, limit);
  }
  return textSearch(all, q, limit);
}

function textSearch(all: TreeNode[], q: string, limit: number): TreeNode[] {
  const lq = q.toLowerCase();
  return all
    .filter(
      (n) =>
        n.kind !== 'segment' &&
        n.raw !== '' &&
        ((n.children.length === 0 && n.value.toLowerCase().includes(lq)) ||
          n.name.toLowerCase().includes(lq) ||
          (n.meaning ?? '').toLowerCase().includes(lq)),
    )
    .slice(0, limit);
}
