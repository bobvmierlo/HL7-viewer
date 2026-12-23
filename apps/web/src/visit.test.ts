import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FEATURES, parseVisit, TRAITS, visitPath } from './visitPaths';

vi.mock('./i18n', () => ({ default: { language: 'nl' } }));

let visit: typeof import('./visit');

beforeAll(async () => {
  vi.stubGlobal('__OFFLINE__', false);
  vi.stubGlobal('window', { location: { origin: 'http://localhost' } });
  visit = await import('./visit');
});

describe('visitFor', () => {
  const path = (last: string | null, today: string, used: Array<'ack' | 'hl7'> = []) => {
    const v = visit.visitFor(last, today, ['computer', 'nl'], used);
    return v && visitPath(v);
  };

  it('counts a browser once per day and once per month', () => {
    expect(path(null, '2026-12-22')).toBe('/api/visit/month/new.computer.nl');
    expect(path('2026-12-22', '2026-12-22', ['ack'])).toBeUndefined();
    expect(path('2026-12-21', '2026-12-22')).toBe('/api/visit/day');
    expect(path('2026-12-21', '2026-12-22', ['ack', 'hl7'])).toBe('/api/visit/day/hl7.ack');
    expect(path('2026-11-30', '2026-12-01')).toBe('/api/visit/month/returning.computer.nl');
    expect(path('2025-12-22', '2026-12-22')).toBe('/api/visit/month/returning.computer.nl');
  });
});

describe('usage', () => {
  it('tells each function once a month', () => {
    let u = visit.readUsage(null, '2026-12');
    u = visit.addUse(visit.addUse(u, 'ack'), 'ack');
    expect(u.pending).toEqual(['ack']);
    u = visit.markSent(visit.addUse(u, 'xml'), ['ack']);
    expect(u).toEqual({ month: '2026-12', pending: ['xml'], sent: ['ack'] });
    expect(visit.addUse(u, 'ack')).toBe(u);
    // Next month: what was not told yet stays, what was told may be told again.
    const next = visit.readUsage(JSON.stringify(u), '2027-01');
    expect(next).toEqual({ month: '2027-01', pending: ['xml'], sent: [] });
  });

  it('ignores anything unknown in the storage', () => {
    const empty = { month: '2026-12', pending: [], sent: [] };
    expect(visit.readUsage('{', '2026-12')).toEqual(empty);
    expect(visit.readUsage('{"pending":["Jansen"],"sent":5}', '2026-12')).toEqual(empty);
  });
});

describe('parseVisit', () => {
  it('reads what visitPath writes', () => {
    for (const v of [
      { month: false, tags: [] },
      { month: true, tags: [...TRAITS, ...FEATURES] },
    ]) {
      expect(parseVisit(visitPath(v))).toEqual(v);
    }
  });

  it('refuses anything else', () => {
    for (const path of [
      '/api/visit/day/',
      '/api/visit/day/jansen',
      '/api/visit/day/hl7.jansen',
      '/api/visit/day/ack.hl7',
      '/api/visit/day/hl7.hl7',
      '/api/visit/day/new',
      '/api/visit/month/hl7/x',
      '/api/visit/week',
    ]) {
      expect(parseVisit(path), path).toBeUndefined();
    }
  });
});
