import { describe, expect, it } from 'vitest';
import {
  AVAILABLE_VERSIONS,
  componentDef,
  fieldDef,
  loadDefinitions,
  loadTables,
  resolveStructure,
  resolveVersion,
  tableValue,
} from './index.js';

describe('HL7 v2 definitions', async () => {
  const d = await loadDefinitions('2.5.1');
  const tables = await loadTables();

  it('covers v2.1 to v2.9', () => {
    expect(AVAILABLE_VERSIONS).toEqual(
      expect.arrayContaining(['2.1', '2.3', '2.3.1', '2.4', '2.5.1', '2.7.1', '2.8.2', '2.9']),
    );
  });

  it('describes segments and fields', () => {
    expect(d.segments.PID!.desc).toBe('Patient Identification');
    expect(fieldDef(d, 'PID', 3)).toMatchObject({
      name: 'Patient Identifier List',
      dt: 'CX',
      opt: 'R',
      max: -1,
      len: 250,
    });
    expect(fieldDef(d, 'PID', 6)?.name).toBe("Mother's Maiden Name");
    expect(fieldDef(d, 'PID', 8)).toMatchObject({ name: 'Administrative Sex', table: '0001' });
    expect(fieldDef(d, 'OBX', 5)?.dt).toBe('varies');
  });

  it('describes components (subvelden) and subcomponents (subsubvelden)', () => {
    // PID-3.4 Assigning Authority (HD) → PID-3.4.1 Namespace ID
    const pid3 = fieldDef(d, 'PID', 3)!;
    const cx4 = componentDef(d, pid3.dt, 4)!;
    expect(cx4).toMatchObject({ name: 'Assigning Authority', dt: 'HD', table: '0363' });
    expect(componentDef(d, cx4.dt, 1)?.name).toBe('Namespace ID');
    // PID-5.1 Family Name (FN) → PID-5.1.2 Own Surname Prefix
    const fn = componentDef(d, 'XPN', 1)!;
    expect(fn.dt).toBe('FN');
    expect(componentDef(d, fn.dt, 2)?.name).toBe('Own Surname Prefix');
    // XAD-1 Street Address (SAD) → Dwelling Number
    expect(componentDef(d, componentDef(d, 'XAD', 1)!.dt, 3)?.name).toBe('Dwelling Number');
  });

  it('resolves every component datatype, so every subcomponent has a definition', () => {
    for (const [name, dt] of Object.entries(d.datatypes)) {
      for (const c of dt.components ?? []) {
        if (c && c.dt !== 'varies') expect(d.datatypes[c.dt], `${name}: ${c.dt}`).toBeDefined();
      }
    }
    for (const [name, seg] of Object.entries(d.segments)) {
      for (const f of seg.fields) {
        if (f && f.dt !== 'varies') expect(d.datatypes[f.dt], `${name}: ${f.dt}`).toBeDefined();
      }
    }
  });

  it('has tables with descriptions', () => {
    expect(tables['0001']!.desc).toBe('Administrative Sex');
    expect(tableValue(tables, '0001', 'F')).toBe('Female');
    expect(tableValue(tables, '0203', 'PI')).toBe('Patient internal identifier');
    // Dutch national codes (NNNLD) are not in the base standard: NL profile, phase 3.
    expect(tableValue(tables, '0203', 'NNNLD')).toBeUndefined();
  });

  it('maps trigger events to structures', () => {
    expect(resolveStructure(d, 'ADT', 'A04', '')?.name).toBe('ADT_A01');
    expect(resolveStructure(d, 'ADT', 'A04', 'ADT_A01')?.name).toBe('ADT_A01');
    expect(resolveStructure(d, 'ORU', 'R01', '')?.def.children[0]).toMatchObject({ seg: 'MSH' });
    expect(resolveStructure(d, 'ACK', '', '')?.name).toBe('ACK');
    expect(resolveStructure(d, 'XYZ', 'Q99', '')).toBeUndefined();
  });

  it('falls back to the nearest version', () => {
    expect(resolveVersion('2.5.1')).toEqual({ version: '2.5.1', exact: true });
    expect(resolveVersion('2.5.2')).toEqual({ version: '2.5.1', exact: false });
    expect(resolveVersion('2.9.1')).toEqual({ version: '2.9', exact: false });
    expect(resolveVersion('3.0')).toEqual({ version: '2.9', exact: false });
    expect(resolveVersion('')).toEqual({ version: '2.5.1', exact: false });
  });
});
