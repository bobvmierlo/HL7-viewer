import { describe, expect, it } from 'vitest';
import { compareVersions, editions, newer, released } from './check-sources.mjs';

describe('check-sources', () => {
  it('orders versions', () => {
    const sorted = ['0.9.0-beta.1', '0.12.0-beta.4', '0.12.0-beta.10', '0.12.0', '0.12.1-beta.1'];
    expect(sorted.toReversed().sort(compareVersions)).toEqual(sorted);
    expect(compareVersions('2026d', '2026e')).toBe(-1);
    expect(compareVersions('2027a', '2026e')).toBe(1);
  });

  it('finds the newest version, or nothing', () => {
    expect(newer(['2026b', '2027a', '2026e'], '2026d')).toBe('2027a');
    expect(newer(['2026b', '2026d'], '2026d')).toBeUndefined();
    expect(newer(['1.0.0-beta.1', '1.0.0'], '1.0.0-beta.1')).toBe('1.0.0');
  });

  it('skips versions that are not a release', () => {
    expect(
      released(['0.5.0-beta1', '0.12.0-beta.4-rc.5', '0.12.0-labtrial.1', '0.1.0-alfa.1', '1.0.0']),
    ).toEqual(['0.5.0-beta1', '1.0.0']);
  });

  it('reads the editions of DICOM from the folder list', () => {
    expect(
      editions(
        '<a href="/medical/dicom/2026d/">2026d</a> <a href="/x/2026e/">2026e</a> 2026-12-01',
      ),
    ).toEqual(['2026d', '2026e']);
  });
});
