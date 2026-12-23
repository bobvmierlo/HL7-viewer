import { beforeAll, describe, expect, it } from 'vitest';
import {
  exampleDicom,
  loadDicomDictionary,
  parseDicom,
  type DicomDictionary,
} from '@hl7-viewer/dicom';
import {
  EXAMPLE_FHIR_BUNDLE,
  EXAMPLE_FHIR_PATIENT,
  EXAMPLE_FHIR_XML,
  loadFhirDefinitions,
  type FhirDefinitions,
} from '@hl7-viewer/fhir';
import { EXAMPLE_CDA, EXAMPLE_V3 } from '@hl7-viewer/hl7v3';
import {
  buildDicomDoc,
  buildFhirDoc,
  buildV3Doc,
  expandable,
  searchDoc,
  severityInTree,
  type DocView,
} from './docModel';
import en from './locales/en.json';
import nl from './locales/nl.json';
import { flatten } from './model';
import { decodeText, openFile } from './openFile';

let fhir: FhirDefinitions;
let dict: DicomDictionary;
beforeAll(async () => {
  [fhir, dict] = await Promise.all([loadFhirDefinitions(), loadDicomDictionary()]);
});

const labels = {
  binary: (size: string) => `binary ${size}`,
  fragments: (n: number) => `${n} fragments`,
  items: (n: number) => `${n} items`,
  personal: 'personal',
  retired: 'retired',
};
const dicom = async () => buildDicomDoc(await parseDicom(exampleDicom(), dict), dict, labels, 'nl');
const apply = (input: string, doc: DocView, path: string, value: string) => {
  const e = doc.edit!(path, value)!;
  return input.slice(0, e.start) + e.text + input.slice(e.end);
};

describe('documents', () => {
  it('have unique paths and texts for every label', async () => {
    const docs = [
      buildFhirDoc(EXAMPLE_FHIR_PATIENT, 'json', fhir),
      buildFhirDoc(EXAMPLE_FHIR_BUNDLE, 'json', fhir),
      buildFhirDoc(EXAMPLE_FHIR_XML, 'xml', fhir),
      buildV3Doc(EXAMPLE_CDA, 'nl'),
      buildV3Doc(EXAMPLE_V3, 'nl'),
      await dicom(),
    ];
    for (const doc of docs) {
      expect(doc.diagnostics).toEqual([]);
      const nodes = flatten(doc.nodes);
      expect(new Set(nodes.map((n) => n.path)).size).toBe(nodes.length);
      expect(doc.title).not.toBe('');
      for (const [key] of doc.items) expect(nl.doc.item).toHaveProperty(key);
      for (const n of nodes) {
        for (const [key] of n.doc!.rows) expect(nl.doc.row).toHaveProperty(key);
      }
    }
  });

  it('link references and list the entries of a bundle', () => {
    const doc = buildFhirDoc(EXAMPLE_FHIR_BUNDLE, 'json', fhir);
    expect(doc.entries.length).toBeGreaterThan(1);
    const targets = flatten(doc.nodes).flatMap((n) => n.doc?.target ?? []);
    const paths = doc.entries.map((e) => e.path);
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) expect(paths).toContain(t);
  });

  it('can be edited, with the right escapes', () => {
    const json = buildFhirDoc(EXAMPLE_FHIR_PATIENT, 'json', fhir);
    const leaf = flatten(json.nodes).find((n) => n.label === 'gender')!;
    const edited = apply(EXAMPLE_FHIR_PATIENT, json, leaf.path, 'a"b');
    expect((JSON.parse(edited) as { gender: string }).gender).toBe('a"b');
    const xml = buildV3Doc(EXAMPLE_CDA, 'nl');
    expect(apply(EXAMPLE_CDA, xml, 'ClinicalDocument/title', 'A & B')).toContain(
      '<title>A &amp; B</title>',
    );
  });

  it('are searched by tag, name and value', async () => {
    const { nodes } = await dicom();
    const hits = (q: string) => searchDoc(nodes, q).map((n) => n.path);
    expect(hits('0010,0010')).toEqual(['(0010,0010)']);
    expect(hits('00100010')).toEqual(['(0010,0010)']);
    expect(hits('patient’s name'.replace('’', "'"))).toContain('(0010,0010)');
    expect(hits('Vries')).toEqual(['(0010,0010)']);
    expect(hits('CTTHC')).toEqual(['(0008,1032)[1].(0008,0100)']);
  });

  it('show the worst finding on every ancestor', () => {
    const doc = buildFhirDoc(
      EXAMPLE_FHIR_PATIENT.replace(/"birthDate": "[^"]*"/, '"birthDate": "x"'),
      'json',
      fhir,
    );
    const s = severityInTree(doc.nodes, doc.diagnostics);
    expect(s.get('Patient')).toBe('error');
    expect(s.get('Patient.birthDate')).toBe('error');
  });

  it('expand level by level up to a limit', () => {
    const { nodes } = buildV3Doc(EXAMPLE_CDA, 'nl');
    expect(expandable(nodes)).toContain('ClinicalDocument/recordTarget/patientRole');
    expect(expandable(nodes, 5)).toEqual([]);
  });
});

describe('openFile', () => {
  const file = (bytes: Uint8Array<ArrayBuffer>) => new File([bytes], 'x');
  it('tells DICOM, text and other files apart', async () => {
    const bytes = new Uint8Array(exampleDicom());
    expect((await openFile(file(bytes))).kind).toBe('dicom');
    expect(await openFile(file(new TextEncoder().encode('MSH|^~\\&|É')))).toEqual({
      kind: 'text',
      text: 'MSH|^~\\&|É',
    });
    expect((await openFile(file(new Uint8Array([80, 75, 3, 4, 0, 0])))).kind).toBe('unsupported');
  });

  it('reads other encodings than UTF-8', () => {
    expect(decodeText(new Uint8Array([0x5a, 0xeb]))).toBe('Zë');
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x5a, 0, 0xeb, 0]))).toBe('Zë');
  });
});

it('has every text in both languages', () => {
  const keys = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keys(v as object, `${prefix}${k}.`) : [prefix + k],
    );
  const plain = (l: object) => keys(l).map((k) => k.replace(/_(zero|one|other)$/, ''));
  expect([...new Set(plain(en))].sort()).toEqual([...new Set(plain(nl))].sort());
});
