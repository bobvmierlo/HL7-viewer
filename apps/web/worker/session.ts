/**
 * Login for the owner's page: one password, and a signed cookie. The storage remembers which logins
 * exist (worker/index.ts), so that logging out really ends one.
 */

const COOKIE = '__Secure-bezoekers';
const DAYS = 7;

const encoder = new TextEncoder();

async function hmac(key: string, text: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', k, encoder.encode(text));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Compares keyed hashes, so timing reveals nothing about the expected text. */
async function same(a: string, b: string): Promise<boolean> {
  const key = crypto.randomUUID();
  return (await hmac(key, a)) === (await hmac(key, b));
}

export function isPassword(given: string, password: string): Promise<boolean> {
  return same(given, password);
}

const cookie = (value: string, maxAge: number, path: string) =>
  `${COOKIE}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

export interface Session {
  id: string;
  /** End time in seconds. */
  until: number;
}

/** The cookie holds the login and its end time, signed with the password: a new password ends it. */
export async function login(
  password: string,
  path: string,
  now: Date,
): Promise<{ session: Session; cookie: string }> {
  const maxAge = DAYS * 24 * 60 * 60;
  const until = Math.floor(now.getTime() / 1000) + maxAge;
  const id = crypto.randomUUID();
  const text = `${until}.${id}`;
  return {
    session: { id, until },
    cookie: cookie(`${text}.${await hmac(password, text)}`, maxAge, path),
  };
}

export const logoutCookie = (path: string) => cookie('', 0, path);

/** The login in a genuine cookie; the caller checks that it has not been ended. */
export async function readSession(
  request: Request,
  password: string,
  now: Date,
): Promise<Session | undefined> {
  const cookies = (request.headers.get('Cookie') ?? '').split(/;\s*/);
  const value = cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [, until, id, signature] = /^(\d+)\.([0-9a-f-]{36})\.([0-9a-f]+)$/.exec(value ?? '') ?? [];
  if (!until || !id || !signature || Number(until) * 1000 <= now.getTime()) return undefined;
  if (!(await same(signature, await hmac(password, `${until}.${id}`)))) return undefined;
  return { id, until: Number(until) };
}
