import { DOC_KINDS, standardOf, type DocKind, type DocRef, type DocStandard } from './docReference';
import type { RefKind } from './referenceModel';

/**
 * URLs of the site. Shared by the app (address bar, links) and the build step that prerenders a
 * static page per URL (apps/web/seo), so both always agree.
 *
 * Dutch is the main language and lives at the root; English lives under `/en/`. The reference has
 * one URL per definition, without the HL7 version: the page shows the default version and the
 * version is only added (`?v=2.4`) when someone picks another one in the app.
 */

export const SITE_URL = 'https://interopviewer.nl';
/** Address the site had before. It is still served, only to send visitors on (see src/moved.ts). */
export const OLD_SITE_URL = 'https://hl7-viewer.imagingexperts.nl';

export type Lang = 'nl' | 'en';
export const LANGS: readonly Lang[] = ['nl', 'en'];

const BASE: Record<Lang, string> = { nl: '/naslag', en: '/en/reference' };

/** Path segment per kind, in the language of the page. */
export const KIND_SLUGS: Record<Lang, Record<RefKind, string>> = {
  nl: { message: 'bericht', segment: 'segment', datatype: 'datatype', table: 'tabel' },
  en: { message: 'message', segment: 'segment', datatype: 'datatype', table: 'table' },
};

export const REF_KINDS: readonly RefKind[] = ['message', 'segment', 'datatype', 'table'];

const DOC_SLUGS: Record<Lang, Record<DocKind, string>> = {
  nl: { resource: 'resource', type: 'datatype', code: 'codelijst', tag: 'tag', uid: 'uid' },
  en: { resource: 'resource', type: 'datatype', code: 'code-list', tag: 'tag', uid: 'uid' },
};

export interface RefRoute {
  /** Absent: the overview of the whole reference. */
  kind?: RefKind;
  id?: string;
  /** Only when the URL names one (`?v=2.4`). */
  version?: string;
}

export interface Route {
  lang: Lang;
  /** Absent: the viewer itself (home). */
  ref?: RefRoute;
  /** The reference of FHIR or DICOM, instead of `ref`. */
  doc?: DocRef;
}

export function homePath(lang: Lang): string {
  return lang === 'nl' ? '/' : '/en/';
}

/** `/naslag`, `/naslag/segment`, `/naslag/segment/PID`, `/en/reference/table/0001?v=2.4`. */
export function refPath(lang: Lang, ref: RefRoute = {}): string {
  let path = BASE[lang];
  if (ref.kind) {
    path += `/${KIND_SLUGS[lang][ref.kind]}`;
    if (ref.id) path += `/${encodeURIComponent(ref.id)}`;
  }
  return ref.version ? `${path}?v=${encodeURIComponent(ref.version)}` : path;
}

/** `/naslag/fhir` (its first list), `/naslag/fhir/codelijst`, `/naslag/dicom/tag/00100010`. */
function docPath(lang: Lang, { kind, id }: DocRef): string {
  const standard = standardOf(kind);
  const path = `${BASE[lang]}/${standard}`;
  if (id) return `${path}/${DOC_SLUGS[lang][kind]}/${encodeURIComponent(id)}`;
  return kind === DOC_KINDS[standard][0] ? path : `${path}/${DOC_SLUGS[lang][kind]}`;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // the reference then says it is not defined
  }
}

export function routePath(route: Route): string {
  if (route.doc) return docPath(route.lang, route.doc);
  return route.ref ? refPath(route.lang, route.ref) : homePath(route.lang);
}

/** Read a URL back; anything unknown is the home page of its language. */
export function parseRoute(pathname: string, search = ''): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  const lang: Lang = path === '/en' || path.startsWith('/en/') ? 'en' : 'nl';
  const base = BASE[lang];
  if (path !== base && !path.startsWith(base + '/')) return { lang };
  const parts = path.slice(base.length + 1).split('/');
  const [slug, rawId] = parts;
  if (slug === 'fhir' || slug === 'dicom') {
    const standard: DocStandard = slug;
    const kinds = DOC_KINDS[standard];
    const kind = kinds.find((k) => DOC_SLUGS[lang][k] === parts[1]?.toLowerCase());
    if (!kind) return { lang, doc: { kind: kinds[0]! } };
    return { lang, doc: { kind, ...(parts[2] ? { id: decode(parts[2]) } : {}) } };
  }
  const ref: RefRoute = {};
  if (slug) {
    const kind = REF_KINDS.find((k) => KIND_SLUGS[lang][k] === slug.toLowerCase());
    if (!kind) return { lang, ref: {} };
    ref.kind = kind;
    if (rawId) {
      ref.id = decode(rawId);
    }
  }
  const version = new URLSearchParams(search).get('v');
  if (version) ref.version = version;
  return { lang, ref };
}

/** The same page in the other language. */
export function translateRoute(route: Route, lang: Lang): Route {
  return { ...route, lang };
}

export function absoluteUrl(path: string): string {
  return SITE_URL + path;
}
