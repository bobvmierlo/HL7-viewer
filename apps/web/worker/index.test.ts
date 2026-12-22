import { describe, expect, it } from 'vitest';
import worker, { isOwner, periodsFor, visitsPage } from './index';

const now = new Date('2026-12-22T10:00:00Z');
const visit = (path: string, headers: Record<string, string> = {}) =>
  periodsFor(new Request(`https://hl7.example${path}`, { method: 'POST', headers }), now);

describe('visit counter', () => {
  it('counts the day, and the month for the first visit of the month', () => {
    expect(visit('/api/visit/day')).toEqual(['2026-12-22']);
    expect(visit('/api/visit/month', { 'Sec-Fetch-Site': 'same-origin' })).toEqual([
      '2026-12-22',
      '2026-12',
    ]);
  });

  it('does not count bots or requests from other sites', () => {
    expect(visit('/api/visit/day', { 'User-Agent': 'Googlebot/2.1' })).toEqual([]);
    expect(visit('/api/visit/day', { 'Sec-Fetch-Site': 'cross-site' })).toEqual([]);
  });

  it('shows the totals only with the password, and to nobody when none is set', async () => {
    const url = 'https://hl7.example/bezoekers';
    const login = (text: string) =>
      new Request(url, {
        headers: {
          Authorization: `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}`,
        },
      });
    expect(await isOwner(login('bob:géheim:1'), 'géheim:1')).toBe(true);
    expect(await isOwner(login('bob:fout'), 'géheim:1')).toBe(false);
    expect(await isOwner(new Request(url), 'géheim:1')).toBe(false);
    expect(await isOwner(login('bob:'), undefined)).toBe(false);
    expect(await isOwner(login('bob:'), '')).toBe(false);

    // The totals are not even read without the password.
    const env = {} as Parameters<typeof worker.fetch>[1];
    const res = await worker.fetch(new Request(url), env);
    expect(res.status).toBe(401);
    expect(res.headers.get('WWW-Authenticate')).toContain('Basic');
  });

  it('answers a missing program file with a 404 that is not cached', async () => {
    const env = {} as Parameters<typeof worker.fetch>[1];
    const res = await worker.fetch(new Request('https://hl7.example/assets/index-old.js'), env);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers any other unknown address with the app', async () => {
    const asked: string[] = [];
    const env = {
      ASSETS: {
        fetch: async (r: Request) => {
          asked.push(r.url);
          return new Response('app');
        },
      },
    } as unknown as Parameters<typeof worker.fetch>[1];
    const res = await worker.fetch(new Request('https://hl7.example/onbekend?v=2.4'), env);
    expect(await res.text()).toBe('app');
    expect(asked).toEqual(['https://hl7.example/']);
  });

  it('lists days and months separately', () => {
    const html = visitsPage([
      { period: '2026-12-22', visitors: 3 },
      { period: '2026-12', visitors: 41 },
    ]);
    expect(html).toContain('<td>2026-12-22</td><td>3</td>');
    expect(html).toContain('<td>2026-12</td><td>41</td>');
  });
});
