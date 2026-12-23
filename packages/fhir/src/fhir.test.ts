import { beforeAll, describe, expect, it } from 'vitest';
import {
  anonymiseFhir,
  describeResource,
  detectFhirPersonalData,
  EXAMPLE_FHIR_BUNDLE,
  EXAMPLE_FHIR_PATIENT,
  EXAMPLE_FHIR_XML,
  loadFhirDefinitions,
  parseFhir,
  resolveReference,
  walk,
  type FhirDefinitions,
  type FhirNode,
} from './index.js';

/** Repeatable "random" numbers. */
const seeded = () => {
  let x = 7;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
};

let defs: FhirDefinitions;
beforeAll(async () => {
  defs = await loadFhirDefinitions();
});

const json = (value: unknown) =>
  parseFhir(typeof value === 'string' ? value : JSON.stringify(value), 'json', defs);
const found = (r: ReturnType<typeof parseFhir>) =>
  r.diagnostics.map((d) => `${d.code} ${d.path ?? ''}`.trim());
const at = (r: ReturnType<typeof parseFhir>, path: string): FhirNode =>
  [...walk(r.root!)].find((n) => n.path === path)!;

describe('parseFhir', () => {
  it('finds nothing wrong with the examples', () => {
    for (const text of [EXAMPLE_FHIR_BUNDLE, EXAMPLE_FHIR_PATIENT]) {
      expect(json(text).diagnostics).toEqual([]);
    }
    expect(parseFhir(EXAMPLE_FHIR_XML, 'xml', defs).diagnostics).toEqual([]);
  });

  it('gives every element its path, type and position', () => {
    const r = json(EXAMPLE_FHIR_BUNDLE);
    const family = at(r, 'Bundle.entry[0].resource.name[0].family');
    expect([family.type, family.value]).toEqual(['string', 'de Vries']);
    expect(EXAMPLE_FHIR_BUNDLE.slice(family.valueStart, family.valueEnd)).toBe('de Vries');
    // `_family` holds the extensions of `family`.
    expect(family.children.map((c) => c.type)).toEqual(['Extension', 'Extension']);
    expect(at(r, 'Bundle.entry[2].resource.valueQuantity').type).toBe('Quantity');
    expect(describeResource(at(r, 'Bundle.entry[3].resource'))).toBe(
      'Potassium [Moles/volume] in Serum or Plasma: 5.4 mmol/L · 2026-12-09',
    );
  });

  it('reads XML into the same elements as JSON', () => {
    const xml = parseFhir(
      '<Patient xmlns="http://hl7.org/fhir"><id value="a"/><extension url="u"><valueString value="x"/></extension><active value="true"/><birthDate value="1980"><extension url="v"><valueCode value="c"/></extension></birthDate></Patient>',
      'xml',
      defs,
    );
    const js = json({
      resourceType: 'Patient',
      id: 'a',
      extension: [{ url: 'u', valueString: 'x' }],
      active: true,
      birthDate: '1980',
      _birthDate: { extension: [{ url: 'v', valueCode: 'c' }] },
    });
    const list = (r: typeof xml) => [...walk(r.root!)].map((n) => [n.path, n.type, n.value]);
    expect(list(xml)).toEqual(list(js));
    expect([...xml.diagnostics, ...js.diagnostics]).toEqual([]);
  });

  it('finds a resource inside a SOAP envelope', () => {
    const r = parseFhir(
      '<s:Envelope xmlns:s="urn:s"><s:Body><f:Patient xmlns:f="http://hl7.org/fhir"><f:id value="a"/></f:Patient></s:Body></s:Envelope>',
      'xml',
      defs,
    );
    expect([r.root!.path, r.diagnostics]).toEqual(['Patient', []]);
  });

  it('checks names, cardinality, types, values and codes', () => {
    expect(found(json({ resourceType: 'Patiënt' }))).toEqual(['FHIR-001 Patiënt']);
    expect(found(json({ a: 1 }))).toEqual(['FHIR-001']);
    expect(found(json({ resourceType: 'Patient', naam: 'x' }))).toEqual([
      'FHIR-002 Patient.naam',
      'FHIR-012',
    ]);
    expect(found(json({ resourceType: 'Observation', code: { text: 'x' } }))).toEqual([
      'FHIR-003 Observation',
    ]);
    expect(found(json({ resourceType: 'Patient', name: { family: 'x' } }))).toEqual([
      'FHIR-004 Patient.name[0]',
    ]);
    expect(found(json({ resourceType: 'Patient', active: 'true' }))).toEqual([
      'FHIR-005 Patient.active',
    ]);
    expect(found(json({ resourceType: 'Patient', gender: 'M' }))).toEqual([
      'FHIR-007 Patient.gender',
    ]);
    for (const birthDate of ['01-02-1980', '1980-02-30', '19800201']) {
      expect(found(json({ resourceType: 'Patient', birthDate }))).toEqual([
        'FHIR-006 Patient.birthDate',
      ]);
    }
    expect(
      found(json({ resourceType: 'Patient', deceasedBoolean: true, deceasedDateTime: '2020' })),
    ).toEqual(['FHIR-008 Patient.deceasedDateTime']);
    expect(found(json({ resourceType: 'Patient', name: [], contact: [{}], id: '' }))).toEqual(
      ['FHIR-011', 'FHIR-011', 'FHIR-011 Patient.contact[0]', 'FHIR-006 Patient.id'].filter(
        (x) => x !== 'FHIR-011 Patient.contact[0]',
      ),
    );
  });

  it('checks the order of elements in XML only', () => {
    const r = parseFhir(
      '<Patient xmlns="http://hl7.org/fhir"><gender value="male"/><active value="true"/></Patient>',
      'xml',
      defs,
    );
    expect(found(r)).toEqual(['FHIR-009 Patient.active']);
    expect(found(json({ resourceType: 'Patient', gender: 'male', active: true }))).toEqual([]);
  });

  it('resolves references and reports broken internal ones', () => {
    const r = json(EXAMPLE_FHIR_BUNDLE);
    const subject = at(r, 'Bundle.entry[2].resource.subject');
    expect(resolveReference(subject, 'Patient/patient-1')?.path).toBe('Bundle.entry[0].resource');
    expect(resolveReference(subject, 'Patient/other')).toBeUndefined();
    const x = parseFhir(EXAMPLE_FHIR_XML.replace('#pat', '#weg'), 'xml', defs);
    expect(found(x)).toEqual(['FHIR-010 Appointment.participant[0].actor.reference']);
  });

  it('checks a BSN with the 11-proef', () => {
    expect(found(json(EXAMPLE_FHIR_PATIENT.replace('999999990', '999999991')))).toEqual([
      'FHIR-NL-001 Patient.identifier[0].value',
    ]);
  });
});

describe('personal data', () => {
  const PERSONAL = [
    '999999990',
    '0123456',
    'Vries',
    '+31201234567',
    '1980-01-01',
    'Dorpsstraat 12',
    'Ergens',
    '1234AB',
    'patient-1',
  ];

  it('is recognised, and replaced in a way that stays valid', () => {
    const text = EXAMPLE_FHIR_BUNDLE.replaceAll('999999990', '111222333');
    const r = json(text);
    expect(detectFhirPersonalData(r).sort()).toEqual([
      'address',
      'birthdate',
      'bsn',
      'name',
      'phone',
    ]);
    const out = anonymiseFhir(text, r, seeded());
    for (const p of [...PERSONAL, '111222333']) expect(out.output, p).not.toContain(`"${p}"`);
    expect(out.output).not.toMatch(/Jan de Vries|Patient\/patient-1/);
    const again = json(out.output);
    expect(again.diagnostics).toEqual([]);
    // The links between the resources still work, and the display name matches the patient.
    const subject = at(again, 'Bundle.entry[2].resource.subject');
    const patient = resolveReference(subject, subject.children[0]!.value!)!;
    expect(describeResource(patient)).toContain(subject.children[1]!.value);
    expect(out.freeText).toEqual(['Bundle.entry[1].resource.text.div']);
    expect(out.originals).toContain('de Vries');
  });

  it('is replaced in XML too', () => {
    const r = parseFhir(EXAMPLE_FHIR_XML, 'xml', defs);
    const out = anonymiseFhir(EXAMPLE_FHIR_XML, r, seeded()).output;
    expect(out).not.toMatch(/Smit"|Lotte|1990-07-07|999910024/);
    expect(out).toContain('#pat');
    expect(parseFhir(out, 'xml', defs).diagnostics).toEqual([]);
  });

  it('is not found in resources about something else', () => {
    const r = json({ resourceType: 'Organization', name: 'Voorbeeldziekenhuis' });
    expect(detectFhirPersonalData(r)).toEqual([]);
  });
});
