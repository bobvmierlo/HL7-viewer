import { describe, expect, it } from 'vitest';
import {
  anonymiseV3,
  describe as describeNode,
  detectV3PersonalData,
  EXAMPLE_CDA,
  EXAMPLE_V3,
  formatTime,
  meaningOf,
  parseV3,
  summarise,
  walk,
} from './index.js';

const seeded = () => {
  let x = 7;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
};
const at = (r: ReturnType<typeof parseV3>, path: string) =>
  [...walk(r.root!)].find((n) => n.path === path)!;
const values = (r: ReturnType<typeof parseV3>) =>
  Object.fromEntries(summarise(r).items.map((i) => [i.key, i.value]));

describe('parseV3', () => {
  it('reads a CDA document with its summary and sections', () => {
    const r = parseV3(EXAMPLE_CDA);
    expect([r.kind, r.diagnostics]).toEqual(['cda', []]);
    const s = summarise(r);
    expect(s.title).toBe('Specialistenbrief cardiologie');
    expect(values(r)).toEqual({
      type: 'Summary of episode note',
      id: 'BRIEF-0001',
      time: '2026-12-09 14:30:00 +0100',
      patient: 'Jan de Vries',
      birthDate: '1980-01-01',
      gender: 'Man',
      bsn: '999999990',
      author: 'dr. A. Cardioloog, Voorbeeldziekenhuis',
      custodian: 'Voorbeeldziekenhuis',
    });
    expect(s.sections.map((x) => x.title)).toEqual(['Anamnese', 'Metingen']);
  });

  it('gives paths, positions and meanings', () => {
    const r = parseV3(EXAMPLE_CDA);
    const id = at(r, 'ClinicalDocument/recordTarget/patientRole/id[1]');
    expect(describeNode(id, 'nl')).toBe('BSN 999999990');
    const root = id.children.find((c) => c.name === 'root')!;
    expect(meaningOf(root, 'nl')).toBe('BSN');
    expect(EXAMPLE_CDA.slice(root.valueStart, root.valueEnd)).toBe(root.value);
    const value = [...walk(r.root!)].find((n) => n.name === 'value' && !n.attribute)!;
    expect(describeNode(value, 'nl')).toBe('142 mm[Hg]');
    expect(formatTime('20261209')).toBe('2026-12-09');
    expect(formatTime('142')).toBeUndefined();
  });

  it('finds the interaction inside a SOAP envelope', () => {
    const r = parseV3(EXAMPLE_V3);
    expect([r.kind, r.main?.name]).toEqual(['message', 'PRPA_IN201305UV02']);
    expect(values(r)).toMatchObject({
      interaction: 'PRPA_IN201305UV02',
      sender: 'EPD',
      receiver: 'Patiëntindex',
    });
  });

  it('reports malformed XML and an invalid BSN', () => {
    const r = parseV3(EXAMPLE_CDA.replace('999999990', '999999991').replace('</title>', ''));
    expect(r.diagnostics.map((d) => d.code)).toEqual(['XML-001', 'V3-NL-001']);
  });
});

describe('personal data', () => {
  it('is replaced for the patient, not for the staff', () => {
    const text = EXAMPLE_CDA.replace('999999990', '111222333');
    const r = parseV3(text);
    expect(detectV3PersonalData(r).sort()).toEqual([
      'address',
      'birthdate',
      'bsn',
      'name',
      'phone',
    ]);
    const out = anonymiseV3(text, r, seeded());
    expect(out.output).not.toMatch(
      /111222333|0123456|>Jan<|>Vries<|19800101|Dorpsstraat|1234AB|31201234567/,
    );
    expect(out.output).toContain('Cardioloog');
    expect(out.output).toContain('Voorbeeldziekenhuis');
    expect(parseV3(out.output).diagnostics).toEqual([]);
    expect(out.freeText).toHaveLength(3); // the document title and two text blocks
  });

  it('is replaced in the search terms of a query', () => {
    const r = parseV3(EXAMPLE_V3);
    expect(detectV3PersonalData(r).sort()).toEqual(['birthdate', 'name']);
    const out = anonymiseV3(EXAMPLE_V3, r, seeded()).output;
    expect(out).not.toMatch(/>Vries<|>Jan<|19800101/);
    expect(out).toContain('Patiëntindex');
  });
});

describe('contacts in a CDA document', () => {
  it('are replaced, and titles and results are reported', () => {
    const text = `<ClinicalDocument xmlns="urn:hl7-org:v3"><title>Brief over JansenX</title>
<participant typeCode="IND"><associatedEntity classCode="NOK"><telecom value="tel:0612345678"/><associatedPerson><name><given>AnnaX</given><family>JansenX</family><suffix>SrX</suffix></name></associatedPerson></associatedEntity></participant>
<participant typeCode="IND"><associatedEntity classCode="PROV"><associatedPerson><name>ArtsX</name></associatedPerson></associatedEntity></participant>
<component><observation><value>Zoon 123456782 belde</value></observation></component></ClinicalDocument>`;
    const { output, freeText } = anonymiseV3(text, parseV3(text), seeded());
    for (const gone of ['0612345678', 'AnnaX', 'SrX', '<family>JansenX', '123456782']) {
      expect(output, gone).not.toContain(gone);
    }
    expect(output).toContain('ArtsX');
    expect(freeText).toEqual([
      'ClinicalDocument/title',
      'ClinicalDocument/component/observation/value',
    ]);
  });
});
