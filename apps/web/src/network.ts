export type RequestKind = 'app' | 'extension' | 'other';

export interface SeenRequest {
  /** Origin and path only: a query string is not shown (and the app never adds one). */
  url: string;
  kind: RequestKind;
  /** What started it, from the Resource Timing API (`script`, `img`, `fetch`, …). */
  initiator: string;
}

/**
 * Classify a resource the browser loaded. `blob:` and `data:` URLs never touch the network (a
 * download or export made in the page) and are not counted at all.
 */
export function classifyRequest(
  name: string,
  initiator: string,
  origin: string,
): SeenRequest | undefined {
  let url: URL;
  try {
    url = new URL(name);
  } catch {
    return undefined;
  }
  if (url.protocol === 'blob:' || url.protocol === 'data:') return undefined;
  const short = `${url.origin === 'null' ? url.protocol : url.origin}${url.pathname}`;
  if (/^(chrome|moz|safari-web|ms-browser)-extension:$/.test(url.protocol)) {
    return { url: short, kind: 'extension', initiator };
  }
  return { url: short, kind: url.origin === origin ? 'app' : 'other', initiator };
}
