import { describe, expect, it } from 'vitest';
import { parseJson } from './json.js';
import { attribute, childElements, escapeXml, parseXml, textContent } from './xml.js';

const codes = (r: { diagnostics: { message: string }[] }) => r.diagnostics.map((d) => d.message);

describe('parseJson', () => {
  it('reads the same values as JSON.parse, with positions', () => {
    const input = ' {"a": ["x\\u00e9\\n\\"", -1.50e2, true, null], "b": {}} ';
    const { root, diagnostics } = parseJson(input);
    expect(diagnostics).toEqual([]);
    const a = root!.props[0]!.value;
    expect(a.items.map((i) => i.type)).toEqual(['string', 'number', 'boolean', 'null']);
    expect(a.items[0]!.value).toBe('xé\n"');
    expect(a.items[1]!.value).toBe('-1.50e2');
    expect(input.slice(a.items[1]!.start, a.items[1]!.end)).toBe('-1.50e2');
    expect(input.slice(root!.start, root!.end)).toBe(input.trim());
  });

  it('reports the place of a syntax error and keeps what was read', () => {
    const r = parseJson('{"a": 1, "b": {"c": 2 "d": 3}}');
    expect(codes(r)).toEqual(['markup.jsonExpected']);
    expect(r.diagnostics[0]!.start).toBe(22);
    expect(r.root!.props.map((p) => p.key)).toEqual(['a', 'b']);
    expect(codes(parseJson('{"a": "x'))).toEqual(['markup.jsonString']);
    expect(codes(parseJson('{"a": 1,}'))).toEqual(['markup.jsonExpected']);
    expect(codes(parseJson('{"a": 01}'))).toEqual(['markup.jsonExpected']);
    expect(codes(parseJson('{"a": 1, "a": 2}'))).toEqual(['markup.jsonDuplicate']);
    expect(codes(parseJson('{} x'))).toEqual(['markup.jsonTrailing']);
    expect(codes(parseJson('['.repeat(5000)))).toEqual(['markup.tooDeep']);
  });
});

describe('parseXml', () => {
  it('reads elements, namespaces, entities, CDATA and comments with positions', () => {
    const input =
      '<?xml version="1.0"?><!-- c --><h:a xmlns:h="urn:x" xmlns="urn:y" v="1 &lt; 2"><b>x &#233;<![CDATA[<&]]></b><c/></h:a>';
    const { root, diagnostics } = parseXml(input);
    expect(diagnostics).toEqual([]);
    expect([root!.name, root!.ns]).toEqual(['a', 'urn:x']);
    expect(attribute(root!, 'v')).toBe('1 < 2');
    const [b, c] = childElements(root!);
    expect([b!.ns, textContent(b!)]).toEqual(['urn:y', 'x é<&']);
    expect(input.slice(c!.start, c!.end)).toBe('<c/>');
    const v = root!.attributes.find((a) => a.name === 'v')!;
    expect(input.slice(v.valueStart, v.valueEnd)).toBe('1 &lt; 2');
  });

  it('never resolves a DOCTYPE or its entities', () => {
    const r = parseXml(
      '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd"><!ENTITY y "yy">]><a>&x;&y;</a>',
    );
    expect(codes(r)).toEqual(['markup.xmlDoctype', 'markup.xmlEntity', 'markup.xmlEntity']);
    expect(textContent(r.root!)).toBe('&x;&y;');
  });

  it('reports malformed XML and keeps what was read', () => {
    const r = parseXml('<a><b><c></b><d x=1/></a>');
    expect(codes(r)).toEqual(['markup.xmlUnclosed', 'markup.xmlQuote', 'markup.xmlUnclosed']);
    expect(r.root!.name).toBe('a');
    expect(codes(parseXml('<a></b></a>'))).toEqual(['markup.xmlUnopened']);
    expect(codes(parseXml('<a/><b/>'))).toEqual(['markup.xmlRoots']);
    expect(codes(parseXml('<x:a/>'))).toEqual(['markup.xmlPrefix']);
    expect(codes(parseXml('<a'))).toContain('markup.xmlTag');
    expect(codes(parseXml('hello'))).toEqual(['markup.xmlOutside']);
  });

  it('escapes text so that it reads back the same', () => {
    const value = 'a<b & "c"\n\'d\'';
    const { root } = parseXml(`<a v="${escapeXml(value)}"/>`);
    expect(attribute(root!, 'v')).toBe(value);
  });
});

describe('large input', () => {
  it('stays fast with very many keys or attributes', () => {
    const names = Array.from({ length: 50_000 }, (_, i) => `k${i}`);
    const start = performance.now();
    parseJson(`{${names.map((n) => `"${n}":1`).join(',')}}`);
    parseXml(`<a ${names.map((n) => `${n}="1"`).join(' ')}/>`);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
