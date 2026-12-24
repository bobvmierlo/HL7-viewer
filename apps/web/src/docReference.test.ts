import { loadDicomDictionary } from '@hl7-viewer/dicom';
import { loadFhirDefinitions } from '@hl7-viewer/fhir';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  docEntries,
  docEntry,
  docUsages,
  filterDocEntries,
  splitType,
  tagRef,
  typeRef,
  type DocDefinitions,
} from './docReference';

let defs: DocDefinitions;
beforeAll(async () => {
  defs = { fhir: await loadFhirDefinitions(), dicom: await loadDicomDictionary() };
});

describe('reference of FHIR and DICOM', () => {
  it('lists every kind, and finds each entry back', () => {
    for (const kind of ['resource', 'type', 'code', 'tag', 'uid'] as const) {
      const list = docEntries(defs, kind);
      expect(list.length, kind).toBeGreaterThan(40);
      expect(list.filter((e) => !docEntry(defs, { kind, id: e.id }))).toEqual([]);
    }
    expect(docEntries(defs, 'resource').map((e) => e.id)).toContain('Patient');
    const tags = docEntries(defs, 'tag').map((e) => e.id);
    expect(tags).toEqual([...tags].sort());
    expect(docEntries(defs, 'type').map((e) => e.id)).not.toContain('Patient.contact');
    expect(docEntry(defs, { kind: 'type', id: 'Patient' })).toBeUndefined();
    expect(docEntry(defs, { kind: 'tag', id: 'constructor' })).toBeUndefined();
  });

  it('finds a tag however it is written, and by name', () => {
    const tags = docEntries(defs, 'tag');
    for (const q of ['(0010,0010)', '0010,0010', '00100010', "patient's name"]) {
      expect(
        filterDocEntries(tags, q).map((e) => e.id),
        q,
      ).toContain('00100010');
    }
    expect(filterDocEntries(tags, '(0010,0010)')).toHaveLength(1);
  });

  it('shows where a definition is used', () => {
    const paths = (kind: 'resource' | 'type' | 'code', id: string) =>
      docUsages(defs.fhir, { kind, id }).map((u) => u.path);
    expect(paths('type', 'HumanName')).toContain('Patient.contact.name');
    expect(paths('resource', 'Patient')).toContain('Observation.subject');
    expect(paths('code', 'administrative-gender')).toContain('Patient.gender');
  });

  it('points types and tags to their definition', () => {
    expect(splitType('Reference(Patient|Group)')).toEqual({
      name: 'Reference',
      targets: ['Patient', 'Group'],
    });
    expect(typeRef(defs.fhir, 'Patient.contact')).toEqual({ kind: 'resource', id: 'Patient' });
    expect(typeRef(defs.fhir, 'Onbekend')).toBeUndefined();
    expect(tagRef(defs.dicom, '60020010')).toEqual({ kind: 'tag', id: '60xx0010' });
    expect(tagRef(defs.dicom, '00090001')).toBeUndefined();
  });
});
