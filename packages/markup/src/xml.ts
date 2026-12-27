import type { Diagnostic } from '@hl7-viewer/core';
import { MAX_DEPTH } from './json.js';

export interface XmlAttribute {
  /** Name without prefix. */
  name: string;
  qname: string;
  value: string;
  start: number;
  end: number;
  /** The value between the quotes. */
  valueStart: number;
  valueEnd: number;
}

export interface XmlText {
  kind: 'text';
  value: string;
  start: number;
  end: number;
}

export interface XmlElement {
  kind: 'element';
  /** Name without prefix. */
  name: string;
  qname: string;
  /** Namespace URI; empty when there is none. */
  ns: string;
  attributes: XmlAttribute[];
  children: (XmlElement | XmlText)[];
  start: number;
  end: number;
  /** Content between the start and end tag. */
  innerStart: number;
  innerEnd: number;
}

export interface XmlResult {
  root: XmlElement | undefined;
  diagnostics: Diagnostic[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const NAME = /[\p{L}_:][\p{L}\p{N}_:.-]*/uy;
const SPACE = /\s*/y;

export const attribute = (el: XmlElement, name: string): string | undefined =>
  el.attributes.find((a) => a.name === name)?.value;

export const childElements = (el: XmlElement, name?: string): XmlElement[] =>
  el.children.filter(
    (c): c is XmlElement => c.kind === 'element' && (name === undefined || c.name === name),
  );

/** All text inside an element, without markup. */
export const textContent = (el: XmlElement): string =>
  el.children.map((c) => (c.kind === 'text' ? c.value : textContent(c))).join('');

/** Every element depth-first, the given one included. */
export function* walkXml(el: XmlElement): Generator<XmlElement> {
  yield el;
  for (const c of el.children) if (c.kind === 'element') yield* walkXml(c);
}

export const escapeXml = (s: string): string =>
  s.replace(
    /[&<>"'\r\n\t]/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? `&#${c.charCodeAt(0)};`,
  );

/**
 * XML parser that keeps positions. A DOCTYPE is skipped and never processed: no external files, no
 * own entities. Never throws: it reports what is wrong and returns what could be read.
 */
export function parseXml(input: string): XmlResult {
  const diagnostics: Diagnostic[] = [];
  let pos = input.charCodeAt(0) === 0xfeff ? 1 : 0;
  let root: XmlElement | undefined;
  const stack: { el: XmlElement; scope: Map<string, string> }[] = [];

  const report = (
    message: string,
    start: number,
    end: number,
    params: Record<string, string> = {},
    severity: Diagnostic['severity'] = 'error',
  ) =>
    diagnostics.push({
      severity,
      code: `XML-${severity === 'info' ? '002' : '001'}`,
      message: `markup.${message}`,
      params,
      start: Math.min(start, input.length),
      end: Math.min(Math.max(end, start + 1), input.length),
    });

  const match = (re: RegExp): string => {
    re.lastIndex = pos;
    const m = re.exec(input)?.[0] ?? '';
    pos += m.length;
    return m;
  };

  const decode = (raw: string, at: number): string =>
    raw.includes('&')
      ? raw.replace(/&(?:#(\d+)|#x([\da-f]+)|([\w.-]+));|&/gi, (all, dec, hex, name, i) => {
          const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : undefined;
          if (code !== undefined && code <= 0x10ffff) return String.fromCodePoint(code);
          if (name && Object.hasOwn(ENTITIES, name)) return ENTITIES[name]!;
          report('xmlEntity', at + i, at + i + all.length, { entity: all });
          return all;
        })
      : raw;

  const text = (raw: string, start: number, cdata = false) => {
    const parent = stack.at(-1)?.el;
    if (!parent) {
      if (raw.trim()) report('xmlOutside', start, start + raw.length);
      return;
    }
    const value = cdata ? raw : decode(raw, start);
    if (raw) parent.children.push({ kind: 'text', value, start, end: start + raw.length });
  };

  /** Skip to just after `end`; false (and a finding) when it is missing. */
  const skip = (end: string, start: number): boolean => {
    const at = input.indexOf(end, pos);
    if (at < 0) {
      report('xmlUnclosed', start, start + 4, { tag: input.slice(start, start + 9) });
      pos = input.length;
      return false;
    }
    pos = at + end.length;
    return true;
  };

  const close = (el: XmlElement, innerEnd: number, end: number) => {
    el.innerEnd = innerEnd;
    el.end = end;
    stack.pop();
  };

  while (pos < input.length) {
    const start = pos;
    if (input[pos] !== '<') {
      const at = input.indexOf('<', pos);
      pos = at < 0 ? input.length : at;
      text(input.slice(start, pos), start);
      continue;
    }
    if (input.startsWith('<!--', pos)) {
      pos += 4;
      skip('-->', start);
      continue;
    }
    if (input.startsWith('<![CDATA[', pos)) {
      pos += 9;
      if (skip(']]>', start)) text(input.slice(start + 9, pos - 3), start + 9, true);
      continue;
    }
    if (input.startsWith('<?', pos)) {
      skip('?>', start);
      continue;
    }
    if (input.startsWith('<!', pos)) {
      // DOCTYPE, possibly with an internal subset between brackets.
      const subset = /<![^>[]*\[/y;
      subset.lastIndex = pos;
      if (subset.test(input)) pos = Math.max(pos, input.indexOf(']', pos));
      skip('>', start);
      report('xmlDoctype', start, pos, {}, 'info');
      continue;
    }
    if (input[pos + 1] === '/') {
      pos += 2;
      const qname = match(NAME);
      skip('>', start);
      const open = stack.map((s) => s.el.qname).lastIndexOf(qname);
      if (open < 0) {
        report('xmlUnopened', start, pos, { tag: qname });
        continue;
      }
      while (stack.length > open + 1) {
        const { el } = stack.at(-1)!;
        report('xmlUnclosed', el.start, el.innerStart, { tag: el.qname });
        close(el, start, start);
      }
      close(stack.at(-1)!.el, start, pos);
      continue;
    }

    pos++;
    const qname = match(NAME);
    if (!qname || stack.length >= MAX_DEPTH) {
      report(qname ? 'tooDeep' : 'xmlLt', start, start + 1);
      if (qname) break;
      text('<', start, true);
      continue;
    }
    const attributes: XmlAttribute[] = [];
    const names = new Set<string>();
    let selfClosing = false;
    for (;;) {
      match(SPACE);
      if (input.startsWith('/>', pos)) {
        selfClosing = true;
        pos += 2;
        break;
      }
      if (input[pos] === '>') {
        pos++;
        break;
      }
      const at = pos;
      const name = match(NAME);
      match(SPACE);
      if (!name || input[pos] !== '=') {
        report('xmlTag', at, at + 1, { tag: qname });
        const next = input.slice(pos).search(/[<>]/);
        pos = next < 0 ? input.length : pos + next + (input[pos + next] === '>' ? 1 : 0);
        break;
      }
      pos++;
      match(SPACE);
      const quote = input[pos];
      const end = quote === '"' || quote === "'" ? input.indexOf(quote, pos + 1) : -1;
      if (end < 0) {
        report('xmlQuote', at, pos, { attribute: name });
        const next = input.indexOf('>', pos);
        pos = next < 0 ? input.length : next + 1;
        break;
      }
      if (names.has(name)) {
        report('xmlDuplicate', at, end + 1, { attribute: name });
      }
      names.add(name);
      attributes.push({
        name: name.slice(name.indexOf(':') + 1),
        qname: name,
        value: decode(input.slice(pos + 1, end), pos + 1),
        start: at,
        end: end + 1,
        valueStart: pos + 1,
        valueEnd: end,
      });
      pos = end + 1;
    }

    const parent = stack.at(-1);
    let scope = parent?.scope ?? new Map<string, string>();
    const declared = attributes.filter((a) => a.qname === 'xmlns' || a.qname.startsWith('xmlns:'));
    if (declared.length) {
      scope = new Map(scope);
      for (const a of declared) scope.set(a.qname === 'xmlns' ? '' : a.name, a.value);
    }
    const colon = qname.indexOf(':');
    const prefix = colon < 0 ? '' : qname.slice(0, colon);
    if (prefix && prefix !== 'xml' && !scope.has(prefix)) {
      report('xmlPrefix', start, start + qname.length + 1, { prefix });
    }
    const el: XmlElement = {
      kind: 'element',
      name: qname.slice(colon + 1),
      qname,
      ns: scope.get(prefix) ?? '',
      attributes,
      children: [],
      start,
      end: pos,
      innerStart: pos,
      innerEnd: pos,
    };
    if (parent) parent.el.children.push(el);
    else if (root) {
      report('xmlRoots', start, pos);
      break;
    } else root = el;
    if (!selfClosing) stack.push({ el, scope });
  }
  while (stack.length) {
    const { el } = stack.at(-1)!;
    report('xmlUnclosed', el.start, el.innerStart, { tag: el.qname });
    close(el, input.length, input.length);
  }
  if (!root && !diagnostics.length) report('xmlEmpty', 0, 1);
  return { root, diagnostics };
}
