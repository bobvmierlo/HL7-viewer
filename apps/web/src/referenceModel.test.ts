import { describe, expect, it } from 'vitest';
import { loadDefinitions, loadTables } from '@hl7-viewer/hl7v2-defs';
import { NL_BASE } from '@hl7-viewer/hl7v2-profiles';
import {
  cardinality,
  entries,
  eventsUsing,
  filterEntries,
  messagesWithSegment,
  profileOrigins,
  structureKeys,
  usages,
} from './referenceModel';

const defs = await loadDefinitions('2.5.1');
const tables = await loadTables();

describe('reference model', () => {
  it('formats cardinality', () => {
    expect(cardinality(1, 1)).toBe('[1..1]');
    expect(cardinality(0, -1)).toBe('[0..*]');
  });

  it('lists structures and trigger events that share one', () => {
    const list = entries(defs, tables, 'message');
    expect(list.find((e) => e.id === 'ADT_A01')?.alias).toBeUndefined();
    expect(list.find((e) => e.id === 'ADT_A04')?.alias).toBe('ADT_A01');
    expect(eventsUsing(defs, 'ADT_A01')).toContain('ADT_A04');
  });

  it('filters on id and description, every word must match', () => {
    const list = entries(defs, tables, 'segment');
    expect(filterEntries(list, 'pid').map((e) => e.id)).toContain('PID');
    expect(filterEntries(list, 'patient identification').map((e) => e.id)).toContain('PID');
    expect(filterEntries(list, 'patient zzz')).toEqual([]);
  });

  it('finds where datatypes and tables are used', () => {
    expect(usages(defs, { table: '0001' }).map((u) => u.path)).toContain('PID-8');
    const xpn = usages(defs, { dt: 'XPN' }).map((u) => u.path);
    expect(xpn).toContain('PID-5');
  });

  it('finds messages with a segment and all structure keys', () => {
    expect(messagesWithSegment(defs, 'OBX')).toContain('ORU_R01');
    const keys = structureKeys(defs.messages.ORU_R01!.children);
    expect(keys[0]).toBe('/0');
    expect(keys.some((k) => k.split('/').length > 3)).toBe(true);
  });

  it('knows which profile added a Z-segment', () => {
    const o = profileOrigins([NL_BASE], '2.5.1');
    expect(o.segments.get('ZCO')?.id).toBe('nl-base');
    expect(o.segments.has('PID')).toBe(false);
  });
});
