import type { Diagnostic } from '@hl7-viewer/core';
import { isValidBsn } from '@hl7-viewer/hl7v2-tools';
import {
  attribute,
  childElements,
  parseXml,
  textContent,
  type XmlElement,
} from '@hl7-viewer/markup';
import { BSN_OID, ELEMENTS, NULL_FLAVORS, OIDS } from './names.js';

export type Lang = 'nl' | 'en';

export interface V3Node {
  /** XPath without prefixes, e.g. `ClinicalDocument/recordTarget/patientRole/id[2]/@root`. */
  path: string;
  /** `id[2]` or `@root`. */
  label: string;
  /** Element name, or attribute name for an attribute. */
  name: string;
  attribute: boolean;
  /** Text of an attribute or of an element without child elements. */
  value?: string;
  start: number;
  end: number;
  valueStart?: number;
  valueEnd?: number;
  /** The element itself; for an attribute the element it is on. */
  el: XmlElement;
  children: V3Node[];
}

export interface V3Result {
  kind: 'cda' | 'message' | 'other';
  /** The whole document, including a SOAP envelope. */
  root: V3Node | undefined;
  /** The CDA document or the interaction. */
  main: V3Node | undefined;
  diagnostics: Diagnostic[];
}

export const V3_NS = 'urn:hl7-org:v3';

export function* walk(node: V3Node): Generator<V3Node> {
  yield node;
  for (const c of node.children) yield* walk(c);
}

function build(el: XmlElement, path: string, label: string): V3Node {
  const elements = childElements(el);
  const totals = new Map<string, number>();
  for (const c of elements) totals.set(c.name, (totals.get(c.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  const attributes = el.attributes
    .filter((a) => a.qname !== 'xmlns' && !a.qname.startsWith('xmlns:'))
    .map((a): V3Node => ({
      path: `${path}/@${a.qname}`,
      label: `@${a.qname}`,
      name: a.name,
      attribute: true,
      value: a.value,
      start: a.start,
      end: a.end,
      valueStart: a.valueStart,
      valueEnd: a.valueEnd,
      el,
      children: [],
    }));
  const text = textContent(el);
  const leaf = elements.length === 0 && text.trim() !== '';
  return {
    path,
    label,
    name: el.name,
    attribute: false,
    ...(leaf ? { value: text, valueStart: el.innerStart, valueEnd: el.innerEnd } : {}),
    start: el.start,
    end: el.end,
    el,
    children: [
      ...attributes,
      ...elements.map((c) => {
        const n = (seen.get(c.name) ?? 0) + 1;
        seen.set(c.name, n);
        const childLabel = totals.get(c.name)! > 1 ? `${c.name}[${n}]` : c.name;
        return build(c, `${path}/${childLabel}`, childLabel);
      }),
    ],
  };
}

/** Read a CDA document or HL7 v3 message. Only the XML and BSNs are checked, not the schema. */
export function parseV3(input: string): V3Result {
  const { root: xml, diagnostics } = parseXml(input);
  if (!xml) return { kind: 'other', root: undefined, main: undefined, diagnostics };
  const root = build(xml, xml.name, xml.name);
  let main: V3Node | undefined;
  let kind: V3Result['kind'] = 'other';
  for (const n of walk(root)) {
    if (n.attribute || n.el.ns !== V3_NS) continue;
    if (n.name === 'ClinicalDocument') kind = 'cda';
    else if (childElements(n.el, 'interactionId').length) kind = 'message';
    else {
      main ??= n;
      continue;
    }
    main = n;
    break;
  }
  for (const n of walk(root)) {
    if (!n.attribute || n.name !== 'extension' || !isBsn(n.el)) continue;
    if (isValidBsn(n.value!.padStart(9, '0'))) continue;
    diagnostics.push({
      severity: 'error',
      code: 'V3-NL-001',
      message: 'v3.bsn',
      params: { value: n.value! },
      path: n.path,
      start: n.start,
      end: n.end,
    });
  }
  return { kind, root, main, diagnostics };
}

export const isBsn = (el: XmlElement) => attribute(el, 'root') === BSN_OID;

export const elementTitle = (name: string, lang: Lang): string =>
  Object.hasOwn(ELEMENTS, name) ? ELEMENTS[name]![lang === 'nl' ? 0 : 1] : '';

/** `20261209101500+0100` → `2026-12-09 10:15:00 +0100`; undefined when it is not a point in time. */
export function formatTime(value: string): string | undefined {
  const m = /^(\d{4})(\d{2})?(\d{2})?(?:(\d{2})(\d{2})?(\d{2})?(?:\.\d+)?)?([+-]\d{4})?$/.exec(
    value,
  );
  if (!m) return undefined;
  const day = m.slice(1, 4).filter(Boolean).join('-');
  const time = m.slice(4, 7).filter(Boolean).join(':');
  return [day, time, m[7]].filter(Boolean).join(' ');
}

const CODE_ATTRIBUTES = new Set(['root', 'codeSystem']);

/** What a value means, as far as the message itself or a well-known identifier says so. */
export function meaningOf(n: V3Node, lang: Lang): string | undefined {
  if (n.attribute) {
    const v = n.value ?? '';
    if (CODE_ATTRIBUTES.has(n.name)) return Object.hasOwn(OIDS, v) ? OIDS[v] : undefined;
    if (n.name === 'code') return attribute(n.el, 'displayName');
    if (n.name === 'nullFlavor' && Object.hasOwn(NULL_FLAVORS, v)) {
      return NULL_FLAVORS[v]![lang === 'nl' ? 0 : 1];
    }
    if (n.name === 'value' && /time$/i.test(n.el.name)) return formatTime(v);
  }
  return undefined;
}

/** Short text for an element: its code, identifier, quantity or time. */
export function describe(n: V3Node, lang: Lang): string {
  if (n.attribute) return '';
  const a = (name: string) => attribute(n.el, name) ?? '';
  const nullFlavor = a('nullFlavor');
  if (nullFlavor) {
    const text = Object.hasOwn(NULL_FLAVORS, nullFlavor)
      ? NULL_FLAVORS[nullFlavor]![lang === 'nl' ? 0 : 1]
      : '';
    return text ? `${nullFlavor}: ${text}` : nullFlavor;
  }
  if (a('displayName') || a('code')) return a('displayName') || a('code');
  if (a('extension')) {
    const of = Object.hasOwn(OIDS, a('root')) ? OIDS[a('root')] : undefined;
    return of ? `${of} ${a('extension')}` : a('extension');
  }
  if (a('value')) {
    const time = /time$|^(low|high|center)$/i.test(n.name) ? formatTime(a('value')) : undefined;
    // Without a unit, `low value="20261209"` is a date rather than an amount.
    if (time && !a('unit') && a('value').length >= 8) return time;
    return [a('value'), a('unit') === '1' ? '' : a('unit')].filter(Boolean).join(' ');
  }
  if (n.name === 'name' || n.name === 'addr') return joined(n.el);
  if (n.name === 'section' || n.name === 'ClinicalDocument') {
    const title = childElements(n.el, 'title')[0];
    if (title) return tidy(textContent(title));
  }
  return '';
}

export const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The parts of a name or address with a space between them. */
export const joined = (el: XmlElement | undefined): string =>
  el ? tidy(el.children.map((c) => (c.kind === 'text' ? c.value : textContent(c))).join(' ')) : '';
