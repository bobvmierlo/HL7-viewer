/**
 * The only server-side code of the site: an anonymous visit counter, the feedback form, and the
 * answer to addresses without a file (the app, or a 404 for a missing program file). Everything else is served as
 * static assets (see `run_worker_first` in wrangler.jsonc).
 *
 * It stores one number per day and per month, and separate monthly numbers per trait, country and
 * function: never which of those belong together, so nothing about a visit or visitor. Of feedback it
 * stores the day and the two texts of the form, until the owner deletes them. Only the feedback form
 * and the owner's page have a body that is read, and Worker logs are switched off in wrangler.jsonc.
 */
import { FEEDBACK_PATH, findInContact, findPersonalText, readFeedback } from '../src/feedback';
import { parseVisit, VISITS_PAGE } from '../src/visitPaths';
import { loginPage, visitsPage, type StoredFeedback, type Totals } from './pages';
import { isPassword, login, logoutCookie, readSession, type Session } from './session';

// The few Cloudflare types used here; @cloudflare/workers-types clashes with the DOM types.
interface Fetcher {
  fetch(request: Request | string, init?: RequestInit): Promise<Response>;
}
/** Cloudflare's rate limiter: counts per key, in memory, for a minute at most. */
interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface Env {
  /** Set in wrangler.jsonc. */
  LOGIN_LIMIT?: RateLimit;
  FEEDBACK_LIMIT?: RateLimit;
  VISIT_LIMIT?: RateLimit;
  ASSETS: Fetcher;
  /** Secret, set in the Cloudflare dashboard. Without it the totals are closed to everyone. */
  VISITS_PASSWORD?: string;
  VISITS: { idFromName(name: string): unknown; get(id: unknown): Fetcher };
}
interface DurableObjectState {
  storage: {
    sql: {
      exec(query: string, ...args: unknown[]): { toArray(): Array<Record<string, unknown>> };
    };
  };
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;

/**
 * The numbers a visit adds one to: days and months, and tags within the month. Undefined when it
 * should not be counted. The country is Cloudflare's guess from the connection; the IP address
 * itself is not part of it.
 */
export function countFor(
  request: Request,
  now: Date,
): { periods: string[]; month: string; tags: string[] } | undefined {
  const { pathname } = new URL(request.url);
  // Sent by every current browser; keeps other websites from adding visits.
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return undefined;
  if (BOT.test(request.headers.get('User-Agent') ?? '')) return undefined;
  const day = now.toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const visit = parseVisit(pathname);
  if (!visit) return undefined;
  if (!visit.month) return { periods: [day], month, tags: visit.tags };
  const { country } = (request as { cf?: { country?: string } }).cf ?? {};
  // XX: unknown. Tor is `T1`, so not a country either.
  const known = country && /^[A-Z]{2}$/.test(country) && country !== 'XX';
  return {
    periods: [day, month],
    month,
    tags: [...visit.tags, ...(known ? [`country-${country}`] : [])],
  };
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      ...HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    },
  });
}

/** Limits against abuse: the form is open to everyone, and senders are not told apart. */
const FEEDBACK_PER_DAY = 50;
const FEEDBACK_STORED = 1000;
const MAX_BODY = 32_000;
/** A password, or the number of a message to delete. */
const MAX_FORM = 4_000;

/**
 * Whether this sender asks too often. The IP address is only the key of Cloudflare's own counter; it
 * is not stored or passed on here.
 */
async function tooOften(request: Request, limiter: RateLimit | undefined): Promise<boolean> {
  if (!limiter) return false;
  const key = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  return !(await limiter.limit({ key })).success;
}

/** The body as text, or undefined as soon as it is longer than `max` bytes. */
async function readBody(request: Request, max: number): Promise<string | undefined> {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Checks feedback again (the app already did) and stores it. */
async function takeFeedback(
  request: Request,
  counter: Fetcher,
  limiter: RateLimit | undefined,
): Promise<Response> {
  const answer = (status: number) => new Response(null, { status, headers: HEADERS });
  if (request.method !== 'POST') return answer(405);
  // Only from the form on this site.
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') return answer(403);
  if (await tooOften(request, limiter)) return answer(429);
  const body = await readBody(request, MAX_BODY);
  if (body === undefined) return answer(413);
  const feedback = readFeedback(parseJson(body));
  if (!feedback) return answer(400);
  const now = new Date();
  if (findPersonalText(feedback.message, now).length) return answer(422);
  if (findInContact(feedback.contact).length) return answer(422);
  const stored = await counter.fetch('https://counter/feedback', {
    method: 'POST',
    body: JSON.stringify({ day: now.toISOString().slice(0, 10), ...feedback }),
  });
  return answer(stored.status);
}

/** Login form, or the totals once logged in. The forms post to the same address. */
async function ownerPage(
  request: Request,
  password: string | undefined,
  counter: () => Fetcher,
  limiter: RateLimit | undefined,
): Promise<Response> {
  if (!password) return html(loginPage('unset'), 503);
  const now = new Date();
  const sessionUrl = ({ id }: Session) => `https://counter/session?${new URLSearchParams({ id })}`;
  const current = async () => {
    const session = await readSession(request, password, now);
    return session && (await counter().fetch(sessionUrl(session))).ok ? session : undefined;
  };
  if (request.method === 'POST') {
    // The cookie is SameSite=Strict already; this also stops another site from logging in or out.
    const from = request.headers.get('Sec-Fetch-Site');
    if (from && from !== 'same-origin') return html(loginPage(), 403);
    const body = await readBody(request, MAX_FORM);
    if (body === undefined) return html(loginPage(), 413);
    const form = new URLSearchParams(body);
    const remove = form.get('delete');
    if (remove !== null) {
      if (!(await current())) return html(loginPage(), 401);
      const query = new URLSearchParams({ id: remove });
      await counter().fetch(`https://counter/feedback?${query}`, { method: 'DELETE' });
      return new Response(null, {
        status: 303,
        headers: { ...HEADERS, Location: `${VISITS_PAGE}#feedback` },
      });
    }
    let cookie: string;
    if (form.has('logout')) {
      const session = await current();
      if (session) await counter().fetch(sessionUrl(session), { method: 'DELETE' });
      cookie = logoutCookie(VISITS_PAGE);
    } else if (await tooOften(request, limiter)) {
      return html(loginPage('often'), 429);
    } else if (await isPassword(form.get('password') ?? '', password)) {
      const made = await login(password, VISITS_PAGE, now);
      await counter().fetch('https://counter/session', {
        method: 'POST',
        body: JSON.stringify(made.session),
      });
      cookie = made.cookie;
    } else return html(loginPage('wrong'), 401);
    // Redirect, so that reloading the page does not send the form again.
    return new Response(null, {
      status: 303,
      headers: { ...HEADERS, Location: VISITS_PAGE, 'Set-Cookie': cookie },
    });
  }
  if (!(await current())) return html(loginPage(), 401);
  const totals = (await (await counter().fetch('https://counter/')).json()) as Totals;
  return html(visitsPage(totals, now, new URL(request.url).searchParams.get('maand')));
}

/** Holds the totals, the feedback and the owner's logins. One instance, so counting is atomic. */
export class VisitCounter {
  private readonly sql: DurableObjectState['storage']['sql'];

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS visits (period TEXT PRIMARY KEY, visitors INTEGER NOT NULL)',
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS tags (month TEXT, tag TEXT, visitors INTEGER NOT NULL, PRIMARY KEY (month, tag))',
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, message TEXT NOT NULL, contact TEXT NOT NULL)',
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, until INTEGER NOT NULL)',
    );
  }

  /** The owner's logins: POST adds one, GET tells whether it exists, DELETE ends it. */
  private async session(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      const { id, until } = (await request.json()) as Session;
      this.sql.exec('DELETE FROM sessions WHERE until <= ?', Math.floor(Date.now() / 1000));
      this.sql.exec('INSERT INTO sessions VALUES (?, ?)', id, until);
      return new Response(null, { status: 204 });
    }
    const id = new URL(request.url).searchParams.get('id');
    if (request.method === 'DELETE') {
      this.sql.exec('DELETE FROM sessions WHERE id = ?', id);
      return new Response(null, { status: 204 });
    }
    const found = this.sql.exec('SELECT id FROM sessions WHERE id = ?', id).toArray().length > 0;
    return new Response(null, { status: found ? 204 : 404 });
  }

  private async feedback(request: Request): Promise<Response> {
    if (request.method === 'DELETE') {
      const id = Number(new URL(request.url).searchParams.get('id'));
      this.sql.exec('DELETE FROM feedback WHERE id = ?', id);
      return new Response(null, { status: 204 });
    }
    const { day, message, contact } = (await request.json()) as StoredFeedback;
    const [n] = this.sql
      .exec('SELECT COUNT(*) AS stored, COALESCE(SUM(day = ?), 0) AS today FROM feedback', day)
      .toArray();
    if (Number(n!['stored']) >= FEEDBACK_STORED || Number(n!['today']) >= FEEDBACK_PER_DAY) {
      return new Response(null, { status: 429 });
    }
    this.sql.exec(
      'INSERT INTO feedback (day, message, contact) VALUES (?, ?, ?)',
      day,
      message,
      contact,
    );
    return new Response(null, { status: 204 });
  }

  /**
   * Only reachable from the Worker below: POST adds one to each number, GET lists everything;
   * `/feedback` stores (POST) or deletes (DELETE) feedback; `/session` is about the owner's logins.
   */
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/feedback') return this.feedback(request);
    if (pathname === '/session') return this.session(request);
    if (request.method === 'POST') {
      const { searchParams } = new URL(request.url);
      for (const period of searchParams.getAll('period')) {
        this.sql.exec(
          'INSERT INTO visits VALUES (?, 1) ON CONFLICT (period) DO UPDATE SET visitors = visitors + 1',
          period,
        );
      }
      for (const tag of searchParams.getAll('tag')) {
        this.sql.exec(
          'INSERT INTO tags VALUES (?, ?, 1) ON CONFLICT (month, tag) DO UPDATE SET visitors = visitors + 1',
          searchParams.get('month'),
          tag,
        );
      }
      return new Response(null, { status: 204 });
    }
    return Response.json({
      counts: this.sql.exec('SELECT period, visitors FROM visits ORDER BY period DESC').toArray(),
      tags: this.sql.exec('SELECT month, tag, visitors FROM tags').toArray(),
      feedback: this.sql
        .exec('SELECT id, day, message, contact FROM feedback ORDER BY id DESC')
        .toArray(),
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const counter = () => env.VISITS.get(env.VISITS.idFromName('total'));

    if (pathname.startsWith('/api/visit/')) {
      if (!parseVisit(pathname)) return new Response(null, { status: 404, headers: HEADERS });
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: HEADERS });
      if (await tooOften(request, env.VISIT_LIMIT)) {
        return new Response(null, { status: 429, headers: HEADERS });
      }
      const count = countFor(request, new Date());
      if (count) {
        const query = new URLSearchParams([
          ...count.periods.map((p) => ['period', p]),
          ['month', count.month],
          ...count.tags.map((t) => ['tag', t]),
        ]);
        // A new request: nothing from the visitor's own request is passed on.
        await counter().fetch(`https://counter/?${query}`, { method: 'POST' });
      }
      return new Response(null, { status: 204, headers: HEADERS });
    }
    if (pathname === FEEDBACK_PATH) {
      return takeFeedback(request, counter(), env.FEEDBACK_LIMIT);
    }
    if (pathname === VISITS_PAGE) {
      return ownerPage(request, env.VISITS_PASSWORD, counter, env.LOGIN_LIMIT);
    }
    // Existing files never get here. A missing program file (a deploy in progress, an old page) must
    // not fall back to index.html: with the caching rule for /assets/ the browser would keep that
    // HTML under the name of the script for a year, and the app would not start any more.
    if (pathname.startsWith('/assets/')) {
      return new Response(null, { status: 404, headers: HEADERS });
    }
    // Any other unknown address: the app, which reads the address itself.
    return env.ASSETS.fetch(new Request(new URL('/', request.url), request));
  },
};
