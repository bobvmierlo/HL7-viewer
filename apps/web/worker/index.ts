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
import { FEEDBACK_PATH, findPersonalText, readFeedback } from '../src/feedback';
import { parseVisit, VISITS_PAGE } from '../src/visitPaths';
import { loginPage, visitsPage, type StoredFeedback, type Totals } from './pages';
import { isLoggedIn, isPassword, loginCookie, logoutCookie } from './session';

// The few Cloudflare types used here; @cloudflare/workers-types clashes with the DOM types.
interface Fetcher {
  fetch(request: Request | string, init?: RequestInit): Promise<Response>;
}
interface Env {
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
 * itself is not used or stored.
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

/** Checks feedback again (the app already did) and stores it. */
async function takeFeedback(request: Request, counter: Fetcher): Promise<Response> {
  const answer = (status: number) => new Response(null, { status, headers: HEADERS });
  if (request.method !== 'POST') return answer(405);
  // Only from the form on this site.
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') return answer(403);
  if (Number(request.headers.get('Content-Length') ?? Infinity) > MAX_BODY) return answer(413);
  const feedback = readFeedback(await request.json().catch(() => undefined));
  if (!feedback) return answer(400);
  const now = new Date();
  if (findPersonalText(feedback.message, now).length) return answer(422);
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
): Promise<Response> {
  if (!password) return html(loginPage('unset'), 503);
  const now = new Date();
  if (request.method === 'POST') {
    const form = await request.formData().catch(() => new FormData());
    const remove = form.get('delete');
    if (remove !== null) {
      if (!(await isLoggedIn(request, password, now))) return html(loginPage(), 401);
      const query = new URLSearchParams({ id: String(remove) });
      await counter().fetch(`https://counter/feedback?${query}`, { method: 'DELETE' });
      return new Response(null, {
        status: 303,
        headers: { ...HEADERS, Location: `${VISITS_PAGE}#feedback` },
      });
    }
    let cookie: string;
    if (form.has('logout')) cookie = logoutCookie(VISITS_PAGE);
    else if (await isPassword(String(form.get('password') ?? ''), password)) {
      cookie = await loginCookie(password, VISITS_PAGE, now);
    } else return html(loginPage('wrong'), 401);
    // Redirect, so that reloading the page does not send the form again.
    return new Response(null, {
      status: 303,
      headers: { ...HEADERS, Location: VISITS_PAGE, 'Set-Cookie': cookie },
    });
  }
  if (!(await isLoggedIn(request, password, now))) return html(loginPage(), 401);
  const totals = (await (await counter().fetch('https://counter/')).json()) as Totals;
  return html(visitsPage(totals, now, new URL(request.url).searchParams.get('maand')));
}

/** Holds the totals and the feedback. One instance, so counting is atomic. */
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
   * `/feedback` stores (POST) or deletes (DELETE) feedback.
   */
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === '/feedback') return this.feedback(request);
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
    if (pathname === FEEDBACK_PATH) return takeFeedback(request, counter());
    if (pathname === VISITS_PAGE) return ownerPage(request, env.VISITS_PASSWORD, counter);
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
