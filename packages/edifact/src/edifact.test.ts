import { describe, expect, it } from 'vitest';
import {
  anonymiseEdifact,
  detectEdiPersonalData,
  EXAMPLE_MEDLAB,
  EXAMPLE_MEDRAD,
  EXAMPLE_MEDSPE,
  MESSAGE_DEFS,
  parseEdifact,
  resolveMessageDef,
  unescapeEdi,
  validateEdifact,
} from './index.js';

/** Deterministic pseudo-random numbers for repeatable tests. */
const seeded =
  (seed = 7) =>
  () =>
    ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const run = (input: string) => {
  const parsed = parseEdifact(input);
  const validation = validateEdifact(parsed);
  const all = [...parsed.diagnostics, ...validation.diagnostics];
  return { parsed, validation, all, codes: all.map((d) => d.code) };
};

const MEDREC = `UNH+1+MEDREC:3:2:OZ:REC32H'
BGM+DPM:MF+12345+9+NA'
DTM+137:202612101200:203'
S01+1'
NAD+MS+01234567:PHA:VEK++Apotheek Test'
S01+2'
NAD+MR+01234568:CGP:VEK++Huisarts'
S02+1+N'
RFF+SRI:A1'
S03+1'
PNA+PAT+123456:::PCL:LOC+++NAN:Jansen+NVN:Anna'
DTM+329:19900101:102'
PDI+2+9'
S05+1'
LIN+1+AFL'
CLI+MED+12345678:KNMP:ZI'
QTY+46:30'
DTM+7:20261210:102'
S07+1'
DSG+X+1'
UNT+21+1'`;

const MEDMUT = `UNH+1+MEDMUT:3:911:IT:MUT31'
BGM+ADM:MF:ITN+123'
DTM+137:202612101200:203'
NAD+SEN+500000001:CHO:VEK++Voorbeeldziekenhuis+Ziekenhuislaan:1+Ergensdorp++1234AB'
NAD+REC+H012345:CGP:LOC++Huisarts:AB+Dorpsstraat:2+Ergensdorp++1234AB'
PID+PAT+123456:PCL:LOC+100:Jansen:A::Anna+2'
DTM+BTH:19900101:102'
DTM+MDT:202612101000:203'
UNT+9+1'`;

describe('parseEdifact', () => {
  it('keeps exact offsets of segments, elements and components', () => {
    const input = "UNB+UNOA:1+A+B+261210:1015+REF'\nUNH+1+MEDVRI:1'\nUNT+2+1'\nUNZ+1+REF'";
    const { segments } = parseEdifact(input);
    expect(segments.map((s) => s.tag)).toEqual(['UNB', 'UNH', 'UNT', 'UNZ']);
    const unb = segments[0]!;
    expect(input.slice(unb.start, unb.end)).toBe('UNB+UNOA:1+A+B+261210:1015+REF');
    const date = unb.elements[3]!.repetitions[0]!.components[1]!;
    expect(input.slice(date.start, date.end)).toBe('1015');
  });

  it('reads UNA, the release character and explicit 3i nesting', () => {
    const input = 'UNA|*.? !UNB*UNOA|1*A*B*261210|1015*R!UNH*1*MEDLAB|1!OPB|1|1|6|1*Tijd?| 10?*00!';
    const r = parseEdifact(input);
    expect(r.delimiters).toMatchObject({
      component: '|',
      element: '*',
      segment: '!',
      release: '?',
    });
    const opb = r.segments.find((s) => s.tag === 'OPB')!;
    expect(opb.nesting).toEqual(['1', '1', '6', '1']);
    expect(unescapeEdi(opb.elements[0]!.raw, '?')).toBe('Tijd| 10*00');
  });

  it('accepts line breaks instead of the terminator, with a warning', () => {
    const r = parseEdifact('UNH+1+MEDVRI:1\nTXT+hallo\nUNT+3+1');
    expect(r.segments.map((s) => s.tag)).toEqual(['UNH', 'TXT', 'UNT']);
    expect(r.diagnostics.map((d) => d.code)).toContain('EDI-SYNTAX-003');
  });

  it('reports a missing UNT and segments outside a message', () => {
    const r = parseEdifact("UNB+UNOA:1+A+B+261210:1015+R'TXT+los'UNH+1+MEDVRI:1'TXT+x'UNZ+1+R'");
    expect(r.diagnostics.map((d) => d.code)).toEqual(
      expect.arrayContaining(['EDI-ENV-006', 'EDI-ENV-005']),
    );
  });

  it('uses repetition separators in syntax version 4', () => {
    const r = parseEdifact(
      "UNB+UNOC:4+A+B+20261210:1015+R'UNH+1+X:D:96A:UN'FTX+AAA+++a*b'UNT+3+1'UNZ+1+R'",
    );
    expect(r.syntaxVersion).toBe('4');
    expect(r.segments[2]!.elements[3]!.repetitions).toHaveLength(2);
  });
});

describe('definitions', () => {
  it('resolves 3i and UN-family messages from UNH', () => {
    expect(
      resolveMessageDef({ type: 'MEDLAB', version: '1', release: '', agency: '', assoc: '' })?.id,
    ).toBe('MEDLAB-1');
    expect(
      resolveMessageDef({
        type: 'MEDSPE',
        version: '3',
        release: '911',
        agency: 'IT',
        assoc: 'SPE31',
      })?.id,
    ).toBe('MEDSPE-3.1');
    expect(
      resolveMessageDef({
        type: 'MEDSPE',
        version: 'D',
        release: '911',
        agency: 'IT',
        assoc: 'SPE33',
      })?.id,
    ).toBe('MEDSPE-3.3');
    expect(
      resolveMessageDef({
        type: 'MEDREC',
        version: '3',
        release: '2',
        agency: 'OZ',
        assoc: 'REC32H',
      })?.id,
    ).toBe('MEDREC-3.2H');
    expect(
      resolveMessageDef({ type: 'ORDERS', version: 'D', release: '96A', agency: 'UN', assoc: '' }),
    ).toBeUndefined();
  });

  it('has a definition for every segment in every structure', () => {
    for (const def of MESSAGE_DEFS) {
      const walk = (nodes: (typeof def)['structure']): void => {
        for (const n of nodes) {
          if (n.kind === 'group') walk(n.children);
          else expect(def.segments[n.def ?? n.tag], `${def.id} ${n.def ?? n.tag}`).toBeDefined();
        }
      };
      walk(def.structure);
    }
  });
});

describe('validateEdifact', () => {
  it('MEDLAB: structure and contents match the guide', () => {
    const { validation, all } = run(EXAMPLE_MEDLAB);
    expect(validation.messages[0]!.def?.id).toBe('MEDLAB-1');
    expect(all.filter((d) => d.severity !== 'info')).toEqual([]);
    const bep = validation.messages[0]!.segments.find((s) => s.path === 'BEP[3]')!;
    expect(bep.groups.map((g) => g.name)).toEqual(['1', '2', '3']);
  });

  it('MEDSPE 3.1: structure and contents match the guide', () => {
    const { validation, all } = run(EXAMPLE_MEDSPE);
    expect(validation.messages[0]!.def?.id).toBe('MEDSPE-3.1');
    expect(all.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('MEDRAD: finds the missing sex and the short birth date parts', () => {
    const { codes, all } = run(EXAMPLE_MEDRAD);
    expect(all.filter((d) => d.severity === 'error').map((d) => d.path)).toEqual(['PID-2']);
    expect(codes.filter((c) => c === 'EDI-FORMAT-003')).toHaveLength(2);
  });

  it('MEDREC 3.2H and MEDMUT 3.1 examples have no errors', () => {
    for (const input of [MEDREC, MEDMUT]) {
      const { validation, all } = run(input);
      expect(validation.messages[0]!.def).toBeDefined();
      expect(all.filter((d) => d.severity === 'error')).toEqual([]);
    }
  });

  it('reports unexpected, unknown and missing segments', () => {
    const input = "UNH+1+MEDVRI:1'DET+26:12:10'GGA+Jansen'XYZ+1'TXT+a'UNT+5+1'";
    const { all } = run(input);
    const struct = all.filter((d) => d.code.startsWith('EDI-STRUCT'));
    expect(struct.map((d) => [d.message, d.params?.tag])).toEqual([
      ['edi.unexpectedSegment', 'GGA'],
      ['edi.unknownSegment', 'XYZ'],
      ['edi.missingSegment', 'GGA'],
    ]);
  });

  it('checks codes, formats, UNT reference and UNZ count', () => {
    const input =
      "UNB+UNOA:1+A+B+261210:1015+R'UNH+1+MEDMUT:1'ZKH+Ziekenhuis+:::Ergensdorp'PID+1990:01:01+X+Jansen'LOC+Afd 1'DET+26:12:10'SPE+Interne'MUT+VERHUIZING'UNT+9+2'UNZ+2+R'";
    const { codes, all } = run(input);
    expect(codes).toEqual(expect.arrayContaining(['EDI-CODE-001', 'EDI-ENV-002', 'EDI-ENV-003']));
    expect(all.find((d) => d.code === 'EDI-CODE-001' && d.path === 'PID-2')?.params?.value).toBe(
      'X',
    );
  });

  it('warns about wrong 3i nesting depth', () => {
    const input =
      "UNH+1+MEDRAD:1'ZKH+Z+:::Ergensdorp'PID+1990:01:01+M+Jansen'AFD+Radiologie'ARA+A. Arts'DET+26:12:10'OND:1+X'VRS:1+Y'UNT+9+1'";
    const { all } = run(input);
    expect(all.filter((d) => d.code === 'EDI-3I-001').map((d) => d.path)).toEqual(['ARA']);
  });

  it('notes an unknown message type without failing', () => {
    const { all } = run("UNH+1+ORDERS:D:96A:UN'BGM+220+1'UNT+3+1'");
    expect(all.map((d) => [d.severity, d.code])).toEqual([
      ['info', 'EDI-ENV-009'],
      ['info', 'EDI-DEF-001'],
    ]);
  });
});

describe('personal data', () => {
  it('detects and replaces patient data in 3i and UN-family messages', () => {
    for (const input of [EXAMPLE_MEDLAB, EXAMPLE_MEDSPE, EXAMPLE_MEDRAD, MEDREC]) {
      const parsed = parseEdifact(input);
      const validation = validateEdifact(parsed);
      expect(detectEdiPersonalData(parsed, validation)).toEqual(
        expect.arrayContaining(['name', 'birthdate']),
      );
      const out = anonymiseEdifact(input, parsed, validation, seeded());
      expect(out.replaced).toBeGreaterThan(2);
      expect(out.output).not.toMatch(/Testpatient|19900101|1990:0?1:0?1\+/);
      // The result is still valid EDIFACT with the same structure.
      const again = parseEdifact(out.output);
      expect(again.segments.map((s) => s.tag)).toEqual(parsed.segments.map((s) => s.tag));
    }
  });

  it('keeps BSN test numbers valid and reports free text', () => {
    const parsed = parseEdifact(EXAMPLE_MEDLAB);
    const validation = validateEdifact(parsed);
    const out = anonymiseEdifact(EXAMPLE_MEDLAB, parsed, validation, seeded());
    expect(out.output).toMatch(/\+BSN9999\d{5}'/);
    expect(out.freeText).toEqual(['OPB', 'OPU', 'COM']);
  });

  it('flags a real-looking BSN', () => {
    const input = "UNH+1+MEDSPE:3:911:IT:SPE31'NAD+PAT+123456782'UNT+3+1'";
    const parsed = parseEdifact(input);
    expect(detectEdiPersonalData(parsed, validateEdifact(parsed))).toContain('bsn');
  });
});

describe('unknown segments', () => {
  it('are reported, and a BSN in them is replaced', () => {
    const text = MEDREC.replace(/(UNT\+)/, "ZZZ+123456782+GeheimX'\n$1");
    const { parsed, validation } = run(text);
    const { output, freeText } = anonymiseEdifact(text, parsed, validation, seeded());
    expect(output).not.toContain('123456782');
    expect(freeText.some((p) => p.startsWith('ZZZ'))).toBe(true);
  });
});
