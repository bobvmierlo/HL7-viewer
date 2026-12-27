import {
  componentDef,
  fieldDef,
  isComposite,
  type VersionDefinitions,
} from '@hl7-viewer/hl7v2-defs';
import {
  getValue,
  unescapeValue,
  type Component,
  type Encoding,
  type Message,
  type Repetition,
  type Segment,
} from '@hl7-viewer/hl7v2-parser';
import type { GroupRef } from '@hl7-viewer/hl7v2-validator';

export interface ExportContext {
  defs: VersionDefinitions;
  /** Groups per segment (from the validator), for the XML encoding. */
  groups?: GroupRef[][];
  /** Message structure name, e.g. `ADT_A01`. */
  structure?: string;
}

type JsonValue = string | JsonObject | JsonValue[];
interface JsonObject {
  [key: string]: JsonValue;
}

/** Datatype of a field, with OBX-5 taken from OBX-2. */
function fieldType(defs: VersionDefinitions, seg: Segment, position: number): string | undefined {
  const dt = fieldDef(defs, seg.id, position)?.dt;
  if (dt !== 'varies') return dt;
  const obx2 = seg.fields.find((f) => f.position === 2)?.repetitions[0]?.components[0]?.raw;
  return obx2 && defs.datatypes[obx2] ? obx2 : undefined;
}

/** Element name of component `n` of datatype `dt`: `CX.1`, or `PID.3.1` for unknown types. */
const partName = (dt: string | undefined, n: number, fallback: string) =>
  `${dt && dt !== 'varies' ? dt : fallback}.${n}`;

interface Node {
  name: string;
  text?: string;
  children?: Node[];
}

function componentNode(
  comp: Component,
  name: string,
  dt: string | undefined,
  defs: VersionDefinitions,
  enc: Encoding,
): Node | undefined {
  if (comp.raw === '') return undefined;
  if (comp.subcomponents.length > 1 || isComposite(defs, dt)) {
    const children = comp.subcomponents
      .map((s, i): Node | undefined =>
        s.raw === ''
          ? undefined
          : { name: partName(dt, i + 1, name), text: unescapeValue(s.raw, enc) },
      )
      .filter((n): n is Node => !!n);
    // A composite with a single value is written as its first subcomponent.
    return { name, children };
  }
  return { name, text: unescapeValue(comp.raw, enc) };
}

function repetitionNode(
  rep: Repetition,
  name: string,
  dt: string | undefined,
  defs: VersionDefinitions,
  enc: Encoding,
  literal: boolean,
): Node | undefined {
  if (rep.raw === '') return undefined;
  if (literal) return { name, text: rep.raw };
  if (rep.components.length === 1 && !isComposite(defs, dt)) {
    return { name, text: unescapeValue(rep.raw, enc) };
  }
  const children = rep.components
    .map((c, i) =>
      componentNode(c, partName(dt, i + 1, name), componentDef(defs, dt, i + 1)?.dt, defs, enc),
    )
    .filter((n): n is Node => !!n);
  return { name, children };
}

/** One node per field repetition, in order. */
function segmentNode(seg: Segment, defs: VersionDefinitions, enc: Encoding): Node {
  const children: Node[] = [];
  for (const field of seg.fields) {
    const dt = fieldType(defs, seg, field.position);
    const literal = seg.id === 'MSH' && field.position <= 2;
    for (const rep of field.repetitions) {
      const n = repetitionNode(rep, `${seg.id}.${field.position}`, dt, defs, enc, literal);
      if (n) children.push(n);
    }
  }
  return { name: seg.id, children };
}

/** Nest segments in their groups (`ORU_R01.PATIENT_RESULT`), as the XML encoding does. */
function withGroups(message: Message, ctx: ExportContext): Node[] {
  const root: Node[] = [];
  const open: Array<{ ref: GroupRef; node: Node }> = [];
  const prefix = ctx.structure ?? '';
  message.segments.forEach((seg, i) => {
    const groups = ctx.groups?.[i] ?? [];
    let keep = 0;
    while (keep < open.length && keep < groups.length && open[keep]!.ref.id === groups[keep]!.id)
      keep++;
    open.length = keep;
    for (let g = keep; g < groups.length; g++) {
      const node: Node = { name: `${prefix}.${groups[g]!.name}`, children: [] };
      (g === 0 ? root : open[g - 1]!.node.children!).push(node);
      open.push({ ref: groups[g]!, node });
    }
    const target = open.length ? open[open.length - 1]!.node.children! : root;
    target.push(segmentNode(seg, ctx.defs, message.encoding));
  });
  return root;
}

const xmlEscape = (s: string) =>
  s
    // Control characters and lone surrogates cannot occur in XML, not even escaped.
    // eslint-disable-next-line no-control-regex
    .replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Cs}/gu, '\ufffd')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Names can come from the message (MSH-9, a segment ID): keep only what a name may hold. */
const xmlName = (name: string) =>
  name.replace(/[^\p{L}\p{N}_.-]/gu, '_').replace(/^(?![\p{L}_])/u, '_');

function writeXml(node: Node, indent: string, out: string[]) {
  const name = xmlName(node.name);
  if (node.text !== undefined) {
    out.push(`${indent}<${name}>${xmlEscape(node.text)}</${name}>`);
    return;
  }
  out.push(`${indent}<${name}>`);
  for (const c of node.children ?? []) writeXml(c, indent + '  ', out);
  out.push(`${indent}</${name}>`);
}

function rootName(message: Message, ctx: ExportContext): string {
  if (ctx.structure) return ctx.structure;
  const type = getValue(message, 'MSH', 9, 1) || 'MESSAGE';
  const event = getValue(message, 'MSH', 9, 2);
  return event ? `${type}_${event}` : type;
}

/** HL7 v2 XML encoding (namespace urn:hl7-org:v2xml). */
export function toXml(message: Message, ctx: ExportContext): string {
  const name = xmlName(rootName(message, ctx));
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', `<${name} xmlns="urn:hl7-org:v2xml">`];
  for (const n of withGroups(message, { ...ctx, structure: name })) writeXml(n, '  ', out);
  out.push(`</${name}>`);
  return out.join('\n');
}

function toJsonValue(node: Node): JsonValue {
  if (node.text !== undefined) return node.text;
  const obj: JsonObject = {};
  for (const c of node.children ?? []) {
    const v = toJsonValue(c);
    const existing = obj[c.name];
    // Repeated elements (field repetitions, segments, groups) become arrays.
    if (existing === undefined) obj[c.name] = v;
    else if (Array.isArray(existing) && c.name !== '') existing.push(v);
    else obj[c.name] = [existing, v];
  }
  return obj;
}

/**
 * JSON with the same element names as the XML encoding. Segments are kept in order in
 * `segments`; repeated fields become arrays.
 */
export function toJson(message: Message, ctx: ExportContext): JsonObject {
  return {
    messageType: [getValue(message, 'MSH', 9, 1), getValue(message, 'MSH', 9, 2)]
      .filter(Boolean)
      .join('^'),
    version: getValue(message, 'MSH', 12),
    ...(ctx.structure ? { structure: ctx.structure } : {}),
    segments: message.segments.map((seg) => {
      const node = segmentNode(seg, ctx.defs, message.encoding);
      return { [seg.id]: toJsonValue(node) };
    }),
  };
}
