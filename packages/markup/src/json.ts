import type { Diagnostic } from '@hl7-viewer/core';

/** A JSON value with its exact position; `input.slice(start, end)` is the raw text. */
export interface JsonNode {
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  start: number;
  end: number;
  /** Text of a primitive: decoded for a string, as written otherwise. */
  value: string;
  props: JsonProperty[];
  items: JsonNode[];
}

export interface JsonProperty {
  key: string;
  start: number;
  value: JsonNode;
}

export interface JsonResult {
  root: JsonNode | undefined;
  diagnostics: Diagnostic[];
}

/** Deeper than any real message; protects the call stack. */
export const MAX_DEPTH = 200;

const ESCAPES: Record<string, string> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

class Stop extends Error {}

/**
 * JSON parser that keeps positions, which `JSON.parse` does not. Never throws: at a syntax error it
 * reports where, and returns what was read up to there.
 */
export function parseJson(input: string): JsonResult {
  const diagnostics: Diagnostic[] = [];
  let pos = input.charCodeAt(0) === 0xfeff ? 1 : 0;

  const report = (message: string, start: number, end: number, params = {}) =>
    diagnostics.push({
      severity: 'error',
      code: `JSON-${message === 'jsonDuplicate' ? '002' : '001'}`,
      message: `markup.${message}`,
      params,
      start: Math.min(start, input.length),
      end: Math.min(Math.max(end, start + 1), input.length),
    });
  const fail = (message: string, start = pos, params = {}): never => {
    report(message, start, start + 1, params);
    throw new Stop();
  };
  const space = () => {
    while (pos < input.length && ' \t\r\n'.includes(input[pos]!)) pos++;
  };
  const expected = (what: string): never =>
    pos >= input.length
      ? fail('jsonEnd')
      : fail('jsonExpected', pos, { expected: what, found: input[pos]! });

  const string = (): string => {
    const start = pos++;
    let out = '';
    for (;;) {
      const ch = input[pos];
      if (ch === undefined || ch === '\n' || ch === '\r') return fail('jsonString', start);
      pos++;
      if (ch === '"') return out;
      if (ch !== '\\') {
        out += ch;
        continue;
      }
      const e = input[pos++] ?? '';
      const hex = input.slice(pos, pos + 4);
      if (e === 'u' && /^[\da-f]{4}$/i.test(hex)) {
        out += String.fromCharCode(parseInt(hex, 16));
        pos += 4;
      } else if (Object.hasOwn(ESCAPES, e)) out += ESCAPES[e];
      else return fail('jsonEscape', pos - 2, { sequence: `\\${e}` });
    }
  };

  const value = (parent: (n: JsonNode) => void, depth: number): void => {
    space();
    const node: JsonNode = { type: 'null', start: pos, end: pos, value: '', props: [], items: [] };
    const ch = input[pos];
    if (depth > MAX_DEPTH) fail('tooDeep');
    if (ch === '{' || ch === '[') {
      const close = ch === '{' ? '}' : ']';
      node.type = ch === '{' ? 'object' : 'array';
      node.end = input.length;
      // Attached before it is complete, so a syntax error further on keeps what was read.
      parent(node);
      pos++;
      space();
      const keys = new Set<string>();
      if (input[pos] !== close) {
        for (;;) {
          space();
          if (node.type === 'array') value((n) => node.items.push(n), depth + 1);
          else {
            if (input[pos] !== '"') expected('"');
            const start = pos;
            const key = string();
            if (keys.has(key)) {
              report('jsonDuplicate', start, pos, { key });
            }
            keys.add(key);
            space();
            if (input[pos] !== ':') expected(':');
            pos++;
            value((n) => node.props.push({ key, start, value: n }), depth + 1);
          }
          space();
          if (input[pos] === close) break;
          if (input[pos] !== ',') expected(`, ${close}`);
          pos++;
        }
      }
      pos++;
      node.end = pos;
      return;
    }
    if (ch === '"') {
      node.type = 'string';
      node.value = string();
    } else {
      const m = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])/.exec(
        input.slice(pos, pos + 400),
      );
      if (!m) return expected('{ [ " 0-9 true false null');
      node.type = m[0] === 'null' ? 'null' : /^[tf]/.test(m[0]) ? 'boolean' : 'number';
      node.value = node.type === 'null' ? '' : m[0];
      pos += m[0].length;
    }
    node.end = pos;
    parent(node);
  };

  let root: JsonNode | undefined;
  try {
    value((n) => (root = n), 0);
    space();
    if (pos < input.length) {
      report('jsonTrailing', pos, input.length);
    }
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
  }
  return { root, diagnostics };
}
