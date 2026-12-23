import i18n from './i18n';
import { SITE_URL } from './routes';
import { FEATURES, visitPath, type Feature, type Trait, type Visit } from './visitPaths';

const VISIT_KEY = 'hl7viewer.lastVisit';
const USAGE_KEY = 'hl7viewer.usage';

/** Only the public site counts (and takes feedback): not the offline file, a copy on an intranet, or a preview. */
export const COUNTS_VISITS = !__OFFLINE__ && window.location.origin === SITE_URL;

/** Functions used in this browser: still to be told, and already told this month. */
export interface Usage {
  month: string;
  pending: Feature[];
  sent: Feature[];
}

/** Stored usage, made valid for this month: what was told last month may be told again. */
export function readUsage(stored: string | null, month: string): Usage {
  let u: Partial<Usage> | null = null;
  try {
    u = JSON.parse(stored ?? 'null') as Partial<Usage> | null;
  } catch {
    // Unreadable: start again.
  }
  const known = (list: unknown) => FEATURES.filter((f) => Array.isArray(list) && list.includes(f));
  return { month, pending: known(u?.pending), sent: u?.month === month ? known(u.sent) : [] };
}

export function addUse(u: Usage, feature: Feature): Usage {
  if (u.pending.includes(feature) || u.sent.includes(feature)) return u;
  return { ...u, pending: [...u.pending, feature] };
}

export function markSent(u: Usage, told: readonly Feature[]): Usage {
  return {
    ...u,
    pending: u.pending.filter((f) => !told.includes(f)),
    sent: [...new Set([...u.sent, ...told])],
  };
}

/**
 * What to tell the server, if anything. The browser itself remembers the last day it was counted,
 * so the server can count unique visitors per day and month without recognising anyone.
 * Dates are `YYYY-MM-DD` (UTC, like the Worker).
 */
export function visitFor(
  last: string | null,
  today: string,
  traits: readonly Trait[],
  used: readonly Feature[],
): Visit | undefined {
  if (last === today) return undefined;
  if (last?.slice(0, 7) === today.slice(0, 7)) return { month: false, tags: [...used] };
  return { month: true, tags: [last ? 'returning' : 'new', ...traits, ...used] };
}

const today = () => new Date().toISOString().slice(0, 10);
const loadUsage = () => readUsage(localStorage.getItem(USAGE_KEY), today().slice(0, 7));
const saveUsage = (u: Usage) => localStorage.setItem(USAGE_KEY, JSON.stringify(u));

/**
 * Remember, in this browser only, that a function was used. Nothing is sent now: working with a
 * message never causes traffic. It goes along with the next daily count.
 */
export function trackUse(feature: Feature): void {
  if (!COUNTS_VISITS) return;
  try {
    const before = loadUsage();
    const after = addUse(before, feature);
    if (after !== before) saveUsage(after);
  } catch {
    // Counting must never get in the way of the tool.
  }
}

/**
 * Count this visit, at most once per day per browser. The address holds only words from the fixed
 * lists in visitPaths.ts; there is no body, query string, cookie or identifier. Together
 * with feedback the user sends (feedback.ts) this is the only network request in the app.
 */
export async function countVisit(): Promise<void> {
  if (!COUNTS_VISITS || !navigator.onLine) return;
  try {
    const day = today();
    const used = loadUsage().pending;
    const traits: Trait[] = [
      matchMedia('(pointer: coarse)').matches ? 'touch' : 'computer',
      i18n.language === 'en' ? 'en' : 'nl',
    ];
    const visit = visitFor(localStorage.getItem(VISIT_KEY), day, traits, used);
    if (!visit) return;
    // eslint-disable-next-line no-restricted-globals -- anonymous count, see above
    const res = await fetch(visitPath(visit), {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
    });
    // Not counted (blocked, offline): try again on the next visit.
    if (res.status !== 204) return;
    localStorage.setItem(VISIT_KEY, day);
    if (used.length) saveUsage(markSent(loadUsage(), used));
  } catch {
    // Counting must never get in the way of the tool. Without local storage a browser would be
    // counted on every visit, so then it is not counted at all.
  }
}
