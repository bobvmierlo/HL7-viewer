/** Shared by the app (src/visit.ts, src/network.ts) and the Worker (worker/index.ts). */

/** First visit of this browser today. */
export const VISIT_DAY = '/api/visit/day';
/** First visit of this browser this month (and so also today). */
export const VISIT_MONTH = '/api/visit/month';
/** Page with the totals, for the owner only (password). */
export const VISITS_PAGE = '/bezoekers';
