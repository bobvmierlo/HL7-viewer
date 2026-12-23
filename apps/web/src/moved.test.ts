import { describe, expect, it } from 'vitest';
import { movedTo } from './moved';

describe('movedTo', () => {
  const at = (origin: string, online = true) =>
    movedTo({ origin, pathname: '/naslag/segment/PID', search: '?v=2.4' }, online);

  it('sends visitors of the old address to the same page', () => {
    expect(at('https://hl7-viewer.imagingexperts.nl')).toBe(
      'https://interopviewer.nl/naslag/segment/PID?v=2.4',
    );
  });

  it('leaves everyone else alone', () => {
    expect(at('https://hl7-viewer.imagingexperts.nl', false)).toBeUndefined();
    expect(at('https://interopviewer.nl')).toBeUndefined();
    expect(at('https://intranet.example')).toBeUndefined();
    expect(at('null')).toBeUndefined();
  });
});
