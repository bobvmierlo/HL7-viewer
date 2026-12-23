import type { Diagnostic } from '@hl7-viewer/core';
import { attribute, childElements, type JsonNode, type XmlElement } from '@hl7-viewer/markup';

/** An element as written in JSON or XML, in one shape for both. */
export interface RawItem {
  name: string;
  /** Set for a resource. */
  resourceType?: string;
  /** JSON: the `resourceType` property itself. */
  typeItem?: RawItem;
  /** Primitive value (or the XHTML of a narrative). */
  value?: string;
  /** JSON type of the value; absent for XML, where every value is an attribute. */
  json?: JsonNode['type'];
  /** Written as (part of) a JSON array. */
  array?: boolean;
  /** Written as an XML attribute (`id`, `url`), so without a place in the order of elements. */
  attribute?: boolean;
  start: number;
  end: number;
  valueStart?: number;
  valueEnd?: number;
  children: RawItem[];
}

export const FHIR_NS = 'http://hl7.org/fhir';
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

type Report = (d: Omit<Diagnostic, 'severity' | 'code'> & { code: string }) => void;

/** JSON object → element; `_name` (id and extensions of a primitive) joins `name`. */
export function fromJson(name: string, node: JsonNode, start: number, report: Report): RawItem {
  const item: RawItem = { name, start, end: node.end, children: [] };
  if (node.type !== 'object') {
    if (node.type !== 'array') {
      const quote = node.type === 'string' ? 1 : 0;
      Object.assign(item, {
        json: node.type,
        ...(node.type === 'null' ? {} : { value: node.value }),
        valueStart: node.start + quote,
        valueEnd: node.end - quote,
      });
    }
    return item;
  }
  item.json = 'object';
  const extras = new Map(
    node.props.filter((p) => p.key.startsWith('_')).map((p) => [p.key.slice(1), p]),
  );
  const add = (key: string, propStart: number, value: JsonNode | undefined, extra?: JsonNode) => {
    const isArray = value?.type === 'array' || extra?.type === 'array';
    const values = value?.type === 'array' ? value.items : value ? [value] : [];
    const more = extra?.type === 'array' ? extra.items : extra ? [extra] : [];
    if (isArray && !values.length && !more.length) {
      const at = (value ?? extra)!;
      report({ code: 'FHIR-011', message: 'fhir.empty', params: { name: key }, ...span(at) });
    }
    for (let i = 0; i < Math.max(values.length, more.length); i++) {
      const v = values[i] ?? more[i]!;
      const child = fromJson(key, v, isArray ? v.start : propStart, report);
      if (isArray) child.array = true;
      if (values[i] && more[i]?.type === 'object') {
        child.children.push(...fromJson(key, more[i]!, more[i]!.start, report).children);
      }
      if (child.json === 'null' && !child.children.length) {
        report({ code: 'FHIR-011', message: 'fhir.null', params: { name: key }, ...span(v) });
      }
      item.children.push(child);
    }
  };
  for (const p of node.props) {
    if (p.key === 'resourceType') {
      item.resourceType = p.value.value;
      item.typeItem = fromJson(p.key, p.value, p.start, report);
    } else if (p.key.startsWith('_')) {
      const main = p.key.slice(1);
      if (!node.props.some((q) => q.key === main)) add(main, p.start, undefined, p.value);
    } else add(p.key, p.start, p.value, extras.get(p.key)?.value);
  }
  if (!node.props.length) {
    report({ code: 'FHIR-011', message: 'fhir.empty', params: { name }, ...span(node) });
  }
  return item;
}

const span = ({ start, end }: { start: number; end: number }) => ({ start, end });

/** XML element → element; attributes `value`, `id` and `url` get their JSON place. */
export function fromXml(el: XmlElement, input: string, report: Report): RawItem {
  const item: RawItem = { name: el.name, start: el.start, end: el.end, children: [] };
  if (el.ns === XHTML_NS) {
    return {
      ...item,
      value: input.slice(el.start, el.end),
      valueStart: el.start,
      valueEnd: el.end,
    };
  }
  for (const a of el.attributes) {
    if (a.qname === 'xmlns' || a.qname.includes(':')) continue;
    const place = { valueStart: a.valueStart, valueEnd: a.valueEnd, value: a.value };
    if (a.name === 'value') Object.assign(item, place);
    else
      item.children.push({
        name: a.name,
        start: a.start,
        end: a.end,
        attribute: true,
        children: [],
        ...place,
      });
  }
  for (const c of el.children) {
    if (c.kind === 'text') {
      if (c.value.trim()) {
        report({ code: 'FHIR-011', message: 'fhir.text', params: { name: el.name }, ...span(c) });
      }
      continue;
    }
    item.children.push((isResourceName(c) ? resource : fromXml)(c, input, report));
  }
  // <resource><Patient>…</Patient></resource>: the resource itself takes the place of its wrapper.
  const only = childElements(el);
  if (only.length === 1 && isResourceName(only[0]!) && attribute(el, 'value') === undefined) {
    return { ...item.children.at(-1)!, name: el.name, start: el.start, end: el.end };
  }
  return item;
}

const isResourceName = (el: XmlElement) => /^[A-Z]/.test(el.name) && el.ns === FHIR_NS;

export const resource = (el: XmlElement, input: string, report: Report): RawItem => ({
  ...fromXml(el, input, report),
  resourceType: el.name,
});
