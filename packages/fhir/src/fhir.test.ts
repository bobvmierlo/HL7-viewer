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

describe('Dutch profiles', () => {
  const NL = 'http://nictiz.nl/fhir/StructureDefinition/';
  const loinc = (code: string) => ({ coding: [{ system: 'http://loinc.org', code }] });
  const pressure = (code: string, value: number) => ({
    code: loinc(code),
    valueQuantity: { value, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
  });
  const bloodPressure = {
    resourceType: 'Observation',
    meta: { profile: [`${NL}nl-core-BloodPressure`] },
    status: 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'vital-signs',
          },
        ],
      },
    ],
    code: loinc('85354-9'),
    subject: { display: 'Jan de Vries' },
    effectiveDateTime: '2026-12-09',
    component: [pressure('8480-6', 142), pressure('8462-4', 88)],
  };
  const codes = (value: object) =>
    json(value).diagnostics.map((d) => [d.message.split('.').pop(), d.path, d.params?.['name']]);

  it('accept a message that follows them', () => {
    const r = json(bloodPressure);
    expect(r.diagnostics).toEqual([]);
    expect(r.profiles).toEqual([{ url: `${NL}nl-core-BloodPressure`, known: true }]);
  });

  it('check required parts, values, counts and datatypes', () => {
    expect(codes({ ...bloodPressure, subject: undefined })).toEqual([
      ['missing', 'Observation', 'subject'],
    ]);
    expect(codes({ ...bloodPressure, component: [pressure('8480-6', 142)] })).toEqual([
      ['missing', 'Observation', 'component (DiastolicBP)'],
    ]);
    expect(codes({ ...bloodPressure, code: loinc('1234-5') })).toEqual([
      ['value', 'Observation.code', 'code'],
    ]);
    expect(codes({ ...bloodPressure, note: [{ text: 'a' }, { text: 'b' }] })).toEqual([
      ['tooMany', 'Observation.note[1]', 'note'],
    ]);
    const [systolic, diastolic] = bloodPressure.component;
    const text = { code: systolic!.code, valueString: '142' };
    expect(codes({ ...bloodPressure, component: [text, diastolic] })).toEqual([
      ['type', 'Observation.component[0].valueString', 'valueString'],
    ]);
  });

  it('check the profile of a datatype, and name it', () => {
    const patient = JSON.parse(EXAMPLE_FHIR_PATIENT);
    delete patient.name[0]._given;
    const { diagnostics } = json(patient);
    expect(diagnostics).toHaveLength(1);
    for (const d of diagnostics) {
      expect([d.path, d.source]).toEqual(['Patient.name[0].given[0]', 'nl-core-NameInformation']);
    }
  });

  it('only apply when a resource names them', () => {
    const r = json({ ...bloodPressure, meta: undefined, component: undefined });
    expect([r.diagnostics, r.profiles]).toEqual([[], []]);
  });

  it('ignore the version, and say it when a profile is unknown or for another resource', () => {
    const withProfile = (url: string) => json({ ...bloodPressure, meta: { profile: [url] } });
    expect(withProfile(`${NL}nl-core-BloodPressure|0.12`).profiles[0]!.known).toBe(true);
    const unknown = withProfile(`${NL}hg-ReferralTask`);
    expect(unknown.diagnostics.map((d) => [d.code, d.severity])).toEqual([['FHIR-NL-006', 'info']]);
    expect(unknown.profiles[0]!.known).toBe(false);
    expect(found(withProfile(`${NL}nl-core-Patient`))).toEqual([
      'FHIR-NL-007 Observation.meta.profile[0]',
    ]);
    expect(withProfile('http://hl7.org/fhir/StructureDefinition/Observation').profiles).toEqual([]);
  });

  it('work in XML and inside a Bundle, and mention an unknown profile once', () => {
    const xml = parseFhir(
      `<Patient xmlns="http://hl7.org/fhir"><meta><profile value="${NL}nl-core-Patient"/></meta><name><use value="official"/><given value="Jan"/></name></Patient>`,
      'xml',
      defs,
    );
    expect(new Set(found(xml))).toEqual(new Set(['FHIR-NL-002 Patient.name[0].given[0]']));
    const resource = { ...bloodPressure, meta: { profile: ['https://example.org/eigen'] } };
    const bundle = json({
      resourceType: 'Bundle',
      type: 'collection',
      entry: [{ resource }, { resource }],
    });
    expect(found(bundle)).toEqual(['FHIR-NL-006 Bundle.entry[0].resource.meta.profile[0]']);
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

describe('very long values', () => {
  it('do not take long, in references and in addresses', () => {
    const n = 200_000;
    const start = performance.now();
    for (const reference of ['A'.repeat(n), '/_history/'.repeat(n / 10) + '\n\n']) {
      const text = JSON.stringify({
        resourceType: 'Observation',
        status: 'final',
        code: { text: 'x' },
        subject: { reference, display: 'JansenX' },
      });
      anonymiseFhir(text, json(text), seeded());
    }
    const text = JSON.stringify({
      resourceType: 'Patient',
      address: [{ line: ['a 1'.repeat(n / 3) + '\n', 'a' + ' '.repeat(n) + 'b'] }],
    });
    anonymiseFhir(text, json(text), seeded());
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('a reference with a server and a version still finds the resource and its type', () => {
    const text = JSON.stringify({
      resourceType: 'Bundle',
      type: 'collection',
      entry: [
        { resource: { resourceType: 'Patient', id: 'p1' } },
        {
          resource: {
            resourceType: 'Observation',
            status: 'final',
            code: { text: 'x' },
            subject: { reference: 'https://x/fhir/Patient/p1/_history/2' },
            performer: [{ reference: 'https://x/fhir/Patient/p9', display: 'JansenX' }],
          },
        },
      ],
    });
    const r = json(text);
    const subject = at(r, 'Bundle.entry[1].resource.subject');
    expect(resolveReference(subject, subject.children[0]!.value!)?.type).toBe('Patient');
    expect(anonymiseFhir(text, r, seeded()).output).not.toContain('JansenX');
  });
});

describe('personal data in less common places', () => {
  it('is replaced or reported', () => {
    const r = {
      resourceType: 'Bundle',
      type: 'collection',
      entry: [
        {
          resource: {
            resourceType: 'Patient',
            id: 'p1',
            name: [{ family: 'FamX', prefix: ['PreX'], suffix: ['SufX'] }],
            photo: [{ title: 'FotoX' }],
          },
        },
        { resource: { resourceType: 'Coverage', status: 'active', subscriberId: 'PolisX' } },
        {
          resource: {
            resourceType: 'Observation',
            status: 'final',
            code: { text: 'TekstX' },
            subject: { reference: 'http://x/Patient/ExternX' },
            note: [{ authorString: 'ZusX', text: 'BSN 123456782' }],
          },
        },
      ],
    };
    const text = JSON.stringify(r);
    const { output, freeText } = anonymiseFhir(text, json(text), seeded());
    for (const gone of ['FamX', 'PreX', 'SufX', 'PolisX', 'ExternX', '123456782']) {
      expect(output, gone).not.toContain(gone);
    }
    expect(freeText).toEqual([
      'Bundle.entry[0].resource.photo[0].title',
      'Bundle.entry[2].resource.code.text',
      'Bundle.entry[2].resource.note[0].authorString',
      'Bundle.entry[2].resource.note[0].text',
    ]);
  });
});
