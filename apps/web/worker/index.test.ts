import { describe, expect, it } from 'vitest';
import worker, { countFor } from './index';
import { axis, lastPeriods, visitsPage } from './pages';

const now = new Date('2026-12-22T10:00:00Z');
const visit = (path: string, headers: Record<string, string> = {}) =>
  countFor(new Request(`https://hl7.example${path}`, { method: 'POST', headers }), now);

describe('visit counter', () => {
  it('counts the day, and the month for the first visit of the month', () => {
    expect(visit('/api/visit/day')).toEqual({
      periods: ['2026-12-22'],
      month: '2026-12',
      tags: [],
    });
    expect(visit('/api/visit/month/new.computer.nl', { 'Sec-Fetch-Site': 'same-origin' })).toEqual({
      periods: ['2026-12-22', '2026-12'],
      month: '2026-12',
      tags: ['new', 'computer', 'nl'],
    });
  });

  it('adds the country once a month, when known', () => {
    const from = (path: string, country: string) =>
      countFor(Object.assign(new Request(`https://hl7.example${path}`), { cf: { country } }), now)
        ?.tags;
    expect(from('/api/visit/month', 'BE')).toEqual(['country-BE']);
    expect(from('/api/visit/month', 'XX')).toEqual([]);
    expect(from('/api/visit/month', 'T1')).toEqual([]);
    expect(from('/api/visit/day/ack', 'BE')).toEqual(['ack']);
  });

  it('does not count bots, requests from other sites or unknown words', async () => {
    expect(visit('/api/visit/day', { 'User-Agent': 'Googlebot/2.1' })).toBeUndefined();
    expect(visit('/api/visit/day', { 'Sec-Fetch-Site': 'cross-site' })).toBeUndefined();
    expect(visit('/api/visit/day/jansen')).toBeUndefined();
    const env = {} as Parameters<typeof worker.fetch>[1];
    const url = 'https://hl7.example/api/visit/day/jansen';
    expect((await worker.fetch(new Request(url, { method: 'POST' }), env)).status).toBe(404);
  });

  describe('owner page', () => {
    const url = 'https://hl7.example/bezoekers';
    const env = (password?: string) =>
      ({
        VISITS_PASSWORD: password,
        VISITS: {
          idFromName: () => 'id',
          get: () => ({
            fetch: async () =>
              Response.json({ counts: [{ period: '2026-12', visitors: 41 }], tags: [] }),
          }),
        },
      }) as unknown as Parameters<typeof worker.fetch>[1];
    const post = (fields: Record<string, string>, password = 'géheim') =>
      worker.fetch(
        new Request(url, { method: 'POST', body: new URLSearchParams(fields) }),
        env(password),
      );
    const get = (cookie: string, password?: string) =>
      worker.fetch(new Request(url, { headers: { Cookie: cookie } }), env(password));

    it('asks for the password and then shows the totals', async () => {
      const before = await get('', 'géheim');
      expect(before.status).toBe(401);
      const form = await before.text();
      expect(form).toContain('type="password"');
      expect(form).not.toContain('41');

      const login = await post({ password: 'géheim' });
      expect(login.status).toBe(303);
      const set = login.headers.get('Set-Cookie')!;
      for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/bezoekers']) {
        expect(set).toContain(flag);
      }
      const cookie = set.split(';')[0]!;
      const after = await get(cookie, 'géheim');
      expect(after.status).toBe(200);
      expect(await after.text()).toContain('41');

      // A new password ends the login, and a changed end time is noticed.
      expect((await get(cookie, 'nieuw')).status).toBe(401);
      expect((await get(cookie.replace(/=\d/, '=9'), 'géheim')).status).toBe(401);
    });

    it('refuses a wrong password, and everything when none is set', async () => {
      const wrong = await post({ password: 'fout' });
      expect(wrong.status).toBe(401);
      expect(wrong.headers.get('Set-Cookie')).toBeNull();
      expect(await wrong.text()).toContain('klopt niet');
      expect((await post({ password: '' }, '')).status).toBe(503);
      expect((await get('', undefined)).status).toBe(503);
    });

    it('logs out', async () => {
      expect((await post({ logout: '1' })).headers.get('Set-Cookie')).toContain('Max-Age=0');
    });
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

  it('shows days without visits as zero, and days before the first count as unknown', () => {
    const html = visitsPage(
      {
        counts: [
          { period: '2026-12-22', visitors: 3 },
          { period: '2026-12-19', visitors: 6 },
          { period: '2026-12', visitors: 8 },
        ],
        tags: [],
      },
      now,
      null,
    );
    expect(html).toContain('zaterdag 19 december 2026: 6 bezoekers');
    expect(html).toContain('zondag 20 december 2026: 0 bezoekers');
    expect(html).toContain('vrijdag 18 december 2026: nog niet geteld');
    // (6 + 0 + 0) / 3: without today.
    expect(html).toContain('<strong>2</strong><p class="soft">Over 3 hele dagen</p>');
  });

  it('works without any count yet', () => {
    expect(visitsPage({ counts: [], tags: [] }, now, null)).toContain('Vanaf morgen bekend');
  });

  it('shows the details of the chosen month', () => {
    const totals = {
      counts: [
        { period: '2026-12', visitors: 8 },
        { period: '2026-11', visitors: 4 },
      ],
      tags: [
        { month: '2026-12', tag: 'ack', visitors: 2 },
        { month: '2026-11', tag: 'country-NL', visitors: 3 },
        { month: '2026-11', tag: 'country-BE', visitors: 1 },
      ],
    };
    const december = visitsPage(totals, now, null);
    expect(december).toContain('ACK maken</span><span><b>2</b>');
    expect(december).toContain('?maand=2026-11');
    expect(december).not.toContain('België');
    const november = visitsPage(totals, now, '2026-11');
    expect(november).toContain('Nederland</span><span><b>3</b> (75%)');
    expect(november).toContain('Bekend van 4 van de 4 bezoekers');
    expect(november).not.toContain('ACK maken');
    expect(visitsPage(totals, now, '"><script>')).toBe(december);
  });

  it('builds the periods and the axis', () => {
    expect(lastPeriods('month', 3, new Date('2027-01-31T12:00:00Z'))).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(lastPeriods('day', 2, new Date('2027-03-01T00:00:00Z'))).toEqual([
      '2027-02-28',
      '2027-03-01',
    ]);
    expect(axis(0)).toEqual([0, 1]);
    expect(axis(3)).toEqual([0, 1, 2, 3]);
    expect(axis(41)).toEqual([0, 20, 40, 60]);
    expect(axis(200)).toEqual([0, 50, 100, 150, 200]);
  });
});
