/**
 * The only server-side code of the site: an anonymous visit counter, and the answer to addresses
 * without a file (the app, or a 404 for a missing program file). Everything else is served as static assets (see `run_worker_first` in wrangler.jsonc).
 *
 * It stores one number per day and per month, nothing about a visit or visitor. A request body is
 * never read, and Worker logs are switched off in wrangler.jsonc.
 */
import { VISIT_DAY, VISIT_MONTH, VISITS_PAGE } from '../src/visitPaths';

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

export interface Count {
  /** `YYYY-MM-DD` or `YYYY-MM`. */
  period: string;
  visitors: number;
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;

/** Which periods a request counts for; none when it should not be counted. */
export function periodsFor(request: Request, now: Date): string[] {
  const { pathname } = new URL(request.url);
  // Sent by every current browser; keeps other websites from adding visits.
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return [];
  if (BOT.test(request.headers.get('User-Agent') ?? '')) return [];
  const day = now.toISOString().slice(0, 10);
  if (pathname === VISIT_DAY) return [day];
  if (pathname === VISIT_MONTH) return [day, day.slice(0, 7)];
  return [];
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return String(new Uint8Array(digest));
}

/** HTTP Basic authentication with any user name. Compares hashes, so timing reveals nothing. */
export async function isOwner(request: Request, password: string | undefined): Promise<boolean> {
  const encoded = /^Basic (.+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!password || !encoded) return false;
  let given: string;
  try {
    given = new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  return (await sha256(given.slice(given.indexOf(':') + 1))) === (await sha256(password));
}

function table(caption: string, head: string, rows: Count[]): string {
  const body = rows.map((r) => `<tr><td>${r.period}</td><td>${r.visitors}</td></tr>`).join('');
  return `<table><caption>${caption}</caption><thead><tr><th>${head}</th><th>Bezoekers / Visitors</th></tr></thead><tbody>${body || '<tr><td colspan="2">–</td></tr>'}</tbody></table>`;
}

export function visitsPage(counts: Count[]): string {
  const days = counts.filter((c) => c.period.length === 10).slice(0, 31);
  const months = counts.filter((c) => c.period.length === 7);
  return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Bezoekers | HL7 Viewer</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%;margin:2rem 0}caption{font-weight:600;text-align:left}th,td{text-align:left;padding:.25rem 0;border-bottom:1px solid #8885}th:last-child,td:last-child{text-align:right;font-variant-numeric:tabular-nums}</style></head>
<body><h1>Bezoekers / Visitors</h1>
<p>Aantal browsers dat de HL7 Viewer per dag en per maand opende (UTC). Alleen deze totalen worden bewaard.</p>
<p lang="en">Number of browsers that opened HL7 Viewer per day and per month (UTC). Only these totals are stored.</p>
${table('Per maand / Per month', 'Maand / Month', months)}
${table('Per dag / Per day', 'Dag / Day', days)}
<p><a href="/">HL7 Viewer</a></p></body></html>`;
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

/** Holds the totals. One instance, so counting is atomic. */
export class VisitCounter {
  private readonly sql: DurableObjectState['storage']['sql'];

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS visits (period TEXT PRIMARY KEY, visitors INTEGER NOT NULL)',
    );
  }

  /** Only reachable from the Worker below: POST adds one to each period, GET lists the totals. */
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      for (const period of new URL(request.url).searchParams.getAll('period')) {
        this.sql.exec(
          'INSERT INTO visits VALUES (?, 1) ON CONFLICT (period) DO UPDATE SET visitors = visitors + 1',
          period,
        );
      }
      return new Response(null, { status: 204 });
    }
    return Response.json(
      this.sql.exec('SELECT period, visitors FROM visits ORDER BY period DESC').toArray(),
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const counter = () => env.VISITS.get(env.VISITS.idFromName('total'));

    if (pathname === VISIT_DAY || pathname === VISIT_MONTH) {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: HEADERS });
      const periods = periodsFor(request, new Date());
      if (periods.length) {
        const query = new URLSearchParams(periods.map((p) => ['period', p]));
        // A new request: nothing from the visitor's own request is passed on.
        await counter().fetch(`https://counter/?${query}`, { method: 'POST' });
      }
      return new Response(null, { status: 204, headers: HEADERS });
    }
    if (pathname === VISITS_PAGE) {
      if (!(await isOwner(request, env.VISITS_PASSWORD))) {
        return new Response('Alleen voor de beheerder. / Owner only.', {
          status: 401,
          headers: {
            ...HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            'WWW-Authenticate': 'Basic realm="Bezoekers", charset="UTF-8"',
          },
        });
      }
      const counts = (await (await counter().fetch('https://counter/')).json()) as Count[];
      return new Response(visitsPage(counts), {
        headers: {
          ...HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        },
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
