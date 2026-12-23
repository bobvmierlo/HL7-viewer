import { describe, expect, it } from 'vitest';
import { homePath, parseRoute, refPath, routePath, type Route } from './routes';

describe('routes', () => {
  it('writes and reads every kind of address in both languages', () => {
    const routes: Route[] = [
      { lang: 'nl' },
      { lang: 'en' },
      { lang: 'nl', ref: {} },
      { lang: 'en', ref: { kind: 'segment' } },
      { lang: 'nl', ref: { kind: 'message', id: 'ADT_A01' } },
      { lang: 'en', ref: { kind: 'table', id: '0001', version: '2.4' } },
      { lang: 'nl', ref: { kind: 'datatype', id: 'CX', version: '2.9' } },
      { lang: 'nl', doc: { kind: 'resource' } },
      { lang: 'en', doc: { kind: 'code' } },
      { lang: 'nl', doc: { kind: 'resource', id: 'Patient' } },
      { lang: 'nl', doc: { kind: 'code', id: 'administrative-gender' } },
      { lang: 'en', doc: { kind: 'tag', id: '60xx0010' } },
      { lang: 'nl', doc: { kind: 'uid', id: '1.2.840.10008.1.2' } },
    ];
    for (const route of routes) {
      const path = routePath(route);
      const [pathname, search] = path.split('?');
      expect(parseRoute(pathname!, search ? `?${search}` : '')).toEqual(route);
    }
  });

  it('uses Dutch and English slugs', () => {
    expect(homePath('nl')).toBe('/');
    expect(homePath('en')).toBe('/en/');
    expect(refPath('nl', { kind: 'table', id: '0203' })).toBe('/naslag/tabel/0203');
    expect(refPath('en', { kind: 'message', id: 'ORU_R01' })).toBe('/en/reference/message/ORU_R01');
    expect(refPath('nl', { kind: 'segment', id: 'PID', version: '2.4' })).toBe(
      '/naslag/segment/PID?v=2.4',
    );
  });

  it('treats unknown addresses as the home page of their language', () => {
    expect(parseRoute('/iets')).toEqual({ lang: 'nl' });
    expect(parseRoute('/en/whatever')).toEqual({ lang: 'en' });
    expect(parseRoute('/en')).toEqual({ lang: 'en' });
    expect(parseRoute('/naslag/onbekend/X')).toEqual({ lang: 'nl', ref: {} });
    // A trailing slash is the same page.
    expect(parseRoute('/naslag/segment/PID/')).toEqual({
      lang: 'nl',
      ref: { kind: 'segment', id: 'PID' },
    });
  });
});
