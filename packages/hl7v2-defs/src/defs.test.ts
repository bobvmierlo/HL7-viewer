import { describe, expect, it } from 'vitest';
import { AVAILABLE_VERSIONS, loadDefinitions } from './index.js';

describe('HL7 v2.5.1 definitions', async () => {
  const d = await loadDefinitions('2.5.1');

  it('is listed as available', () => {
    expect(AVAILABLE_VERSIONS).toContain('2.5.1');
    expect(d.version).toBe('2.5.1');
  });

  it('describes PID fields', () => {
    const pid = d.segments.PID!.fields;
    expect(pid[2]).toMatchObject({ name: 'Patient Identifier List', dt: 'CX', min: 1, max: -1 });
    expect(pid[4]).toMatchObject({ name: 'Patient Name', dt: 'XPN' });
    expect(pid[7]).toMatchObject({ name: 'Administrative Sex', table: '0001' });
  });

  it('contains the Dutch-relevant FN and SAD datatypes', () => {
    expect(d.datatypes.XPN!.components![0]).toMatchObject({ dt: 'FN' });
    expect(d.datatypes.FN!.components!.map((c) => c.name)).toEqual([
      'Surname',
      'Own Surname Prefix',
      'Own Surname',
      'Surname Prefix from Partner Spouse',
      'Surname from Partner Spouse',
    ]);
    expect(d.datatypes.XAD!.components![0]).toMatchObject({ dt: 'SAD' });
    expect(d.datatypes.SAD!.components!.map((c) => c.name)).toContain('Dwelling Number');
  });

  it('has table descriptions from HL7 Terminology', () => {
    expect(d.tables['0001']).toMatchObject({
      name: 'Administrative Sex',
      values: { F: 'Female', M: 'Male' },
    });
  });

  it('has message structures with groups', () => {
    const adt = d.messages.ADT_A01!;
    expect(adt.children[0]).toEqual({ seg: 'MSH', min: 1, max: 1 });
    const groupRefs = Object.values(d.messages).flatMap((m) =>
      m.children.flatMap((c) => ('group' in c ? [c.group] : [])),
    );
    for (const g of groupRefs) expect(d.groups[g], g).toBeDefined();
  });

  it('only references known datatypes and segments', () => {
    for (const [name, seg] of Object.entries(d.segments)) {
      for (const f of seg.fields) {
        if (f.dt !== 'varies') expect(d.datatypes[f.dt], `${name} ${f.name}`).toBeDefined();
      }
    }
    for (const s of [...Object.values(d.messages), ...Object.values(d.groups)]) {
      for (const c of s.children) if ('seg' in c) expect(d.segments[c.seg], c.seg).toBeDefined();
    }
  });
});
