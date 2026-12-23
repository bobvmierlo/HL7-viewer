/** Shared by the app (src/visit.ts, src/network.ts) and the Worker (worker/index.ts). */

/** First visit of this browser today. */
export const VISIT_DAY = '/api/visit/day';
/** First visit of this browser this month (and so also today). */
export const VISIT_MONTH = '/api/visit/month';
/** Page with the totals, for the owner only (password). */
export const VISITS_PAGE = '/bezoekers';

/** Told once a month per browser. */
export const TRAITS = ['new', 'returning', 'computer', 'touch', 'nl', 'en'] as const;
/** Functions of the tool that are counted, once a month per browser. */
export const FEATURES = [
  'hl7',
  'edifact',
  'fhir',
  'hl7v3',
  'dicom',
  'example',
  'grid',
  'search',
  'edit',
  'anonymise',
  'ack',
  'json',
  'xml',
  'compare',
  'reference',
  'profile',
] as const;
export type Trait = (typeof TRAITS)[number];
export type Feature = (typeof FEATURES)[number];
export type Tag = Trait | Feature;

const TAGS: readonly string[] = [...TRAITS, ...FEATURES];

export interface Visit {
  month: boolean;
  tags: Tag[];
}

/** Address of a visit, e.g. `/api/visit/month/new.computer.nl`. */
export function visitPath({ month, tags }: Visit): string {
  const words = TAGS.filter((t) => (tags as string[]).includes(t));
  return [month ? VISIT_MONTH : VISIT_DAY, ...(words.length ? [words.join('.')] : [])].join('/');
}

/**
 * Reads such an address. Only the exact form that `visitPath` writes is accepted: known words, each
 * at most once and in fixed order. So the address cannot carry anything else, such as message text.
 */
export function parseVisit(path: string): Visit | undefined {
  const [, kind, words] = /^\/api\/visit\/(day|month)(?:\/([a-z0-9.]+))?$/.exec(path) ?? [];
  if (!kind) return undefined;
  const visit = { month: kind === 'month', tags: (words?.split('.') ?? []) as Tag[] };
  if (!visit.month && visit.tags.some((t) => (TRAITS as readonly string[]).includes(t))) {
    return undefined;
  }
  return visitPath(visit) === path ? visit : undefined;
}
