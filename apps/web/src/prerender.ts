/**
 * Static pages for search engines and visitors without JavaScript. Runs at build time only (see
 * the prerender plugin in vite.config.ts): for the home page, the reference overview, each kind
 * and every definition it writes an HTML file with its own title, description, canonical URL,
 * language alternates and readable content. The app bundle on each page then takes over and
 * shows the same page interactively.
 */
import {
  DEFAULT_VERSION,
  preloadAll,
  type ElementDef,
  type Reference,
  type StructureNode,
} from '@hl7-viewer/hl7v2-defs';
import { applyProfiles, NL_BASE } from '@hl7-viewer/hl7v2-profiles';
import { loadDicomDictionary } from '@hl7-viewer/dicom';
import { loadFhirDefinitions } from '@hl7-viewer/fhir';
import nl from './locales/nl.json';
import en from './locales/en.json';
import {
  canonicalVersion,
  cardinality,
  entries,
  eventsUsing,
  messagesWithSegment,
  repeats,
  usages,
  versionsWith,
  type RefEntry,
  type RefKind,
} from './referenceModel';
import {
  DOC_KINDS,
  docEntries,
  docUsages,
  elementsOf,
  partsOf,
  splitType,
  typeRef,
  type DocDefinitions,
  type DocKind,
  type DocRef,
  type DocStandard,
} from './docReference';
import {
  absoluteUrl,
  homePath,
  LANGS,
  REF_KINDS,
  refPath,
  routePath,
  SITE_URL,
  type Lang,
  type RefRoute,
  type Route,
} from './routes';
import { pageMeta, type Translate } from './seo';

const LOCALES: Record<Lang, unknown> = { nl, en };

/** Minimal i18next-compatible lookup: nested keys, `{{var}}`, `_one`/`_other` plurals. */
export function translator(lang: Lang): Translate {
  const lookup = (key: string): unknown =>
    key
      .split('.')
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], LOCALES[lang]);
  return (key, vars = {}) => {
    let text = lookup(key);
    if (typeof text !== 'string' && typeof vars.count === 'number') {
      text = lookup(`${key}_${vars.count === 1 ? 'one' : 'other'}`);
    }
    if (typeof text !== 'string') throw new Error(`Missing translation ${lang}:${key}`);
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ''));
  };
}

export function esc(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** JSON-LD inside a <script> element: `<` must not close it. Data blocks are not executed. */
function jsonLd(data: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;
}

export interface Page {
  route: Route;
  /** File in dist/, e.g. `naslag/segment/PID.html`. */
  file: string;
  html: string;
  /**
   * False for definitions that only the Dutch profile adds (Z-segments, Dutch tables): those pages
   * exist (deep links keep working) but carry `noindex` and are left out of the sitemap and the
   * static lists.
   */
  index: boolean;
}

/** Where a page lives in dist/, matching Cloudflare's `auto-trailing-slash` HTML handling. */
export function fileFor(route: Route): string {
  const path = routePath(route);
  if (path.endsWith('/')) return `${path.slice(1)}index.html`;
  return `${path.slice(1)}.html`;
}

const link = 'text-teal-700 underline-offset-2 hover:underline dark:text-teal-400';
const code = 'font-mono text-teal-700 hover:underline dark:text-teal-400';
const th = 'border-b border-slate-300 px-2 py-1 text-left font-semibold dark:border-slate-700';
const td = 'border-b border-slate-100 px-2 py-0.5 align-top dark:border-slate-800';

interface Site {
  reference: Reference;
  docs: DocDefinitions;
  /** The standard plus the Dutch profile: only used for definitions the profile adds. */
  withNl: Reference;
  /** Profile-only definitions: `segment:ZCO`, `table:9999`. */
  nlOnly: Set<string>;
  /** Every id that gets a page, per kind, sorted, with the newest description. */
  lists: Record<RefKind, RefEntry[]>;
  /** The ids in the static lists and the sitemap: `lists` without the profile-only definitions. */
  listed: Record<RefKind, RefEntry[]>;
  appVersion: string;
}

function a(lang: Lang, ref: RefRoute, text: string, cls = code): string {
  return `<a class="${cls}" href="${esc(refPath(lang, ref))}">${esc(text)}</a>`;
}

/** All ids of a kind across every version, newest description first. */
function unionEntries(reference: Reference, kind: RefKind, extra: RefEntry[]): RefEntry[] {
  const seen = new Map<string, RefEntry>();
  const versions = [...reference.versions.values()].reverse();
  for (const defs of versions) {
    for (const e of entries(defs, reference.tables, kind)) if (!seen.has(e.id)) seen.set(e.id, e);
    if (kind === 'table') break;
  }
  for (const e of extra) if (!seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()].sort((x, y) => x.id.localeCompare(y.id));
}

function siteFor(reference: Reference, docs: DocDefinitions, appVersion: string): Site {
  const withNl = applyProfiles(reference, [NL_BASE]);
  const nlOnly = new Set<string>();
  const nlSegments: RefEntry[] = Object.entries(NL_BASE.segments ?? {})
    .filter(([id]) => ![...reference.versions.values()].some((d) => id in d.segments))
    .map(([id, s]) => {
      nlOnly.add(`segment:${id}`);
      return { id, desc: s.desc };
    });
  const nlTables: RefEntry[] = Object.entries(withNl.tables)
    .filter(([id]) => !(id in reference.tables))
    .map(([id, tb]) => {
      nlOnly.add(`table:${id}`);
      return { id, desc: tb.desc };
    });
  const lists = {
    message: unionEntries(reference, 'message', []),
    segment: unionEntries(reference, 'segment', nlSegments),
    datatype: unionEntries(reference, 'datatype', []),
    table: unionEntries(reference, 'table', nlTables),
  };
  const listed = Object.fromEntries(
    REF_KINDS.map((kind) => [kind, lists[kind].filter((e) => !nlOnly.has(`${kind}:${e.id}`))]),
  ) as Record<RefKind, RefEntry[]>;
  return { reference, docs, withNl, nlOnly, lists, listed, appVersion };
}

/** Header, content and footer of a static page. */
function layout(site: Site, route: Route, main: string, crumbs: Array<[string, string]>): string {
  const t = translator(route.lang);
  const other: Lang = route.lang === 'nl' ? 'en' : 'nl';
  const nav = crumbs.length
    ? `<nav aria-label="breadcrumb" class="text-sm text-slate-600 dark:text-slate-400"><ol class="flex flex-wrap gap-1">${crumbs
        .map(([href, text], i) =>
          i === crumbs.length - 1
            ? `<li aria-current="page">${esc(text)}</li>`
            : `<li><a class="${link}" href="${esc(href)}">${esc(text)}</a> ›</li>`,
        )
        .join('')}</ol></nav>`
    : '';
  return `<div class="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
<header class="border-b border-slate-200 dark:border-slate-800"><div class="mx-auto flex max-w-[112rem] flex-wrap items-center justify-between gap-3 px-4 py-3">
<div><p class="text-xl font-bold"><a href="${homePath(route.lang)}">${esc(t('app.title'))}</a></p><p class="text-sm text-slate-600 dark:text-slate-400">${esc(t('app.tagline'))}</p></div>
<nav class="flex gap-4 text-sm"><a class="${link}" href="${homePath(route.lang)}">${esc(t('seo.home'))}</a><a class="${link}" href="${refPath(route.lang)}">${esc(t('seo.reference'))}</a><a class="${link}" href="${esc(routePath({ ...route, lang: other }))}" hreflang="${other}" lang="${other}">${other.toUpperCase()}</a></nav>
</div></header>
<main class="mx-auto max-w-[112rem] space-y-4 px-4 py-6">${nav}${main}</main>
<footer class="border-t border-slate-200 dark:border-slate-800"><div class="mx-auto max-w-[112rem] space-y-1 px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
<p>${esc(t('footer.disclaimer'))}</p><p>${esc(t('footer.sources'))}</p><p>${esc(t('footer.trademark'))}</p>
<p>${esc(t('footer.visits'))}</p>
<p>Interop Viewer v${esc(site.appVersion)} · <a class="underline" href="https://github.com/bobvmierlo/HL7-viewer" rel="noopener noreferrer">${esc(t('footer.source'))}</a> · <a class="underline" href="/licenses.txt">${esc(t('credits.link'))}</a></p>
</div></footer></div>`;
}

const aboutFeatures = (lang: Lang) => Object.values((lang === 'en' ? en : nl).about.features);

/** The about text; the React `About` component renders the same keys. */
export function aboutHtml(lang: Lang): string {
  const t = translator(lang);
  const features = aboutFeatures(lang)
    .map((f) => `<li>${esc(f)}</li>`)
    .join('');
  const part = (heading: string, body: string) =>
    `<div class="space-y-1"><h3 class="font-semibold">${esc(t(heading))}</h3>${body}</div>`;
  return `<section class="space-y-3 text-sm leading-relaxed" aria-labelledby="about">
<h2 id="about" class="text-lg font-semibold">${esc(t('about.heading'))}</h2>
<p>${esc(t('about.intro'))}</p>
<div class="grid gap-x-10 gap-y-3 md:grid-cols-3">
${part('about.featuresHeading', `<ul class="list-disc space-y-1 pl-5">${features}</ul>`)}
${part('about.privacyHeading', `<p>${esc(t('about.privacy'))}</p>`)}
${part('about.audienceHeading', `<p>${esc(t('about.audience'))}</p>`)}
</div>
<p><a class="${link}" href="${refPath(lang)}">${esc(t('about.referenceLink'))}</a></p>
</section>`;
}

function homeMain(lang: Lang): string {
  const t = translator(lang);
  return `<h1 class="text-2xl font-bold">${esc(t('seo.homeTitle'))}</h1><p>${esc(t('app.tagline'))}</p>${aboutHtml(lang)}`;
}

const STANDARDS: readonly DocStandard[] = ['fhir', 'dicom'];

function docLink(lang: Lang, doc: DocRef, text: string, cls = code): string {
  return `<a class="${cls}" href="${esc(routePath({ lang, doc }))}">${esc(text)}</a>`;
}

/** A list of FHIR or DICOM; only FHIR definitions have a static page of their own to link to. */
function docKindMain(site: Site, lang: Lang, kind: DocKind): string {
  const t = translator(lang);
  const own = hasPages(kind);
  const all = docEntries(site.docs, kind);
  const rows = all
    .filter((e) => kind !== 'tag' || !site.docs.dicom.tags[e.id]![3])
    .map(
      (e) =>
        `<tr><td>${own ? docLink(lang, { kind, id: e.id }, e.label) : esc(e.label)}</td><td>${esc(e.desc)}</td></tr>`,
    )
    .join('');
  return `<h1 class="text-2xl font-bold">${esc(t(`seo.doc.kindTitle.${kind}`).split(' | ')[0]!)}</h1>
<p>${esc(t(`seo.doc.kindDescription.${kind}`, { count: all.length }))}</p>
<table class="text-sm"><thead><tr><th class="${th}">${esc(t('ref.col.code'))}</th><th class="${th}">${esc(t('ref.col.desc'))}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/** Thousands of tags and identifiers with one line each: they are in the list and in the app. */
const hasPages = (kind: DocKind) => kind !== 'tag' && kind !== 'uid';

function docItemMain(site: Site, lang: Lang, kind: DocKind, id: string): string {
  const t = translator(lang);
  const { fhir } = site.docs;
  const typeLink = (type: string) => {
    const ref = typeRef(fhir, type);
    return ref ? docLink(lang, ref, type) : esc(type);
  };
  const head = (...cols: string[]) =>
    `<thead><tr>${cols.map((c) => `<th class="${th}">${esc(t(c))}</th>`).join('')}</tr></thead>`;
  const table = (type: string) => {
    const rows = elementsOf(fhir, type)
      .map((el) => {
        const types = el.types
          .map((x) => {
            const { name, targets } = splitType(x);
            return targets.length
              ? `${typeLink(name)}(${targets.map(typeLink).join(' | ')})`
              : typeLink(name);
          })
          .join(' | ');
        const codes = el.codeList
          ? ` (${docLink(lang, { kind: 'code', id: el.codeList }, el.codeList)})`
          : '';
        const path = `${type}.${el.name}`;
        return `<tr id="${esc(path)}"><td class="${td} font-mono">${esc(path)}</td><td class="${td}">${el.min}..${el.max || '*'}</td><td class="${td}">${types}</td><td class="${td}">${esc(el.desc)}${codes}</td></tr>`;
      })
      .join('');
    return `<div class="overflow-x-auto"><table class="text-sm">${head('ref.col.element', 'doc.row.cardinality', 'doc.row.datatype', 'ref.col.desc')}<tbody>${rows}</tbody></table></div>`;
  };
  const parts: string[] = [];
  let desc = '';
  if (kind === 'code') {
    const rows = Object.entries(fhir.codes[id]!)
      .map(
        ([c, d]) =>
          `<tr><td class="${td} font-mono">${esc(c)}</td><td class="${td}">${esc(d)}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table class="text-sm">${head('ref.col.code', 'ref.col.desc')}<tbody>${rows}</tbody></table>`,
    );
  } else {
    desc = fhir.types[id]!.desc;
    if (fhir.types[id]!.kind === 'primitive') parts.push(`<p>${esc(t('ref.doc.primitive'))}</p>`);
    else parts.push(table(id));
    for (const part of partsOf(fhir, id)) {
      parts.push(`<h2 class="font-semibold font-mono">${esc(part)}</h2>${table(part)}`);
    }
  }
  parts.push(
    linkList(
      t(kind === 'resource' ? 'ref.doc.referencedBy' : 'ref.usedIn'),
      docUsages(fhir, { kind, id }).map((u) => docLink(lang, u.ref, u.path)),
    ),
  );
  return `<p class="text-xs tracking-wide text-slate-500 uppercase">${esc(t(`ref.doc.kind.${kind}`))} · ${esc(t('ref.standard.fhir'))}</p>
<h1 class="text-2xl font-bold"><span class="font-mono">${esc(id)}</span>${desc ? ` – ${esc(desc)}` : ''}</h1>
${parts.join('\n')}
<p><a class="${link}" href="${homePath(lang)}">${esc(t('seo.openInViewer'))}</a></p>`;
}

const POPULAR: Record<RefKind, string[]> = {
  message: [
    'ADT_A01',
    'ADT_A04',
    'ADT_A08',
    'ORM_O01',
    'ORU_R01',
    'OML_O21',
    'SIU_S12',
    'MDM_T02',
    'ACK',
  ],
  segment: ['MSH', 'EVN', 'PID', 'PV1', 'ORC', 'OBR', 'OBX', 'NTE', 'SCH', 'TXA', 'ZCO'],
  datatype: ['CX', 'XPN', 'XAD', 'XCN', 'CE', 'CWE', 'TS', 'HD', 'EI'],
  table: ['0001', '0003', '0004', '0076', '0085', '0119', '0203'],
};

function refIndexMain(site: Site, lang: Lang): string {
  const t = translator(lang);
  const sections = REF_KINDS.map((kind) => {
    const known = new Set(site.listed[kind].map((e) => e.id));
    const popular = POPULAR[kind]
      .filter((id) => known.has(id))
      .map((id) => a(lang, { kind, id }, id))
      .join(', ');
    return `<section class="space-y-1"><h2 class="text-lg font-semibold">${a(lang, { kind }, t(`ref.kind.${kind}`), link)}</h2>
<p>${esc(t(`seo.kindDescription.${kind}`, { count: site.listed[kind].length }))}</p><p>${popular}</p></section>`;
  }).join('');
  const docSections = STANDARDS.flatMap((s) => DOC_KINDS[s])
    .map(
      (kind) =>
        `<section class="space-y-1"><h2 class="text-lg font-semibold">${docLink(lang, { kind }, t(`seo.doc.kindTitle.${kind}`).split(' | ')[0]!, link)}</h2>
<p>${esc(t(`seo.doc.kindDescription.${kind}`, { count: docEntries(site.docs, kind).length }))}</p></section>`,
    )
    .join('');
  return `<h1 class="text-2xl font-bold">${esc(t('seo.refTitle').split(' | ')[0]!)}</h1><p>${esc(t('seo.refDescription'))}</p>${sections}${docSections}`;
}

function kindMain(site: Site, lang: Lang, kind: RefKind): string {
  const t = translator(lang);
  const rows = site.listed[kind]
    .map(
      (e) =>
        `<tr><td class="${td}">${a(lang, { kind, id: e.id }, e.id)}</td><td class="${td}">${esc(e.alias ? `→ ${e.alias}` : e.desc)}</td></tr>`,
    )
    .join('');
  return `<h1 class="text-2xl font-bold">${esc(t(`seo.kindTitle.${kind}`).split(' | ')[0]!)}</h1>
<p>${esc(t(`seo.kindDescription.${kind}`, { count: site.listed[kind].length }))}</p>
<table class="text-sm"><thead><tr><th class="${th}">${esc(t('ref.col.code'))}</th><th class="${th}">${esc(t('ref.col.desc'))}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/** Rows of fields or components, with links to their datatypes and tables. */
function elementTable(
  lang: Lang,
  ref: Reference,
  version: string,
  owner: string,
  sep: '-' | '.',
  elements: Array<ElementDef | null>,
): string {
  const t = translator(lang);
  const defs = ref.versions.get(version)!;
  const head = ['element', 'name', 'datatype', 'opt', 'repeat', 'length', 'table']
    .map((c) => `<th class="${th}">${esc(t(`ref.col.${c}`))}</th>`)
    .join('');
  const rows = elements
    .map((el, i) => {
      const path = `${owner}${sep}${i + 1}`;
      if (!el) {
        return `<tr id="${esc(path)}"><td class="${td} font-mono">${esc(path)}</td><td class="${td} italic text-slate-500" colspan="6">${esc(t('ref.withdrawn'))}</td></tr>`;
      }
      const dt = defs.datatypes[el.dt]
        ? a(lang, { kind: 'datatype', id: el.dt }, el.dt)
        : esc(el.dt);
      const table = el.table
        ? ref.tables[el.table]
          ? a(lang, { kind: 'table', id: el.table }, el.table)
          : esc(el.table)
        : '';
      return `<tr id="${esc(path)}"><td class="${td} font-mono">${esc(path)}</td><td class="${td}">${esc(el.name)}</td><td class="${td}">${dt}</td><td class="${td}">${esc(el.opt ?? '')}</td><td class="${td}">${esc(repeats(el))}</td><td class="${td}">${el.len ?? ''}</td><td class="${td}">${table}</td></tr>`;
    })
    .join('');
  return `<div class="overflow-x-auto"><table class="text-sm"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function structureList(
  lang: Lang,
  ref: Reference,
  version: string,
  nodes: StructureNode[],
): string {
  const t = translator(lang);
  const defs = ref.versions.get(version)!;
  const items = nodes
    .map((n) => {
      const card = `<span class="font-mono text-slate-500">${cardinality(n.min, n.max)}</span>`;
      if (n.seg) {
        const def = defs.segments[n.seg];
        // Wildcards such as `anyHL7Segment` have no page: a link would land on the app's fallback.
        const name = def
          ? a(lang, { kind: 'segment', id: n.seg }, n.seg)
          : `<span class="font-mono">${esc(n.seg)}</span>`;
        return `<li>${name} ${card}${def?.desc ? ` ${esc(def.desc)}` : ''}</li>`;
      }
      const label = n.choice ? t('ref.choice') : `${n.group ?? ''} (${t('ref.group')})`;
      return `<li><span class="font-semibold">${esc(label)}</span> ${card}${structureList(lang, ref, version, n.children ?? [])}</li>`;
    })
    .join('');
  return `<ul class="space-y-0.5 border-l border-slate-200 pl-4 dark:border-slate-800">${items}</ul>`;
}

function linkList(title: string, items: string[]): string {
  if (!items.length) return '';
  return `<section class="space-y-1"><h2 class="font-semibold">${esc(title)}</h2><p class="text-sm leading-relaxed">${items.join(', ')}</p></section>`;
}

function itemMain(site: Site, lang: Lang, kind: RefKind, id: string): string {
  const t = translator(lang);
  const nlOnly = site.nlOnly.has(`${kind}:${id}`);
  const ref = nlOnly ? site.withNl : site.reference;
  const version = canonicalVersion(ref.versions, ref.tables, kind, id, DEFAULT_VERSION);
  const defs = ref.versions.get(version)!;
  const meta = pageMeta(t, { lang, ref: { kind, id } }, ref, DEFAULT_VERSION, site.docs);
  const versions = versionsWith(ref.versions, ref.tables, kind, id);
  const parts: string[] = [];
  const intro = (key: string, vars: Record<string, string>) =>
    parts.push(`<p>${esc(t(`seo.intro.${key}`, vars))}</p>`);
  let desc = '';

  switch (kind) {
    case 'message': {
      const structure = defs.messages[id] ? id : defs.events[id]!;
      desc = defs.messages[structure]?.desc ?? '';
      if (structure !== id) {
        intro('event', { id, alias: structure });
        parts.push(
          `<p>${esc(t('ref.usesStructure'))}: ${a(lang, { kind, id: structure }, structure)}</p>`,
        );
      } else {
        intro('message', { id });
      }
      parts.push(
        `<h2 class="font-semibold">${esc(t('seo.structure'))}</h2>${structureList(lang, ref, version, defs.messages[structure]?.children ?? [])}`,
      );
      parts.push(
        linkList(
          t('ref.events'),
          eventsUsing(defs, structure).map((e) => a(lang, { kind, id: e }, e)),
        ),
      );
      break;
    }
    case 'segment': {
      const seg = defs.segments[id]!;
      desc = seg.desc;
      intro('segment', { id, desc });
      parts.push(`<h2 class="font-semibold">${esc(t('seo.fields'))}</h2>`);
      parts.push(elementTable(lang, ref, version, id, '-', seg.fields));
      parts.push(
        linkList(
          t('ref.usedInMessages'),
          messagesWithSegment(defs, id).map((m) => a(lang, { kind: 'message', id: m }, m)),
        ),
      );
      break;
    }
    case 'datatype': {
      const dt = defs.datatypes[id]!;
      desc = dt.desc;
      intro('datatype', { id, desc });
      if (dt.components?.length) {
        parts.push(`<h2 class="font-semibold">${esc(t('seo.components'))}</h2>`);
        parts.push(elementTable(lang, ref, version, id, '.', dt.components));
      } else {
        parts.push(`<p>${esc(t('ref.primitive'))}</p>`);
      }
      parts.push(usedIn(lang, usages(defs, { dt: id }), t('ref.usedIn')));
      break;
    }
    case 'table': {
      const table = ref.tables[id]!;
      desc = table.desc;
      intro('table', { id, desc });
      const values = Object.entries(table.values);
      if (values.length) {
        const rows = values
          .map(
            ([c, d]) =>
              `<tr><td class="${td} font-mono">${esc(c)}</td><td class="${td}">${esc(d)}</td></tr>`,
          )
          .join('');
        parts.push(
          `<h2 class="font-semibold">${esc(t('seo.values'))}</h2><table class="text-sm"><thead><tr><th class="${th}">${esc(t('ref.col.code'))}</th><th class="${th}">${esc(t('ref.col.desc'))}</th></tr></thead><tbody>${rows}</tbody></table>`,
        );
      } else {
        parts.push(`<p>${esc(t('ref.noValues', { table: id }))}</p>`);
      }
      parts.push(usedIn(lang, usages(defs, { table: id }), t('ref.usedIn')));
      break;
    }
  }

  const facts = [
    kind === 'table' ? '' : t('seo.shownVersion', { version }),
    versions.length && kind !== 'table'
      ? t('seo.inVersions', { versions: versions.join(', ') })
      : '',
    nlOnly
      ? t('seo.addedByProfile', { profile: (NL_BASE.name as Record<string, string>)[lang]! })
      : '',
  ].filter(Boolean);
  return `<p class="text-xs tracking-wide text-slate-500 uppercase">${esc(t(`ref.kind.${kind}`))}${kind === 'table' ? '' : ` · HL7 v${esc(version)}`}</p>
<h1 class="text-2xl font-bold"><span class="font-mono">${esc(id)}</span>${desc ? ` – ${esc(desc)}` : ''}</h1>
<p class="sr-only">${esc(meta.description)}</p>
${facts.length ? `<p class="text-sm text-slate-600 dark:text-slate-400">${esc(facts.join(' '))}</p>` : ''}
${parts.join('\n')}
<p><a class="${link}" href="${homePath(lang)}">${esc(t('seo.openInViewer'))}</a></p>`;
}

function usedIn(lang: Lang, list: ReturnType<typeof usages>, title: string): string {
  return linkList(
    title,
    list.map((u) => {
      const href = `${refPath(lang, { kind: u.kind, id: u.owner })}#${encodeURIComponent(u.path)}`;
      return `<a class="${code}" href="${esc(href)}" title="${esc(u.name)}">${esc(u.path)}</a>`;
    }),
  );
}

function head(
  route: Route,
  title: string,
  description: string,
  data: unknown[],
  index: boolean,
): string {
  const path = routePath(route);
  const alternates = LANGS.map(
    (l) =>
      `<link rel="alternate" hreflang="${l}" href="${esc(absoluteUrl(routePath({ ...route, lang: l })))}" />`,
  ).join('\n    ');
  const xDefault = absoluteUrl(routePath({ ...route, lang: 'nl' }));
  return `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />${index ? '' : '\n    <meta name="robots" content="noindex" />'}
    <link rel="canonical" href="${esc(absoluteUrl(path))}" />
    ${alternates}
    <link rel="alternate" hreflang="x-default" href="${esc(xDefault)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Interop Viewer" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(absoluteUrl(path))}" />
    <meta property="og:image" content="${SITE_URL}/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="${route.lang === 'nl' ? 'nl_NL' : 'en_US'}" />
    <meta name="twitter:card" content="summary_large_image" />
    ${data.map(jsonLd).join('\n    ')}`;
}

function breadcrumbData(crumbs: Array<[string, string]>): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([href, name], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: absoluteUrl(href),
    })),
  };
}

function appData(lang: Lang): unknown[] {
  const t = translator(lang);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Interop Viewer',
      url: absoluteUrl(homePath(lang)),
      description: t('seo.homeDescription'),
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires JavaScript',
      inLanguage: lang,
      isAccessibleForFree: true,
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      featureList: aboutFeatures(lang),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Interop Viewer',
      url: absoluteUrl(homePath(lang)),
      inLanguage: lang,
    },
  ];
}

/** Put a page into the built index.html: the head block, the content and the language. */
export function fill(template: string, lang: Lang, headHtml: string, body: string): string {
  const headRe = /<!-- seo:head -->[\s\S]*?<!-- \/seo:head -->/;
  const bodyMark = '<!-- seo:body -->';
  if (!headRe.test(template) || !template.includes(bodyMark)) {
    throw new Error('prerender: index.html lacks the seo:head / seo:body markers');
  }
  return template
    .replace('<html lang="nl">', `<html lang="${lang}">`)
    .replace(headRe, () => headHtml)
    .replace(bodyMark, () => body);
}

function page(
  site: Site,
  template: string,
  route: Route,
  main: string,
  crumbs: Array<[string, string]>,
  data: unknown[],
): Page {
  const t = translator(route.lang);
  const nlOnly = Boolean(
    route.ref?.kind && route.ref.id && site.nlOnly.has(`${route.ref.kind}:${route.ref.id}`),
  );
  const ref = nlOnly ? site.withNl : site.reference;
  const meta = pageMeta(t, route, ref, DEFAULT_VERSION, site.docs);
  const allData = crumbs.length > 1 ? [...data, breadcrumbData(crumbs)] : data;
  return {
    route,
    file: fileFor(route),
    html: fill(
      template,
      route.lang,
      head(route, meta.title, meta.description, allData, !nlOnly),
      layout(site, route, main, crumbs),
    ),
    index: !nlOnly,
  };
}

/** Every page of the site, in both languages. */
export function buildPages(
  reference: Reference,
  docs: DocDefinitions,
  template: string,
  appVersion: string,
): Page[] {
  const site = siteFor(reference, docs, appVersion);
  const pages: Page[] = [];
  for (const lang of LANGS) {
    const t = translator(lang);
    const home: [string, string] = [homePath(lang), t('seo.home')];
    const refCrumb: [string, string] = [refPath(lang), t('seo.reference')];
    pages.push(page(site, template, { lang }, homeMain(lang), [], appData(lang)));
    pages.push(
      page(site, template, { lang, ref: {} }, refIndexMain(site, lang), [home, refCrumb], []),
    );
    for (const kind of REF_KINDS) {
      const kindCrumb: [string, string] = [refPath(lang, { kind }), t(`ref.kind.${kind}`)];
      pages.push(
        page(
          site,
          template,
          { lang, ref: { kind } },
          kindMain(site, lang, kind),
          [home, refCrumb, kindCrumb],
          [],
        ),
      );
      for (const { id } of site.lists[kind]) {
        const route: Route = { lang, ref: { kind, id } };
        pages.push(
          page(
            site,
            template,
            route,
            itemMain(site, lang, kind, id),
            [home, refCrumb, kindCrumb, [refPath(lang, { kind, id }), id]],
            [],
          ),
        );
      }
    }
    for (const kind of STANDARDS.flatMap((s) => DOC_KINDS[s])) {
      const route: Route = { lang, doc: { kind } };
      const name = t(`seo.doc.kindTitle.${kind}`).split(' | ')[0]!;
      const crumbs: Array<[string, string]> = [home, refCrumb, [routePath(route), name]];
      pages.push(page(site, template, route, docKindMain(site, lang, kind), crumbs, []));
      if (!hasPages(kind)) continue;
      for (const { id } of docEntries(docs, kind)) {
        const item: Route = { lang, doc: { kind, id } };
        const main = docItemMain(site, lang, kind, id);
        pages.push(page(site, template, item, main, [...crumbs, [routePath(item), id]], []));
      }
    }
  }
  return pages;
}

/** sitemap.xml with the language alternates of every page. */
export function sitemap(pages: Page[]): string {
  const urls = pages
    .filter((p) => p.index)
    .map((p) => {
      const alternates = LANGS.map(
        (l) =>
          `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(absoluteUrl(routePath({ ...p.route, lang: l })))}"/>`,
      ).join('');
      return `<url><loc>${esc(absoluteUrl(routePath(p.route)))}</loc>${alternates}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

/** Entry point for the build: every page plus the sitemap, as files relative to dist/. */
export async function generate(template: string, appVersion: string): Promise<Map<string, string>> {
  const [reference, fhir, dicom] = await Promise.all([
    preloadAll(),
    loadFhirDefinitions(),
    loadDicomDictionary(),
  ]);
  const pages = buildPages(reference, { fhir, dicom }, template, appVersion);
  const files = new Map(pages.map((p) => [p.file, p.html]));
  files.set('sitemap.xml', sitemap(pages));
  return files;
}
