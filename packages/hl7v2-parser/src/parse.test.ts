import { describe, expect, it } from 'vitest';
import { getValue, parseHl7v2 } from './parse.js';
import { unescapeValue } from './escape.js';
import { formatPath } from './path.js';

const MSG = [
  'MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209101500||ADT^A04^ADT_A01|MSG0001|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||999999990^^^NLMINBIZA&2.16.840.1.113883.2.4.6.3&ISO^NNNLD~0123^^^ZKH^PI||Vries&de&Vries^Jan||19800101|M',
].join('\r');

describe('parseHl7v2', () => {
  const { messages, diagnostics } = parseHl7v2(MSG);
  const msg = messages[0]!;

  it('parses one message without diagnostics', () => {
    expect(messages).toHaveLength(1);
    expect(diagnostics).toEqual([]);
    expect(msg.segments.map((s) => s.id)).toEqual(['MSH', 'EVN', 'PID']);
  });

  it('treats MSH-1 and MSH-2 literally', () => {
    const msh = msg.segments[0]!;
    expect(msh.fields[0]).toMatchObject({ position: 1, raw: '|' });
    expect(msh.fields[1]).toMatchObject({ position: 2, raw: '^~\\&' });
    expect(msh.fields[1]!.repetitions).toHaveLength(1);
    expect(getValue(msg, 'MSH', 9, 2)).toBe('A04');
    expect(getValue(msg, 'MSH', 12)).toBe('2.5.1');
  });

  it('parses repetitions, components and subcomponents', () => {
    const pid3 = msg.segments[2]!.fields.find((f) => f.position === 3)!;
    expect(pid3.repetitions).toHaveLength(2);
    const authority = pid3.repetitions[0]!.components[3]!;
    expect(authority.subcomponents.map((s) => s.raw)).toEqual([
      'NLMINBIZA',
      '2.16.840.1.113883.2.4.6.3',
      'ISO',
    ]);
    const pid5 = msg.segments[2]!.fields.find((f) => f.position === 5)!;
    expect(pid5.repetitions[0]!.components[0]!.subcomponents.map((s) => s.raw)).toEqual([
      'Vries',
      'de',
      'Vries',
    ]);
  });

  it('keeps exact offsets into the input', () => {
    const pid3 = msg.segments[2]!.fields.find((f) => f.position === 3)!;
    const sub = pid3.repetitions[0]!.components[3]!.subcomponents[1]!;
    expect(MSG.slice(sub.start, sub.end)).toBe('2.16.840.1.113883.2.4.6.3');
    for (const seg of msg.segments)
      expect(MSG.slice(seg.start, seg.end).startsWith(seg.id)).toBe(true);
  });

  it('handles LF/CRLF, MLLP framing and trailing whitespace', () => {
    const input = '\u000b' + MSG.replaceAll('\r', '\r\n') + '\u001c\r';
    const r = parseHl7v2(input);
    expect(r.messages[0]!.segments).toHaveLength(3);
    expect(r.diagnostics).toEqual([]);
  });

  it('supports custom delimiters', () => {
    const r = parseHl7v2('MSH#*@!%#A#B\rPID#1##12*X%Y@34');
    const pid3 = r.messages[0]!.segments[1]!.fields.find((f) => f.position === 3)!;
    expect(pid3.repetitions.map((x) => x.raw)).toEqual(['12*X%Y', '34']);
    expect(pid3.repetitions[0]!.components[1]!.subcomponents.map((s) => s.raw)).toEqual(['X', 'Y']);
  });

  it('does not split on escaped delimiters', () => {
    const r = parseHl7v2('MSH|^~\\&|A\rNTE|1||a\\F\\b\\S\\c');
    const nte3 = r.messages[0]!.segments[1]!.fields.find((f) => f.position === 3)!;
    expect(nte3.repetitions[0]!.components).toHaveLength(1);
    expect(unescapeValue(nte3.raw, r.messages[0]!.encoding)).toBe('a|b^c');
  });

  it('splits multiple messages and collects batch segments', () => {
    const batch = [
      'FHS|^~\\&|X',
      'BHS|^~\\&|X',
      MSG,
      MSG.replace('MSG0001', 'MSG0002'),
      'BTS|2',
      'FTS|1',
    ].join('\r');
    const r = parseHl7v2(batch);
    expect(r.messages).toHaveLength(2);
    expect(r.batchSegments.map((s) => s.id)).toEqual(['FHS', 'BHS', 'BTS', 'FTS']);
    expect(getValue(r.messages[1]!, 'MSH', 10)).toBe('MSG0002');
  });

  it('reports text before the header and never throws', () => {
    const r = parseHl7v2('garbage\r' + MSG);
    expect(r.messages).toHaveLength(1);
    expect(r.diagnostics[0]).toMatchObject({ code: 'HL7-SYNTAX-002' });
    expect(parseHl7v2('nonsense').diagnostics.map((d) => d.code)).toContain('HL7-SYNTAX-000');
    expect(parseHl7v2('MSH').diagnostics[0]).toMatchObject({ code: 'HL7-SYNTAX-001' });
  });
});

describe('unescapeValue', () => {
  const enc = { field: '|', component: '^', repetition: '~', escape: '\\', subcomponent: '&' };
  it('decodes standard sequences', () => {
    expect(unescapeValue('\\F\\\\S\\\\T\\\\R\\\\E\\', enc)).toBe('|^&~\\');
    expect(unescapeValue('line1\\.br\\line2', enc)).toBe('line1\nline2');
    expect(unescapeValue('\\X4142\\', enc)).toBe('AB');
    expect(unescapeValue('\\H\\bold\\N\\', enc)).toBe('bold');
  });
  it('keeps unknown sequences visible', () => {
    expect(unescapeValue('\\Zabc\\', enc)).toBe('\\Zabc\\');
  });
});

describe('formatPath', () => {
  it('formats paths', () => {
    expect(formatPath({ segment: 'PID', field: 5 })).toBe('PID-5');
    expect(
      formatPath({ segment: 'PID', field: 3, repetition: 2, component: 4, subcomponent: 1 }),
    ).toBe('PID-3[2].4.1');
    expect(formatPath({ segment: 'OBX', segmentIndex: 3, field: 5, component: 1 })).toBe(
      'OBX[3]-5.1',
    );
  });
});
