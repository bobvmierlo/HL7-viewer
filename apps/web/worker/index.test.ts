import { describe, expect, it } from 'vitest';
import worker, { countFor, VisitCounter } from './index';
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
              Response.json({
                counts: [{ period: '2026-12', visitors: 41 }],
                tags: [],
                feedback: [],
              }),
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

  describe('feedback', () => {
    // The real storage class, on an array instead of SQLite.
    const setup = (limits: Partial<Parameters<typeof worker.fetch>[1]> = {}) => {
      const sessions = new Set<unknown>();
      const rows: Array<Record<string, unknown>> = [];
      const exec = (query: string, ...args: unknown[]) => {
        let out: Array<Record<string, unknown>> = [];
        if (query.startsWith('INSERT INTO feedback')) {
          rows.unshift({ id: rows.length + 1, day: args[0], message: args[1], contact: args[2] });
        } else if (query.startsWith('DELETE FROM feedback')) {
          const at = rows.findIndex((r) => r['id'] === args[0]);
          if (at >= 0) rows.splice(at, 1);
        } else if (query.startsWith('SELECT COUNT')) {
          out = [{ stored: rows.length, today: rows.filter((r) => r['day'] === args[0]).length }];
        } else if (query.includes('FROM feedback')) out = rows;
        else if (query.startsWith('INSERT INTO sessions')) sessions.add(args[0]);
        else if (query.startsWith('DELETE FROM sessions WHERE id')) sessions.delete(args[0]);
        else if (query.startsWith('SELECT id FROM sessions'))
          out = sessions.has(args[0]) ? [{ id: args[0] }] : [];
        return { toArray: () => out };
      };
      const counter = new VisitCounter({ storage: { sql: { exec } } });
      const env = {
        ...limits,
        VISITS_PASSWORD: 'géheim',
        VISITS: {
          idFromName: () => 'id',
          get: () => ({
            fetch: (url: string, init?: RequestInit) => counter.fetch(new Request(url, init)),
          }),
        },
      } as unknown as Parameters<typeof worker.fetch>[1];
      const send = async (body: unknown, headers: Record<string, string> = {}) => {
        const text = JSON.stringify(body);
        const request = new Request('https://hl7.example/api/feedback', {
          method: 'POST',
          body: text,
          headers: {
            'Sec-Fetch-Site': 'same-origin',
            'Content-Length': String(text.length),
            ...headers,
          },
        });
        return (await worker.fetch(request, env)).status;
      };
      const owner = (
        fields?: Record<string, string>,
        cookie = '',
        headers: Record<string, string> = {},
      ) =>
        worker.fetch(
          new Request('https://hl7.example/bezoekers', {
            headers: { Cookie: cookie, ...headers },
            ...(fields ? { method: 'POST', body: new URLSearchParams(fields) } : {}),
          }),
          env,
        );
      return { rows, send, owner };
    };

    it('stores feedback, which only the owner can read and delete', async () => {
      const { rows, send, owner } = setup();
      expect(await send({ message: '<b>Mooi</b>', contact: 'a@example.org' })).toBe(204);
      expect(rows).toHaveLength(1);
      expect(await (await owner()).text()).not.toContain('Mooi');
      expect((await owner({ delete: '1' })).status).toBe(401);
      expect(rows).toHaveLength(1);

      const login = await owner({ password: 'géheim' });
      const cookie = login.headers.get('Set-Cookie')!.split(';')[0]!;
      const text = await (await owner(undefined, cookie)).text();
      expect(text).toContain('&#60;b&#62;Mooi');
      expect(text).not.toContain('<b>Mooi');
      expect(text).toContain('href="mailto:a%40example.org"');
      expect((await owner({ delete: '1' }, cookie)).status).toBe(303);
      expect(rows).toHaveLength(0);
    });

    it('ends a login for good when the owner logs out', async () => {
      const { owner } = setup();
      const login = await owner({ password: 'géheim' });
      const cookie = login.headers.get('Set-Cookie')!.split(';')[0]!;
      expect((await owner(undefined, cookie)).status).toBe(200);
      await owner({ logout: '1' }, cookie);
      expect((await owner(undefined, cookie)).status).toBe(401);
    });

    it('refuses forms from other sites, large forms and too many attempts', async () => {
      const { owner } = setup();
      const other = { 'Sec-Fetch-Site': 'cross-site' };
      expect((await owner({ password: 'géheim' }, '', other)).status).toBe(403);
      expect((await owner({ password: 'x'.repeat(5000) })).status).toBe(413);
      const never = { limit: async () => ({ success: false }) };
      const limited = setup({ LOGIN_LIMIT: never, FEEDBACK_LIMIT: never });
      const login = await limited.owner({ password: 'géheim' });
      expect(login.status).toBe(429);
      expect(login.headers.get('Set-Cookie')).toBeNull();
      expect(await limited.send({ message: 'Mooi', contact: '' })).toBe(429);
    });

    it('refuses patient data, other sites and anything that is not feedback', async () => {
      const { rows, send } = setup();
      const ok = { message: 'Mooi', contact: '' };
      expect(await send({ ...ok, message: 'BSN 123456782' })).toBe(422);
      expect(await send({ ...ok, contact: '123456782@example.org' })).toBe(422);
      expect(await send(ok, { 'Sec-Fetch-Site': 'cross-site' })).toBe(403);
      expect(await send(ok, { 'Content-Length': '99999' })).toBe(413);
      expect(await send({ message: '' })).toBe(400);
      expect(rows).toHaveLength(0);
    });

    it('stops after a number of messages per day', async () => {
      const { rows, send } = setup();
      for (let i = 0; i < 50; i++) await send({ message: 'Mooi', contact: '' });
      expect(await send({ message: 'Mooi', contact: '' })).toBe(429);
      expect(rows).toHaveLength(50);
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
        feedback: [],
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
    expect(visitsPage({ counts: [], tags: [], feedback: [] }, now, null)).toContain(
      'Vanaf morgen bekend',
    );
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
      feedback: [],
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
