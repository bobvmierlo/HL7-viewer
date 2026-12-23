/**
 * The only server-side code of the site: an anonymous visit counter, and the answer to addresses
 * without a file (the app, or a 404 for a missing program file). Everything else is served as
 * static assets (see `run_worker_first` in wrangler.jsonc).
 *
 * It stores one number per day and per month, and separate monthly numbers per trait, country and
 * function: never which of those belong together, so nothing about a visit or visitor. Only the owner's
 * login form has a body that is read, and Worker logs are switched off in wrangler.jsonc.
 */
import { parseVisit, VISITS_PAGE } from '../src/visitPaths';
import { loginPage, visitsPage, type Totals } from './pages';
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

/** Login form, or the totals once logged in. The form posts to the same address. */
async function ownerPage(
  request: Request,
  password: string | undefined,
  totals: () => Promise<Totals>,
): Promise<Response> {
  if (!password) return html(loginPage('unset'), 503);
  const now = new Date();
  if (request.method === 'POST') {
    const form = await request.formData().catch(() => new FormData());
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
  return html(visitsPage(await totals(), now, new URL(request.url).searchParams.get('maand')));
}

/** Holds the totals. One instance, so counting is atomic. */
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
  }

  /** Only reachable from the Worker below: POST adds one to each number, GET lists them all. */
  async fetch(request: Request): Promise<Response> {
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
    if (pathname === VISITS_PAGE) {
      return ownerPage(request, env.VISITS_PASSWORD, async () => {
        return (await (await counter().fetch('https://counter/')).json()) as Totals;
      });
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
