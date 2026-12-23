import { FEEDBACK_PATH } from './feedback';
import { parseVisit } from './visitPaths';

/**
 * - `site`: a request to this site that is not one of the tool's own files, for instance a script
 *   that security or VPN software on the device injected into the page (it is then answered by
 *   that software on the way out, but it does leave the browser).
 * - `other`: a request to another website.
 */
export type RequestKind = 'site' | 'other';

export interface SeenRequest {
  /** Origin and path only: a query string is not shown (and the app never adds one). */
  url: string;
  kind: RequestKind;
  /** What started it, from the Resource Timing API (`script`, `img`, `fetch`, …). */
  initiator: string;
}

/** The parts of a `PerformanceResourceTiming` entry that decide whether data left the browser. */
export interface ResourceEntry {
  name: string;
  initiatorType: string;
  transferSize?: number;
  decodedBodySize?: number;
  /** `'cache'` when served from the browser's cache (Chromium); not every browser has it. */
  deliveryType?: string;
}

/** The tool's own files: fetched to run the app, they carry no data from the page. */
function isAppFile(path: string): boolean {
  return (
    path.startsWith('/assets/') ||
    /^\/(icon\.svg|og-image\.png|manifest\.webmanifest|sw\.js|registerSW\.js|workbox-[\w-]+\.js|favicon\.ico)$/.test(
      path,
    )
  );
}

/** Initiators that can send a request body (and so data), unlike loading a script or an image. */
const CAN_SEND = new Set(['fetch', 'xmlhttprequest', 'beacon']);

/**
 * Decide whether a resource the browser loaded is a request that left the browser and could carry
 * data, and if so, what it was. Everything else is not counted:
 * - `blob:` and `data:` URLs (a download or export made in the page);
 * - files inside the browser itself, such as those of an extension (`chrome-extension:` …);
 * - responses from the browser's cache or the service worker, which never reach a server;
 * - the tool's own program files on this site (no query string, not sent with fetch or a beacon);
 * - the anonymous visit count (visit.ts), named in the footer: only addresses made of words from a
 *   fixed list, which have no room for data;
 * - feedback the user sends with the form (feedback.ts), after a check for patient data.
 */
export function classifyRequest(entry: ResourceEntry, origin: string): SeenRequest | undefined {
  let url: URL;
  try {
    url = new URL(entry.name);
  } catch {
    return undefined;
  }
  if (!/^https?:$/.test(url.protocol)) return undefined;
  const fromCache =
    entry.deliveryType === 'cache' ||
    (entry.transferSize === 0 && (entry.decodedBodySize ?? 0) > 0);
  if (fromCache) return undefined;
  const short = `${url.origin}${url.pathname}`;
  const initiator = entry.initiatorType;
  if (url.origin !== origin) return { url: short, kind: 'other', initiator };
  if (!url.search && isAppFile(url.pathname) && !CAN_SEND.has(initiator)) return undefined;
  const own = parseVisit(url.pathname) || (url.pathname === FEEDBACK_PATH && initiator === 'fetch');
  if (entry.name === short && own) return undefined;
  return { url: short, kind: 'site', initiator };
}
