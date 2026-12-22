/** Login for the owner's page: one password, and a signed cookie instead of stored sessions. */

const COOKIE = '__Secure-bezoekers';
const DAYS = 30;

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

/** The cookie holds only its end time, signed with the password: a new password ends it. */
export async function loginCookie(password: string, path: string, now: Date): Promise<string> {
  const maxAge = DAYS * 24 * 60 * 60;
  const until = String(Math.floor(now.getTime() / 1000) + maxAge);
  return cookie(`${until}.${await hmac(password, until)}`, maxAge, path);
}

export const logoutCookie = (path: string) => cookie('', 0, path);

export async function isLoggedIn(request: Request, password: string, now: Date): Promise<boolean> {
  const cookies = (request.headers.get('Cookie') ?? '').split(/;\s*/);
  const value = cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [, until, signature] = /^(\d+)\.([0-9a-f]+)$/.exec(value ?? '') ?? [];
  if (!until || !signature || Number(until) * 1000 <= now.getTime()) return false;
  return same(signature, await hmac(password, until));
}
