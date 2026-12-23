import type { Reference } from '@hl7-viewer/hl7v2-defs';
import { docEntries, docEntry, type DocDefinitions } from './docReference';
import { canonicalVersion, entries } from './referenceModel';
import type { Route } from './routes';

/** A translate function: i18next's `t`, or the small one the prerender step uses. */
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface PageMeta {
  title: string;
  description: string;
}

/**
 * Title and description of a page. The prerender step writes them into the static HTML; the app
 * sets the same title when it navigates, so a page reads the same with and without JavaScript.
 * Without the reference (still loading) a definition page falls back to its id.
 */
export function pageMeta(
  t: Translate,
  route: Route,
  reference: Reference | null,
  defaultVersion: string,
  docs: DocDefinitions | null,
): PageMeta {
  if (route.doc) {
    const { kind, id } = route.doc;
    if (!id) {
      const count = docs ? docEntries(docs, kind).length : 0;
      return {
        title: t(`seo.doc.kindTitle.${kind}`),
        description: t(`seo.doc.kindDescription.${kind}`, { count }),
      };
    }
    const entry = docs ? docEntry(docs, route.doc) : undefined;
    const vars = { id: entry?.label ?? id, desc: entry?.desc || id };
    return {
      title: t(`seo.doc.itemTitle.${kind}`, vars),
      description: t(`seo.doc.itemDescription.${kind}`, vars),
    };
  }
  const ref = route.ref;
  if (!ref) return { title: t('seo.homeTitle'), description: t('seo.homeDescription') };
  if (!ref.kind) return { title: t('seo.refTitle'), description: t('seo.refDescription') };
  const kind = ref.kind;
  if (!ref.id) {
    const defs = reference?.versions.get(defaultVersion);
    const count = defs && reference ? entries(defs, reference.tables, kind).length : 0;
    return {
      title: t(`seo.kindTitle.${kind}`),
      description: t(`seo.kindDescription.${kind}`, { count }),
    };
  }
  const id = ref.id;
  const version = reference
    ? (ref.version ??
      canonicalVersion(reference.versions, reference.tables, kind, id, defaultVersion))
    : (ref.version ?? defaultVersion);
  const defs = reference?.versions.get(version);
  const tables = reference?.tables;
  let key: string = kind;
  let desc = '';
  let count = 0;
  let alias = '';
  if (defs && tables) {
    switch (kind) {
      case 'message': {
        const structure = defs.messages[id] ? id : defs.events[id];
        if (structure && structure !== id) {
          key = 'event';
          alias = structure;
        }
        desc = (structure && defs.messages[structure]?.desc) || '';
        break;
      }
      case 'segment':
        desc = defs.segments[id]?.desc ?? '';
        count = defs.segments[id]?.fields.length ?? 0;
        break;
      case 'datatype':
        desc = defs.datatypes[id]?.desc ?? '';
        count = defs.datatypes[id]?.components?.length ?? 0;
        break;
      case 'table':
        desc = tables[id]?.desc ?? '';
        count = Object.keys(tables[id]?.values ?? {}).length;
        break;
    }
  }
  const vars = { id, desc: desc || id, count, alias, version };
  return {
    title: t(`seo.itemTitle.${key}`, vars),
    description: t(`seo.itemDescription.${key}`, vars),
  };
}
