import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2, unescapeValue, DEFAULT_ENCODING } from '@hl7-viewer/hl7v2-parser';
import { validateInput, validateMessage } from '@hl7-viewer/hl7v2-validator';
import {
  splitStreet,
  anonymise,
  applyEdits,
  buildAck,
  cloverleafPath,
  compareInputs,
  compareMessages,
  detectPersonalData,
  escapeValue,
  fakeBsn,
  isValidBsn,
  parsePath,
  terserPath,
  toJson,
  toXml,
} from './index.js';

const ref = await preloadAll();

/** Deterministic random numbers for tests. */
function seeded(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    return s / 2 ** 31;
  };
}

const ADT = [
  'MSH|^~\\&|HIS|ZH|LAB|ZH|20261209101500||ADT^A04^ADT_A01|MSG1|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||123456782^^^NLMINBIZA^NNNLD~7654321^^^ZH^PI||Groot&de&Groot&van&Dijk^Margaretha^M^^^^L||19731231|F|||Lindenlaan&Lindenlaan&7^b^Utrecht^^3511AB^NL^H||030-1234567^PRN^PH~^NET^Internet^m.groot@example.com',
  'NK1|1|Groot^Pieter|SPO',
  'PV1|1|O|||||||||||||||||V12345',
  'NTE|1||Patiënt belde zelf',
].join('\r');

describe('escaping and edits', () => {
  it('escapes delimiters and line breaks', () => {
    const v = escapeValue('a|b^c&d~e\\f\ng', DEFAULT_ENCODING);
    expect(v).toBe('a\\F\\b\\S\\c\\T\\d\\R\\e\\E\\f\\.br\\g');
    expect(unescapeValue(v, DEFAULT_ENCODING)).toBe('a|b^c&d~e\\f\ng');
  });

  it('applies edits from the end', () => {
    expect(
      applyEdits('abcdef', [
        { start: 0, end: 1, text: 'X' },
        { start: 4, end: 6, text: 'YZW' },
      ]),
    ).toBe('XbcdYZW');
  });
});

describe('paths', () => {
  it('parses and converts paths', () => {
    const p = parsePath('OBX[2]-5[3].1.2')!;
    expect(p).toMatchObject({
      segment: 'OBX',
      segmentIndex: 2,
      field: 5,
      repetition: 3,
      component: 1,
      subcomponent: 2,
    });
    expect(terserPath(p)).toBe('/.OBX(1)-5(2)-1-2');
    expect(cloverleafPath(p)).toBe('0(0).OBX(1).#5(2).[0].[1]');
    expect(terserPath(parsePath('PID-5.1')!)).toBe('/.PID-5-1');
    expect(cloverleafPath(parsePath('PID')!)).toBe('0(0).PID(0)');
  });
});

describe('anonymise', () => {
  it('creates valid fake BSNs and checks the 11-proef', () => {
    expect(isValidBsn('123456782')).toBe(true);
    expect(isValidBsn('123456789')).toBe(false);
    const r = seeded();
    for (let i = 0; i < 20; i++) {
      const b = fakeBsn(r);
      expect(isValidBsn(b)).toBe(true);
      expect(b.startsWith('9999')).toBe(true);
    }
  });

  it('replaces personal data and keeps the structure', () => {
    const parsed = parseHl7v2(ADT);
    const { output, replaced, freeText } = anonymise(ADT, parsed, seeded());
    for (const s of [
      '123456782',
      '7654321',
      'Groot',
      'Margaretha',
      'Lindenlaan',
      'Utrecht',
      '3511AB',
      '1234567',
      'm.groot',
      'V12345',
      'Pieter',
    ]) {
      expect(output).not.toContain(s);
    }
    expect(replaced).toBeGreaterThan(10);
    expect(freeText).toEqual(['NTE-3']);
    // Same number of segments and fields; coded values and dates' years remain.
    const again = parseHl7v2(output);
    expect(again.messages[0]!.segments.map((s) => s.fields.length)).toEqual(
      parsed.messages[0]!.segments.map((s) => s.fields.length),
    );
    expect(output).toContain('^^^NLMINBIZA^NNNLD');
    expect(output).toMatch(/\|1973\d{4}\|F\|/);
    const bsn = /PID\|1\|\|(\d{9})/.exec(output)![1]!;
    expect(isValidBsn(bsn)).toBe(true);
    // Still a valid message.
    const v = validateInput(again, ref);
    expect(v.messages[0]!.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('uses the same replacement for the same value across messages', () => {
    const two = `${ADT}\r${ADT.replace('MSG1', 'MSG2')}`;
    const { output } = anonymise(two, parseHl7v2(two), seeded());
    const pids = output.split('\r').filter((l) => l.startsWith('PID'));
    expect(pids[0]).toBe(pids[1]);
  });

  it('detects personal data', () => {
    expect(detectPersonalData(parseHl7v2(ADT).messages)).toEqual(
      expect.arrayContaining(['name', 'birthdate', 'bsn', 'address', 'phone']),
    );
    expect(detectPersonalData(parseHl7v2(ADT.split('\r')[0]!).messages)).toEqual([]);
  });
});

describe('ACK', () => {
  const now = new Date(2026, 11, 9, 10, 30, 0);

  it('builds an AA acknowledgement with swapped applications', () => {
    const ack = buildAck(parseHl7v2(ADT).messages[0]!, { code: 'AA', now, controlId: 'A1' });
    const [msh, msa] = ack.split('\r');
    expect(msh).toMatch(
      /^MSH\|\^~\\&\|LAB\|ZH\|HIS\|ZH\|20261209103000[+-]\d{4}\|\|ACK\^A04\^ACK\|A1\|P\|2\.5\.1$/,
    );
    expect(msa).toBe('MSA|AA|MSG1');
  });

  it('adds ERR segments for findings, per version layout', () => {
    const input = ADT.replace('20261209101500||ADT', '2026120||ADT');
    const m = parseHl7v2(input).messages[0]!;
    const diags = validateMessage(m, ref).diagnostics.filter((d) => d.severity === 'error');
    const ack = buildAck(m, {
      code: 'AE',
      diagnostics: diags,
      describe: () => 'Ongeldige datum',
      now,
    });
    expect(ack).toContain('\rERR||MSH^1^7^1^1|102^Data type error^HL70357|E||||Ongeldige datum');

    const old = parseHl7v2(input.replace('|2.5.1', '|2.3')).messages[0]!;
    const ack23 = buildAck(old, {
      code: 'AE',
      diagnostics: validateMessage(old, ref).diagnostics.filter((d) => d.severity === 'error'),
      describe: () => 'x',
      now,
    });
    expect(ack23).toContain('MSA|AE|MSG1|x');
    expect(ack23).toContain('ERR|MSH^1^7^102&Data type error&HL70357');
    expect(ack23.split('\r')[0]).toContain('|ACK^A04|');
  });
});

describe('export', () => {
  const m = parseHl7v2(ADT).messages[0]!;
  const v = validateMessage(m, ref);
  const ctx = {
    defs: ref.versions.get('2.5.1')!,
    groups: v.groups,
    ...(v.structure ? { structure: v.structure } : {}),
  };

  it('writes the HL7 v2 XML encoding', () => {
    const xml = toXml(m, ctx);
    expect(xml).toContain('<ADT_A01 xmlns="urn:hl7-org:v2xml">');
    expect(xml).toContain('<MSH.1>|</MSH.1>');
    expect(xml).toContain('<MSH.2>^~\\&amp;</MSH.2>');
    expect(xml).toMatch(
      /<PID\.3>\s*<CX\.1>123456782<\/CX\.1>\s*<CX\.4>\s*<HD\.1>NLMINBIZA<\/HD\.1>/,
    );
    expect(xml).toMatch(/<XPN\.1>\s*<FN\.1>Groot<\/FN\.1>\s*<FN\.2>de<\/FN\.2>/);
    expect(xml).toContain('<NTE.3>Patiënt belde zelf</NTE.3>');
  });

  it('nests groups', () => {
    const oru = parseHl7v2(
      [
        'MSH|^~\\&|L|Z|H|Z|20261209||ORU^R01^ORU_R01|1|P|2.5.1',
        'PID|1||1',
        'OBR|1',
        'OBX|1|NM|HB||8',
        'OBX|2|NM|LEU||5',
      ].join('\r'),
    ).messages[0]!;
    const vv = validateMessage(oru, ref);
    const xml = toXml(oru, {
      defs: ref.versions.get('2.5.1')!,
      groups: vv.groups,
      structure: 'ORU_R01',
    });
    expect(xml.match(/<ORU_R01\.OBSERVATION>/g)).toHaveLength(2);
    expect(xml.match(/<ORU_R01\.ORDER_OBSERVATION>/g)).toHaveLength(1);
    expect(xml).toContain('<OBX.5>8</OBX.5>');
  });

  it('writes JSON with repetitions as arrays', () => {
    const json = toJson(m, ctx) as { segments: Array<Record<string, Record<string, unknown>>> };
    const pid = json.segments[2]!.PID!;
    expect(Array.isArray(pid['PID.3'])).toBe(true);
    expect(pid['PID.8']).toBe('F');
    expect(json).toMatchObject({ messageType: 'ADT^A04', version: '2.5.1', structure: 'ADT_A01' });
  });
});

describe('compare', () => {
  it('lists changed, added and removed values', () => {
    const b = ADT.replace('Margaretha', 'Grietje')
      .replace('|F|', '|M|')
      .replace('MSG1', 'MSG9')
      .replace('20261209101500||', '20261210000000||')
      .replace('\rNTE|1||Patiënt belde zelf', '');
    const d = compareMessages(parseHl7v2(ADT).messages[0]!, parseHl7v2(b).messages[0]!, {
      ignoreField: (s, f) => s === 'MSH' && (f === 7 || f === 10),
    });
    expect(d.rows).toEqual([
      expect.objectContaining({ kind: 'changed', path: 'PID-5.2', a: 'Margaretha', b: 'Grietje' }),
      expect.objectContaining({ kind: 'changed', path: 'PID-8', a: 'F', b: 'M' }),
      expect.objectContaining({ kind: 'removed', path: 'NTE' }),
    ]);
  });

  it('aligns inserted segments instead of shifting', () => {
    const lines = ADT.split('\r');
    const b = [...lines.slice(0, 3), 'PD1|||Huisarts', ...lines.slice(3)].join('\r');
    const d = compareMessages(parseHl7v2(ADT).messages[0]!, parseHl7v2(b).messages[0]!);
    expect(d.rows).toEqual([
      expect.objectContaining({ kind: 'added', path: 'PD1', b: 'PD1|||Huisarts' }),
    ]);
  });

  const ORU = [
    'MSH|^~\\&|LAB|ZH|EPD|ZH|20260101120000||ORU^R01^ORU_R01|1|P|2.5.1',
    'PID|1||1^^^ZH^PI||Test^A',
    'OBR|1|A1|B1|BL^Bloed^L',
  ];
  const HB = 'OBX|1|NM|HB^Hb^L||8.1|mmol/L|||||F';
  const LEUC = 'OBX|2|NM|LEUC^Leuco^L||12.4|10*9/L|||||F';
  const TROMB = 'OBX|3|NM|TROMB^Trombo^L||250|10*9/L|||||F';
  const rows = (a: string[], b: string[]) =>
    compareMessages(
      parseHl7v2([...ORU, ...a].join('\r')).messages[0]!,
      parseHl7v2([...ORU, ...b].join('\r')).messages[0]!,
    ).rows.map((r) => `${r.kind} ${r.path}`);

  it('pairs repeated segments on content, so a missing one is one difference', () => {
    expect(rows([HB, LEUC, TROMB], [LEUC, TROMB])).toEqual(['removed OBX']);
    // Renumbered set IDs only follow from the missing segment.
    expect(
      rows([HB, LEUC, TROMB], [LEUC.replace('|2|', '|1|'), TROMB.replace('|3|', '|2|')]),
    ).toEqual(['removed OBX']);
    expect(rows([LEUC, TROMB], [HB, LEUC, TROMB])).toEqual(['added OBX']);
  });

  it('still shows a changed value, a renamed code and a wrong set ID as a change', () => {
    expect(rows([HB, LEUC], [HB.replace('8.1', '7.9'), LEUC])).toEqual(['changed OBX-5']);
    expect(rows([HB, LEUC], [HB.replace('HB^', 'HGB^'), LEUC])).toEqual(['changed OBX-3.1']);
    expect(rows([HB, LEUC], [HB, LEUC.replace('|2|', '|7|')])).toEqual(['changed OBX[2]-1']);
  });

  it('pairs note lines on their text', () => {
    const nte = (n: number, text: string) => `NTE|${n}||${text}`;
    expect(rows([nte(1, 'a'), nte(2, 'b'), nte(3, 'c')], [nte(1, 'a'), nte(2, 'c')])).toEqual([
      'removed NTE[2]',
    ]);
  });

  it('compares inputs message by message', () => {
    const r = compareInputs(parseHl7v2(`${ADT}\r${ADT}`), parseHl7v2(ADT));
    expect(r.messages[0]!.diff!.rows).toEqual([]);
    expect(r.messages[1]).toMatchObject({ diff: null, onlyIn: 'a' });
  });
});

describe('robustness', () => {
  const leaky = [
    'MSH|^~\\&|A|B|C|D|20260101||ADT^A01^ADT_A01|1|P|2.5',
    'PID|1||1^^^X^PI||Smit^Jan^^SrX^BaronX||19500101|M|||||||||||||||GeboorteX',
    'NK1|1|Smit^Anna|||||||||||WerkX',
    'DG1|1||DiagnoseX',
    'OBR|1||||||||||||KlinischX',
    'OBX|1|ED|1||^application^pdf^Base64^PdfX',
    'OBX|2|NM|1||12',
    'OBX|3|PN|1||NaamX',
    'NTE|1||Bel over BSN 123456782.',
    'ZPI|1|123456782|ZetX',
  ].join('\r');

  it('replaces or reports everything that may be personal', () => {
    const parsed = parseHl7v2(leaky);
    expect(detectPersonalData(parsed.messages)).toContain('bsn');
    const { output, freeText } = anonymise(leaky, parsed, seeded());
    for (const gone of ['SrX', 'BaronX', 'GeboorteX', 'WerkX', '123456782']) {
      expect(output, gone).not.toContain(gone);
    }
    expect(freeText).toEqual(['DG1-3', 'OBR-13', 'OBX-5', 'OBX[3]-5', 'NTE-3', 'ZPI']);
    expect(parseHl7v2(output).diagnostics).toEqual(parsed.diagnostics);
  });

  it('leaves OIDs and longer numbers alone that contain a BSN', () => {
    const text = leaky.replace('ZetX', '1.2.123456782.4 0123456782 123456782-1');
    expect(anonymise(text, parseHl7v2(text), seeded()).output).toContain(
      '1.2.123456782.4 0123456782 123456782-1',
    );
  });

  it('answers a message with letters as separators', () => {
    const text = 'MSH|b~\\&|A|B|C|D|20260101||ADTbA01|1|P|2.5';
    for (const code of ['AA', 'AE'] as const) {
      expect(() =>
        buildAck(parseHl7v2(text).messages[0]!, {
          code,
          diagnostics: parseHl7v2(text).diagnostics,
        }),
      ).not.toThrow();
    }
  });

  it('writes no XML from the message as element names', () => {
    const text = 'MSH|^~\\&|A|B|C|D|20260101||ADT^A01^x><script/|1|P|2.5\rP<D|\u0001a';
    const m = parseHl7v2(text).messages[0]!;
    const xml = toXml(m, { defs: ref.versions.get('2.5')! });
    expect(xml).not.toContain('<script');
    expect(xml).not.toContain('\u0001');
  });
});

describe('splitStreet', () => {
  it('splits at the first house number', () => {
    expect(splitStreet('Lange Kerkstraat 12 a')).toEqual(['Lange Kerkstraat', '12 a']);
    expect(splitStreet('Plein 1945  7')).toEqual(['Plein', '1945  7']);
    expect(splitStreet('Kerkstraat')).toBeUndefined();
    expect(splitStreet('12 Kerkstraat')).toBeUndefined();
  });
});
