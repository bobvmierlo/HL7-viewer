import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { findEscapeProblems } from './escape.js';
import { checkPrimitive, isValidDate, isValidDateTime, isValidTime } from './primitives.js';
import { validateInput, validateMessage } from './validate.js';

const ref = await preloadAll();
const msg = (...lines: string[]) => lines.join('\r');
const codes = (input: string) =>
  validateInput(parseHl7v2(input), ref).messages.flatMap((m) =>
    m.diagnostics.map((d) => `${d.code} ${d.path ?? ''}`.trim()),
  );

const ADT = [
  'MSH|^~\\&|HIS|ZH|LAB|ZH|20261209101500||ADT^A04^ADT_A01|MSG1|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||0123456^^^ZH^PI||Jansen^Jan^^^^^L||19800101|M',
  'PV1|1|O',
];

describe('primitive datatypes', () => {
  it('checks dates and times', () => {
    expect(isValidDate('20261209')).toBe(true);
    expect(isValidDate('202612')).toBe(true);
    expect(isValidDate('20260230')).toBe(false);
    expect(isValidDate('2026-12-09')).toBe(false);
    expect(isValidTime('1015')).toBe(true);
    expect(isValidTime('2460')).toBe(false);
    expect(isValidDateTime('20261209101530.1234+0100')).toBe(true);
    expect(isValidDateTime('2026120910')).toBe(true);
    expect(isValidDateTime('20261340')).toBe(false);
    expect(isValidDateTime('20261209256000')).toBe(false);
  });

  it('checks numbers and sequence IDs', () => {
    expect(checkPrimitive('NM', '-8.5')).toBeUndefined();
    expect(checkPrimitive('NM', '8,5')?.message).toBe('invalidNumber');
    expect(checkPrimitive('SI', '-1')?.message).toBe('invalidSequence');
    expect(checkPrimitive('NM', '""')).toBeUndefined();
  });

  it('finds invalid escape sequences', () => {
    const enc = parseHl7v2('MSH|^~\\&|').messages[0]!.encoding;
    expect(findEscapeProblems('a\\F\\b\\X0D0A\\c\\.br\\', enc)).toEqual([]);
    expect(findEscapeProblems('a\\Q\\b', enc)[0]).toMatchObject({ kind: 'unknown', offset: 1 });
    expect(findEscapeProblems('a\\F', enc)[0]).toMatchObject({ kind: 'unterminated' });
  });
});

describe('validateMessage', () => {
  it('accepts a correct message', () => {
    expect(codes(msg(...ADT))).toEqual([]);
  });

  it('starts a new repetition when an optional group cannot be completed', () => {
    // The second ORC/OBR could start ORDER_DETAIL…PRIOR_RESULT.ORDER_PRIOR (which needs OBX);
    // it is the second ORDER.
    const input = msg(
      'MSH|^~\\&|EPD|ZIEKENHUIS|LIMS|LAB|20261209100500||OML^O21^OML_O21|OML0001|P|2.5.1|||AL|NE|NLD',
      'PID|1||999910012^^^NLMINBIZA^NNNLD||Visser&&Visser^Piet^J^^^^L||19521103|M',
      'PV1|1|O|POLI-INT^^^ZIEKENHUIS',
      'ORC|NW|ORD9001^EPD||GRP9001^EPD|||||20261209100500',
      'OBR|1|ORD9001^EPD||HB^Hemoglobine^L|||20261209100000',
      'ORC|NW|ORD9002^EPD||GRP9001^EPD|||||20261209100500',
      'OBR|2|ORD9002^EPD||FERR^Ferritine^L|||20261209100000',
    );
    const r = validateMessage(parseHl7v2(input).messages[0]!, ref);
    const structural = r.diagnostics.filter((d) => d.code.startsWith('HL7-STRUCT'));
    expect(structural.map((d) => `${d.code} ${d.path}`)).toEqual([]);
    const order = (i: number) => r.groups[i]!.find((g) => g.name === 'ORDER')!;
    expect(r.groups[5]!.map((g) => g.name)).toEqual(['ORDER']);
    expect(order(5).id).not.toBe(order(3).id);
    expect(order(6).id).toBe(order(5).id);
  });

  it('reports missing and misplaced segments', () => {
    const c = codes(msg(ADT[0]!, ADT[1]!, ADT[3]!, ADT[2]!));
    expect(c).toContain('HL7-STRUCT-001 EVN'); // PID missing after EVN
    expect(c).toContain('HL7-STRUCT-003 PID'); // and found later
  });

  it('reports segments that are not in the structure, ignores Z-segments', () => {
    const c = codes(msg(...ADT, 'ZPI|1|x', 'ORC|NW|1', 'XYZ|1'));
    expect(c).toContain('HL7-STRUCT-004 ORC');
    expect(c).toContain('HL7-STRUCT-005 XYZ');
    expect(c.some((x) => x.includes('ZPI'))).toBe(false);
  });

  it('accepts repeating groups and records group names', () => {
    const input = msg(
      'MSH|^~\\&|LAB|ZH|HIS|ZH|20261209||ORU^R01^ORU_R01|1|P|2.5.1',
      'PID|1||1^^^ZH^PI||Jansen^Piet',
      'OBR|1|||HB^Hb^L',
      'OBX|1|NM|HB^Hb^L||8.5||||||F',
      'OBR|2|||LEU^Leu^L',
      'OBX|1|NM|LEU^Leu^L||6||||||F',
    );
    const r = validateMessage(parseHl7v2(input).messages[0]!, ref);
    expect(r.diagnostics.map((d) => `${d.code} ${d.path}`)).toEqual([]);
    expect(r.structure).toBe('ORU_R01');
    expect(r.groups[3]!.map((g) => g.name)).toEqual([
      'PATIENT_RESULT',
      'ORDER_OBSERVATION',
      'OBSERVATION',
    ]);
    // The second order is a new occurrence of ORDER_OBSERVATION within the same patient result.
    expect(r.groups[4]![0]!.id).toBe(r.groups[3]![0]!.id);
    expect(r.groups[4]![1]!.id).not.toBe(r.groups[3]![1]!.id);
  });

  it('checks required fields, repetitions and lengths', () => {
    const c = codes(
      msg(
        ADT[0]!,
        ADT[1]!,
        `PID|1||||Jansen~Bakker||19800101|M|||||||||||||||||||||${'x'.repeat(30)}`,
        ADT[3]!,
      ),
    );
    expect(c).toContain('HL7-FIELD-001 PID-3');
    expect(c).not.toContain('HL7-FIELD-002 PID-5'); // PID-5 repeats
    expect(c).toContain('HL7-FIELD-003 PID-29'); // date/time of death: 26 characters
  });

  it('checks datatypes, tables and components', () => {
    const c = codes(
      msg(
        'MSH|^~\\&|A|B|C|D|2026120|x|ADT^A04|1|Q|2.5.1',
        ADT[1]!,
        'PID|1||1^^^ZH^PI||Jansen||19801301|Q',
        'PV1|1|O|||||||||||||||||^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^1',
      ),
    );
    expect(c).toContain('HL7-TYPE-004 MSH-7.1'); // 7-digit date/time
    expect(c).toContain('HL7-TYPE-004 PID-7.1'); // month 13
    expect(c).toContain('HL7-TYPE-006 MSH-11.1'); // processing ID Q (table 0103)
    expect(c).toContain('HL7-TYPE-006 PID-8'); // sex Q (table 0001, user-defined: info)
    expect(c).toContain('HL7-FIELD-006 PV1-19.33'); // CX has fewer components
  });

  it('checks coded values against the table only for HL7 coding systems', () => {
    const al1 = (code: string) => codes(msg(...ADT, `AL1|1|${code}|1^Pinda`));
    expect(al1('ZZ^Local^HL70127')).toContain('HL7-TYPE-006 AL1-2.1');
    expect(al1('ZZ^Local^LOCAL')).not.toContain('HL7-TYPE-006 AL1-2.1');
  });

  it('uses OBX-2 as the datatype of OBX-5', () => {
    const c = codes(
      msg(
        'MSH|^~\\&|LAB|ZH|HIS|ZH|20261209||ORU^R01^ORU_R01|1|P|2.5.1',
        'PID|1||1^^^ZH^PI||Jansen',
        'OBR|1',
        'OBX|1|NM|HB||8,5',
        'OBX|2|DT|D||20261209',
      ),
    );
    expect(c).toContain('HL7-TYPE-001 OBX-5');
    expect(c.some((x) => x.includes('OBX[2]-5'))).toBe(false);
  });

  it('reports version problems and unknown message types', () => {
    expect(codes('MSH|^~\\&|A|B|C|D|20261209||ADT^A04|1|P')).toContain('HL7-MSG-001 MSH-12');
    expect(codes(msg(...ADT).replace('|2.5.1', '|2.5.2'))).toContain('HL7-MSG-002 MSH-12');
    expect(codes('MSH|^~\\&|A|B|C|D|20261209||XYZ^Q99|1|P|2.5.1')).toContain('HL7-MSG-003 MSH-9');
  });

  it('gives paths that match the inspector tree', () => {
    const r = validateInput(
      parseHl7v2(msg(ADT[0]!, ADT[1]!, 'PID|1||1^^^ZH^QQ~2^^^ZH^PI||Jansen', ADT[3]!)),
      ref,
    );
    const d = r.messages[0]!.diagnostics.find((x) => x.code === 'HL7-TYPE-006')!;
    expect(d.path).toBe('PID-3[1].5');
    expect(d.messageIndex).toBe(0);
    const input = msg(ADT[0]!, ADT[1]!, 'PID|1||1^^^ZH^QQ~2^^^ZH^PI||Jansen', ADT[3]!);
    expect(input.slice(d.start, d.end)).toBe('QQ');
  });
});

describe('validateInput', () => {
  it('finds duplicate control IDs and wrong batch counts', () => {
    const input = msg(
      'FHS|^~\\&',
      'BHS|^~\\&',
      'MSH|^~\\&|A|B|C|D|20261209||ACK|1|P|2.5',
      'MSA|AA|1',
      'MSH|^~\\&|A|B|C|D|20261209||ACK|1|P|2.5',
      'MSA|AA|1',
      'BTS|3',
      'FTS|1',
    );
    const r = validateInput(parseHl7v2(input), ref);
    expect(r.messages[1]!.diagnostics.map((d) => d.code)).toContain('HL7-MSG-004');
    expect(r.input.map((d) => d.code)).toEqual(['HL7-MSG-005']);
    expect(r.input[0]!.params).toMatchObject({ expected: '3', actual: 2 });
  });

  it('validates every supported version without crashing', () => {
    for (const v of [
      '2.1',
      '2.2',
      '2.3',
      '2.3.1',
      '2.4',
      '2.5',
      '2.6',
      '2.7',
      '2.7.1',
      '2.8',
      '2.9',
    ]) {
      const r = validateInput(parseHl7v2(msg(...ADT).replace('|2.5.1', `|${v}`)), ref);
      expect(r.messages[0]!.version).toBe(v);
    }
  });
});

describe('message header', () => {
  const pid = 'PID|1||1^^^ZH^PI||Test^A';
  const adt = (type: string, version: string, enc = '^~\\&') =>
    msg(`MSH|${enc}|A|B|C|D|20261209||${type}|1|P|${version}`, 'EVN||20261209', pid, 'PV1|1|O');
  const find = (input: string, code: string, forced?: string) =>
    validateInput(parseHl7v2(input), ref, forced).messages[0]!.diagnostics.filter(
      (d) => d.code === code,
    );

  it('reports a missing MSH-9.3 with the structure used', () => {
    expect(find(adt('ADT^A01', '2.4'), 'HL7-MSG-006')).toMatchObject([
      { severity: 'info', path: 'MSH-9.3', params: { used: 'ADT_A01' } },
    ]);
    const v28 = adt('ADT^A01', '2.8');
    expect(find(v28, 'HL7-MSG-006')).toMatchObject([{ severity: 'warning' }]);
    expect(codes(v28).filter((c) => c.endsWith('MSH-9.3'))).toHaveLength(1);
    // MSH-9.3 does not exist yet in v2.3, and an acknowledgment may leave it out.
    expect(find(adt('ADT^A01', '2.3'), 'HL7-MSG-006')).toEqual([]);
    expect(find('MSH|^~\\&|A|B|C|D|20261209||ACK|1|P|2.4\rMSA|AA|1', 'HL7-MSG-006')).toEqual([]);
  });

  it('reports an MSH-9.3 that does not belong to the message type', () => {
    expect(find(adt('ADT^A01^ORU_R01', '2.5.1'), 'HL7-MSG-007')).toMatchObject([
      { severity: 'warning', params: { expected: 'ADT_A01', used: 'ORU_R01' } },
    ]);
    expect(find(adt('ADT^A01^XXX_X99', '2.5.1'), 'HL7-MSG-007')).toMatchObject([
      { params: { used: 'ADT_A01' } },
    ]);
    expect(find(adt('ADT^A04^ADT_A01', '2.5.1'), 'HL7-MSG-007')).toEqual([]);
  });

  it('gives one error for unusable separators in MSH-2', () => {
    for (const enc of ['^~^&', '^', '', 'HIS1']) {
      const [m] = validateInput(parseHl7v2(adt('ADT^A01^ADT_A01', '2.5.1', enc)), ref).messages;
      expect(m!.diagnostics, enc).toMatchObject([
        { severity: 'error', code: 'HL7-SYNTAX-007', path: 'MSH-2' },
      ]);
    }
    expect(find(adt('ADT^A01^ADT_A01', '2.5.1', '^~'), 'HL7-SYNTAX-007')).toMatchObject([
      { severity: 'info' },
    ]);
    expect(find(adt('ADT^A01^ADT_A01', '2.5.1', '^~\\&#'), 'HL7-SYNTAX-007')).toHaveLength(1);
    expect(find(adt('ADT^A01^ADT_A01', '2.7', '^~\\&#'), 'HL7-SYNTAX-007')).toEqual([]);
  });

  it('checks against a chosen version instead of MSH-12', () => {
    const input = adt('ADT^A01', '2.3');
    const r = validateInput(parseHl7v2(input), ref, '2.8').messages[0]!;
    expect(r.version).toBe('2.8');
    expect(find(input, 'HL7-MSG-006', '2.8')).toHaveLength(1);
  });
});
