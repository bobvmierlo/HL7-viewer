import { SITE_URL } from './routes';
import { VISIT_DAY, VISIT_MONTH } from './visitPaths';

const STORAGE_KEY = 'hl7viewer.lastVisit';

/** Only the public site counts: not the offline file, a copy on an intranet, or a preview. */
export const COUNTS_VISITS = !__OFFLINE__ && window.location.origin === SITE_URL;

/**
 * Which request to send, if any. The browser itself remembers the last day it was counted, so the
 * server can count unique visitors per day and month without recognising anyone.
 * Dates are `YYYY-MM-DD` (UTC, like the Worker).
 */
export function visitPath(last: string | null, today: string): string | undefined {
  if (last === today) return undefined;
  return last?.slice(0, 7) === today.slice(0, 7) ? VISIT_DAY : VISIT_MONTH;
}

/**
 * Count this visit, at most once per day per browser. The request has a fixed address and no body,
 * query string, cookie or identifier. This is the only network request in the app.
 */
export async function countVisit(): Promise<void> {
  if (!COUNTS_VISITS || !navigator.onLine) return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const path = visitPath(localStorage.getItem(STORAGE_KEY), today);
    if (!path) return;
    // eslint-disable-next-line no-restricted-globals -- the one exception, see above
    const res = await fetch(path, { method: 'POST', credentials: 'omit', cache: 'no-store' });
    // Not counted (blocked, offline): try again on the next visit.
    if (res.status === 204) localStorage.setItem(STORAGE_KEY, today);
  } catch {
    // Counting must never get in the way of the tool. Without local storage a browser would be
    // counted on every visit, so then it is not counted at all.
  }
}
