import { beforeAll, describe, expect, it, vi } from 'vitest';

let visitPath: typeof import('./visit').visitPath;

beforeAll(async () => {
  vi.stubGlobal('__OFFLINE__', false);
  vi.stubGlobal('window', { location: { origin: 'http://localhost' } });
  ({ visitPath } = await import('./visit'));
});

describe('visitPath', () => {
  it('counts a browser once per day and once per month', () => {
    expect(visitPath(null, '2026-12-22')).toBe('/api/visit/month');
    expect(visitPath('2026-12-22', '2026-12-22')).toBeUndefined();
    expect(visitPath('2026-12-21', '2026-12-22')).toBe('/api/visit/day');
    expect(visitPath('2026-11-30', '2026-12-01')).toBe('/api/visit/month');
    expect(visitPath('2025-12-22', '2026-12-22')).toBe('/api/visit/month');
  });
});
