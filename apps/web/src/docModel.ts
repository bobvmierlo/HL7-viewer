/**
 * FHIR, CDA/HL7 v3 and DICOM in one shape for the inspector: a tree of nodes, findings, a summary
 * and what can be done with the input.
 */
import type { Diagnostic, Severity } from '@hl7-viewer/core';
import {
  detectDicomPersonalData,
  formatTag,
  isPersonal,
  type DicomDictionary,
  type DicomElement,
  type DicomResult,
} from '@hl7-viewer/dicom';
import {
  anonymiseFhir,
  childValue,
  describeElement,
  describeResource,
  detectFhirPersonalData,
  encodeFhir,
  parseFhir,
  resolveReference,
  walk as walkFhir,
  type AnonymiseResult,
  type FhirDefinitions,
  type FhirNode,
  type ProfileCheck,
} from '@hl7-viewer/fhir';
import type { PiiKind, TextEdit } from '@hl7-viewer/hl7v2-tools';
import {
  anonymiseV3,
  describe,
  detectV3PersonalData,
  elementTitle,
  meaningOf,
  parseV3,
  summarise,
  type Lang,
  type V3Node,
} from '@hl7-viewer/hl7v3';
import { escapeXml, parseXml, type XmlElement } from '@hl7-viewer/markup';
import { tagRef, typeRef, type DocRef } from './docReference';
import { worse } from './diagnostics';
import { flatten, type TreeNode } from './model';

export interface DocView {
  kind: 'fhir' | 'hl7v3' | 'dicom';
  nodes: TreeNode[];
  diagnostics: Diagnostic[];
  personalData: PiiKind[];
  title: string;
  subtitle: string;
  /** Key of the label (`doc.item.*`) and text. */
  items: [key: string, value: string][];
  /** Resources in a bundle, to jump to. */
  entries: { path: string; type: string; text: string }[];
  /** Text for people in the document. */
  readable: { title: string; path: string; content: XmlElement }[];
  /** FHIR: the profiles the message names, and the version of the profiles known here. */
  checks?: { profiles: ProfileCheck[]; version: string };
  /** Key and values of the text when there are no findings. */
  none: string;
  /** Colours for the editor. */
  syntax?: { markup: 'json' | 'xml' };
  anonymise?: () => AnonymiseResult;
  /** The change in the input for a new value of a node. */
  edit?: (path: string, value: string) => TextEdit | undefined;
}

const present = (items: [string, string][]) => items.filter(([, value]) => value !== '');

/* ---------- FHIR ---------- */

const MAX_READABLE = 50;

export function buildFhirDoc(
  input: string,
  format: 'json' | 'xml',
  defs: FhirDefinitions,
): DocView {
  const result = parseFhir(input, format, defs);
  const byPath = new Map<string, FhirNode>();
  const toNode = (n: FhirNode): TreeNode => {
    byPath.set(n.path, n);
    const children = n.children.map(toNode);
    const leaf = n.value !== undefined;
    const target =
      n.name === 'reference' && n.parent?.type === 'Reference' && n.value
        ? resolveReference(n, n.value)
        : undefined;
    const code = n.def?.codes && n.value !== undefined ? codeText(n.def.codes, n.value) : undefined;
    const about = target ? describeResource(target) : undefined;
    const meaning = target ? [target.type, about].filter(Boolean).join(': ') : code;
    const types = n.def?.types.map((t) => t.replace(/\(/, ' (').replaceAll('|', ', ')) ?? [];
    const max = n.def ? n.def.max || '*' : '';
    // An entry of a bundle is best known by the resource in it.
    const inner = n.name === 'entry' ? n.children.find((c) => c.resource) : undefined;
    const summary = inner
      ? [inner.type, describeResource(inner)].filter(Boolean).join(' · ')
      : n.resource
        ? [n.name === n.type ? '' : n.type, describeResource(n)].filter(Boolean).join(' · ')
        : describeElement(n);
    const ref: DocRef | undefined = n.def?.codeList
      ? { kind: 'code', id: n.def.codeList }
      : typeRef(defs, n.type);
    return {
      path: n.path,
      kind: leaf ? 'field' : 'segment',
      label: n.label,
      display: n.label,
      name: '',
      raw: leaf ? input.slice(n.valueStart, n.valueEnd) : '',
      value: n.value ?? '',
      ...(meaning ? { meaning } : {}),
      ...(n.unknown ? { undefinedInStandard: true } : {}),
      doc: {
        ...(n.type ? { type: n.type } : {}),
        ...(n.desc ? { desc: n.desc } : {}),
        ...(!leaf && summary ? { summary } : {}),
        rows: present([
          ['datatype', types.length > 6 ? n.type : types.join(', ') || n.type],
          ['cardinality', n.def ? `${n.def.min}..${max}` : ''],
        ]),
        ...(n.def?.codes ? { codes: n.def.codes } : {}),
        ...(ref ? { ref } : {}),
        ...(target ? { target: target.path } : {}),
        editable: leaf && n.type !== 'xhtml',
      },
      start: n.start,
      end: n.end,
      children,
    };
  };

  const root = result.root;
  const nodes = root ? [toNode(root)] : [];
  const readable: DocView['readable'] = [];
  const entries: DocView['entries'] = [];
  for (const n of root ? walkFhir(root) : []) {
    if (n.type === 'xhtml' && n.value && readable.length < MAX_READABLE) {
      const content = parseXml(n.value).root;
      const of = n.parent?.parent;
      if (content && of) {
        readable.push({
          title: [of.type, describeResource(of)].filter(Boolean).join(': '),
          path: n.path,
          content,
        });
      }
    }
    if (n.resource && n !== root && (n.name === 'resource' || n.name === 'contained')) {
      entries.push({ path: n.path, type: n.type, text: describeResource(n) });
    }
  }
  const meta = root?.children.find((c) => c.name === 'meta');
  const profiles = (meta?.children ?? []).filter((c) => c.name === 'profile');
  return {
    kind: 'fhir',
    nodes,
    diagnostics: result.diagnostics,
    personalData: detectFhirPersonalData(result),
    title: root?.type ?? '',
    subtitle: root ? describeResource(root) : '',
    items: root
      ? present([
          ['id', childValue(root, 'id')],
          ['bundleType', root.type === 'Bundle' ? childValue(root, 'type') : ''],
          ['status', childValue(root, 'status')],
          ['resources', entries.length ? String(entries.length) : ''],
          ['profile', profiles.map((p) => p.value?.split('/').pop()).join(', ')],
          ['standard', `FHIR R4 (${defs.version}), ${format.toUpperCase()}`],
        ])
      : [],
    entries,
    readable,
    ...(root ? { checks: { profiles: result.profiles, version: defs.nl.version } } : {}),
    none: result.profiles.some((p) => p.known) ? 'fhirProfile' : 'fhir',
    syntax: { markup: format },
    anonymise: () => anonymiseFhir(input, result),
    edit: (path, value) => {
      const n = byPath.get(path);
      if (n?.valueStart === undefined || n.valueEnd === undefined) return undefined;
      return { start: n.valueStart, end: n.valueEnd, text: encodeFhir(n, value, format) };
    },
  };
}

/** Meaning of a code, unless it says the same as the code itself. */
function codeText(codes: Record<string, string>, value: string): string | undefined {
  const text = Object.hasOwn(codes, value) ? codes[value] : undefined;
  return text && text.toLowerCase() !== value.toLowerCase() ? text : undefined;
}

/* ---------- CDA and HL7 v3 ---------- */

export function buildV3Doc(input: string, lang: Lang): DocView {
  const result = parseV3(input);
  const byPath = new Map<string, V3Node>();
  const toNode = (n: V3Node): TreeNode => {
    byPath.set(n.path, n);
    const leaf = n.value !== undefined;
    const meaning = meaningOf(n, lang);
    const summary = describe(n, lang);
    return {
      path: n.path,
      kind: leaf ? 'field' : 'segment',
      label: n.label,
      display: n.label,
      name: n.attribute ? '' : elementTitle(n.name, lang),
      raw: leaf ? input.slice(n.valueStart, n.valueEnd) : '',
      value: n.value?.trim() ?? '',
      ...(meaning ? { meaning } : {}),
      doc: {
        ...(!leaf && summary ? { summary } : {}),
        rows: present([['namespace', n.attribute ? '' : n.el.ns]]),
        editable: leaf,
      },
      start: n.start,
      end: n.end,
      children: n.children.map(toNode),
    };
  };
  const summary = summarise(result);
  const nodes = result.root ? [toNode(result.root)] : [];
  return {
    kind: 'hl7v3',
    nodes,
    diagnostics: result.diagnostics,
    personalData: detectV3PersonalData(result),
    title: summary.title,
    subtitle: '',
    items: summary.items.map((i) => [i.key, i.value]),
    entries: [],
    readable: summary.sections.map((s) => ({ title: s.title, path: s.path, content: s.text })),
    none: 'hl7v3',
    syntax: { markup: 'xml' },
    anonymise: () => anonymiseV3(input, result),
    edit: (path, value) => {
      const n = byPath.get(path);
      if (n?.valueStart === undefined || n.valueEnd === undefined) return undefined;
      return { start: n.valueStart, end: n.valueEnd, text: escapeXml(value) };
    },
  };
}

/* ---------- DICOM ---------- */

export interface DicomLabels {
  binary: (size: string) => string;
  fragments: (count: number) => string;
  items: (count: number) => string;
  personal: string;
  retired: string;
}

export function fileSize(bytes: number, lang: string): string {
  const units = ['B', 'kB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) {
    bytes /= 1000;
    i++;
  }
  return `${bytes.toLocaleString(lang, { maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
}

/** `Vries^Jan^^de` → `Jan de Vries`: family^given^middle^prefix^suffix. */
function personName(value: string): string {
  const [family, given, middle, prefix, suffix] = value.split('=')[0]!.split('^');
  return [given, middle, prefix, family, suffix].filter(Boolean).join(' ');
}

const isoDate = (v: string) => v.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
const clock = (v: string) =>
  v.replace(/^(\d{2})(\d{2})(\d{2})?(\..*)?$/, (_, h, m, s) => [h, m, s].filter(Boolean).join(':'));

function dicomMeaning(el: DicomElement, dict: DicomDictionary): string | undefined {
  const v = el.value;
  if (!v || el.private) return undefined;
  if (el.vr === 'UI') return Object.hasOwn(dict.uids, v) ? dict.uids[v] : undefined;
  if (el.vr === 'DA' && /^\d{8}$/.test(v)) return isoDate(v);
  if (el.vr === 'TM' && /^\d{4,6}(\.\d+)?$/.test(v)) return clock(v);
  if (el.vr === 'PN' && v.includes('^')) return personName(v);
  if (el.tag === '00100040') return { M: 'Male', F: 'Female', O: 'Other' }[v];
  return undefined;
}

export function buildDicomDoc(
  result: DicomResult,
  dict: DicomDictionary,
  labels: DicomLabels,
  lang: string,
): DocView {
  const toNode = (el: DicomElement): TreeNode => {
    const ref = el.private ? undefined : tagRef(dict, el.tag);
    const meaning = dicomMeaning(el, dict);
    const data = el.binary && el.length > 0;
    const value = data
      ? [
          labels.binary(fileSize(el.length, lang)),
          el.fragments ? labels.fragments(el.fragments) : '',
        ]
          .filter(Boolean)
          .join(', ')
      : el.value + (el.truncated ? ' …' : '');
    return {
      path: el.path,
      kind: el.items ? 'segment' : 'field',
      label: formatTag(el.tag),
      display: formatTag(el.tag),
      name: el.name || (el.creator ? el.creator : ''),
      raw: value,
      value,
      ...(meaning ? { meaning } : {}),
      doc: {
        type: el.vr,
        ...(ref ? { ref } : {}),
        ...(el.items ? { summary: labels.items(el.items.length) } : {}),
        rows: present([
          ['vr', el.vr],
          ['vm', el.vm],
          ['length', fileSize(el.length, lang)],
          ['creator', el.creator ?? ''],
          [
            'note',
            [el.retired ? labels.retired : '', isPersonal(el) ? labels.personal : '']
              .filter(Boolean)
              .join('; '),
          ],
        ]),
        editable: false,
      },
      start: 0,
      end: 0,
      children: (el.items ?? []).map((item, i) => ({
        path: `${el.path}[${i + 1}]`,
        kind: 'segment',
        label: `[${i + 1}]`,
        display: `[${i + 1}]`,
        name: '',
        raw: '',
        value: '',
        // A code sequence reads best by its code meaning.
        doc: {
          summary:
            item.find((x) => x.tag === '00080104')?.value ??
            item.find((x) => !x.items && x.value)?.value ??
            '',
          rows: [],
          editable: false,
        },
        start: 0,
        end: 0,
        children: item.map(toNode),
      })),
    };
  };
  const get = (tag: string) => result.elements.find((e) => e.tag === tag)?.value ?? '';
  const uid = (v: string) => (Object.hasOwn(dict.uids, v) ? dict.uids[v]! : v);
  const size = get('00280011') && `${get('00280011')} × ${get('00280010')}`;
  const frames = Number(get('00280008')) > 1 ? ` × ${get('00280008')}` : '';
  return {
    kind: 'dicom',
    nodes: result.elements.map(toNode),
    diagnostics: result.diagnostics,
    personalData: detectDicomPersonalData(result.elements),
    title: get('00081030') || uid(get('00080016')) || 'DICOM',
    subtitle: get('0008103E'),
    items: present([
      ['patient', personName(get('00100010'))],
      ['patientId', get('00100020')],
      ['birthDate', isoDate(get('00100030'))],
      ['modality', get('00080060')],
      ['studyDate', [isoDate(get('00080020')), clock(get('00080030'))].filter(Boolean).join(' ')],
      ['accession', get('00080050')],
      ['institution', get('00080080')],
      ['device', [get('00080070'), get('00081090')].filter(Boolean).join(' ')],
      ['sopClass', uid(get('00080016'))],
      ['image', size && size + frames],
      ['transferSyntax', uid(result.transferSyntax)],
    ]),
    entries: [],
    readable: [],
    none: 'dicom',
  };
}

/* ---------- Tree helpers ---------- */

/** Worst severity per path, with every ancestor of a finding. */
export function severityInTree(
  nodes: TreeNode[],
  diagnostics: Diagnostic[],
): Map<string, Severity> {
  const own = new Map<string, Severity>();
  for (const d of diagnostics) if (d.path) own.set(d.path, worse(own.get(d.path), d.severity));
  const out = new Map<string, Severity>();
  if (!own.size) return out;
  const go = (n: TreeNode): Severity | undefined => {
    let s = own.get(n.path);
    for (const c of n.children) {
      const below = go(c);
      if (below) s = worse(s, below);
    }
    if (s) out.set(n.path, s);
    return s;
  };
  nodes.forEach(go);
  return out;
}

/** `00100010`, `0010,0010` and `(0010,0010)` are the same tag. */
const plain = (s: string) => s.toLowerCase().replace(/^\(?([\da-f]{4}),?([\da-f]{4})\)?$/, '$1,$2');

/** Search in paths, names, descriptions and values. */
export function searchDoc(nodes: TreeNode[], query: string, limit = 200): TreeNode[] {
  const q = plain(query.trim());
  if (!q) return [];
  const hits: TreeNode[] = [];
  for (const n of flatten(nodes)) {
    const text = [n.label, n.path, n.name, n.value, n.meaning, n.doc?.desc];
    // A path matches where it ends, or everything below it would match as well.
    const path = n.path.toLowerCase();
    const match = text.some((s, i) =>
      i === 1 ? /[./(]/.test(q) && path.endsWith(q) : s?.toLowerCase().includes(q),
    );
    if (match) hits.push(n);
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Paths to open for "expand all", level by level, up to what a page can show smoothly. */
export function expandable(nodes: TreeNode[], limit = 5000): string[] {
  const out: string[] = [];
  let shown = nodes.length;
  let level = nodes;
  while (level.length) {
    const next: TreeNode[] = [];
    for (const n of level) {
      if (!n.children.length) continue;
      shown += n.children.length;
      if (shown > limit) return out;
      out.push(n.path);
      next.push(...n.children);
    }
    level = next;
  }
  return out;
}
