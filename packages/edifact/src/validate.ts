import type { Diagnostic, Severity } from '@hl7-viewer/core';
import { resolveMessageDef, serviceSegments } from './defs/index.js';
import type { EdiComponentDef, EdiMessageDef, EdiSegmentDef, StructureNode } from './defs/types.js';
import { unescapeEdi } from './parse.js';
import type { Delimiters, EdiMessage, EdiParseResult, EdiSegment } from './types.js';

export interface GroupRef {
  /** Group name as in the definition, e.g. `1`. */
  name: string;
  /** 1-based occurrence of the group within its parent. */
  occurrence: number;
}

/** What the definition says about one segment of a message. */
export interface EdiSegmentInfo {
  /** Display path of the segment, e.g. `NAD` or `NAD[2]`. */
  path: string;
  /** Key in the message definition's `segments`, when matched. */
  key?: string;
  def?: EdiSegmentDef;
  /** Enclosing groups, outermost first. */
  groups: GroupRef[];
  /** Not expected at this place in the structure. */
  unexpected?: boolean;
}

export interface EdiMessageAnalysis {
  /** Message reference (UNH 0062). */
  reference: string;
  type: string;
  version: string;
  release: string;
  agency: string;
  assoc: string;
  def?: EdiMessageDef;
  /** Aligned with `message.segments`. */
  segments: EdiSegmentInfo[];
}

export interface EdiValidation {
  messages: EdiMessageAnalysis[];
  /** Definitions for the envelope segments outside messages (UNB, UNZ, UNG, UNE). */
  envelope: Map<EdiSegment, EdiSegmentInfo>;
  diagnostics: Diagnostic[];
}

/** Value of an element/component as text (release characters removed). */
export function ediValue(seg: EdiSegment, element: number, component = 1, release = '?'): string {
  const raw = seg.elements[element - 1]?.repetitions[0]?.components[component - 1]?.raw ?? '';
  return unescapeEdi(raw, release);
}

/** Display path of each segment in a list: `TAG`, `TAG[2]`, … */
export function segmentPaths(segments: EdiSegment[]): string[] {
  const seen = new Map<string, number>();
  return segments.map((s) => {
    const n = (seen.get(s.tag) ?? 0) + 1;
    seen.set(s.tag, n);
    return n > 1 ? `${s.tag}[${n}]` : s.tag;
  });
}

const MAX_RETRIES = 200;

/** Check envelope, structure and element contents of every message. */
export function validateEdifact(result: EdiParseResult): EdiValidation {
  const diagnostics: Diagnostic[] = [];
  const d = result.delimiters;
  const service = serviceSegments(result.syntaxVersion);
  const envelope = new Map<EdiSegment, EdiSegmentInfo>();

  for (const ic of result.interchanges) {
    const env = [ic.header, ...ic.groupSegments, ic.trailer].filter((s): s is EdiSegment => !!s);
    for (const seg of env) {
      const def = service[seg.tag];
      const info: EdiSegmentInfo = {
        path: seg.tag,
        groups: [],
        ...(def ? { key: seg.tag, def } : {}),
      };
      envelope.set(seg, info);
      if (def) checkSegment(seg, def, info.path, d, undefined, diagnostics);
    }
    checkInterchange(ic, d, diagnostics);
  }
  if (!result.interchanges.length && result.messages.length) {
    const first = result.messages[0]!.segments[0]!;
    diagnostics.push({
      severity: 'info',
      code: 'EDI-ENV-009',
      message: 'edi.noInterchange',
      start: first.start,
      end: first.end,
    });
  }

  const messages = result.messages.map((m, index) =>
    analyseMessage(m, index, d, service, diagnostics),
  );
  return { messages, envelope, diagnostics };
}

function checkInterchange(
  ic: EdiParseResult['interchanges'][number],
  d: Delimiters,
  diagnostics: Diagnostic[],
) {
  const { header, trailer } = ic;
  if (!header || !trailer) return;
  const groups = ic.groupSegments.filter((s) => s.tag === 'UNG').length;
  const expected = groups || ic.messages.length;
  const count = ediValue(trailer, 1, 1, d.release);
  if (count !== String(expected)) {
    const el = trailer.elements[0];
    diagnostics.push({
      severity: 'error',
      code: 'EDI-ENV-003',
      message: 'edi.unzCount',
      params: { count, expected },
      path: 'UNZ-1',
      start: el?.start ?? trailer.start,
      end: el?.end ?? trailer.end,
    });
  }
  const ref = ediValue(trailer, 2, 1, d.release);
  const headerRef = ediValue(header, 5, 1, d.release);
  if (ref !== headerRef) {
    const el = trailer.elements[1];
    diagnostics.push({
      severity: 'error',
      code: 'EDI-ENV-004',
      message: 'edi.unzReference',
      params: { reference: ref, expected: headerRef },
      path: 'UNZ-2',
      start: el?.start ?? trailer.start,
      end: el?.end ?? trailer.end,
    });
  }
}

function analyseMessage(
  m: EdiMessage,
  messageIndex: number,
  d: Delimiters,
  service: Record<string, EdiSegmentDef>,
  diagnostics: Diagnostic[],
): EdiMessageAnalysis {
  const unh = m.segments[0]!;
  const v = (e: number, c = 1) => ediValue(unh, e, c, d.release);
  const id = { type: v(2, 1), version: v(2, 2), release: v(2, 3), agency: v(2, 4), assoc: v(2, 5) };
  const def = resolveMessageDef(id);
  const paths = segmentPaths(m.segments);
  const infos: EdiSegmentInfo[] = m.segments.map((_, i) => ({ path: paths[i]!, groups: [] }));
  const push = (x: Diagnostic) => diagnostics.push({ ...x, messageIndex });

  if (!def) {
    push({
      severity: 'info',
      code: 'EDI-DEF-001',
      message: 'edi.unknownMessage',
      params: {
        type: [id.type, id.version, id.release, id.agency, id.assoc].filter(Boolean).join(':'),
      },
      path: 'UNH-2',
      start: unh.elements[1]?.start ?? unh.start,
      end: unh.elements[1]?.end ?? unh.end,
    });
    // Without a definition only the service segments are checked.
    m.segments.forEach((seg, i) => {
      const sdef = seg.tag === 'UNH' || seg.tag === 'UNT' ? service[seg.tag] : undefined;
      if (sdef) {
        infos[i] = { ...infos[i]!, key: seg.tag, def: sdef };
        checkSegment(seg, sdef, infos[i]!.path, d, messageIndex, diagnostics);
      }
    });
  } else {
    matchStructure(m.segments, def, infos, (x) => push(x));
    m.segments.forEach((seg, i) => {
      const info = infos[i]!;
      if (info.def && !info.unexpected)
        checkSegment(seg, info.def, info.path, d, messageIndex, diagnostics);
      if (def.family === '3i' && !info.unexpected && info.key) checkNesting(seg, info, def, push);
    });
  }

  const unt = m.segments[m.segments.length - 1]!;
  if (unt.tag === 'UNT') {
    const count = ediValue(unt, 1, 1, d.release);
    if (count !== String(m.segments.length)) {
      const el = unt.elements[0];
      push({
        severity: 'error',
        code: 'EDI-ENV-001',
        message: 'edi.untCount',
        params: { count, expected: m.segments.length },
        path: 'UNT-1',
        start: el?.start ?? unt.start,
        end: el?.end ?? unt.end,
      });
    }
    const ref = ediValue(unt, 2, 1, d.release);
    if (ref !== v(1)) {
      const el = unt.elements[1];
      push({
        severity: 'error',
        code: 'EDI-ENV-002',
        message: 'edi.untReference',
        params: { reference: ref, expected: v(1) },
        path: 'UNT-2',
        start: el?.start ?? unt.start,
        end: el?.end ?? unt.end,
      });
    }
  }

  return { reference: v(1), ...id, ...(def ? { def } : {}), segments: infos };
}

// ------------------------------------------------------------------ structure

interface Missing {
  at: number;
  tag: string;
  group?: string;
}

function leadingTags(nodes: StructureNode[], out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    if (n.kind === 'segment') out.add(n.tag);
    else leadingTags(n.children, out);
    if (n.req === 'M') break;
  }
  return out;
}

function firstTag(nodes: StructureNode[]): string {
  const n = nodes.find((x) => x.req === 'M') ?? nodes[0];
  if (!n) return '';
  return n.kind === 'segment' ? n.tag : firstTag(n.children);
}

/**
 * Match segments to the structure greedily. A segment that does not fit is reported and left
 * out, and matching starts over; missing mandatory segments are reported from the final run.
 */
function matchStructure(
  segments: EdiSegment[],
  def: EdiMessageDef,
  infos: EdiSegmentInfo[],
  push: (d: Diagnostic) => void,
) {
  const active = segments.map((_, i) => i);
  const unexpected: number[] = [];
  const leading = new Map<StructureNode, Set<string>>();
  const lead = (n: StructureNode & { kind: 'group' }) => {
    let s = leading.get(n);
    if (!s) leading.set(n, (s = leadingTags(n.children)));
    return s;
  };

  const run = () => {
    const assigned = new Map<number, { key: string; groups: GroupRef[] }>();
    const missing: Missing[] = [];
    let p = 0;
    const tagAt = (i: number) => (i < active.length ? segments[active[i]!]!.tag : '');
    const walk = (nodes: StructureNode[], groups: GroupRef[]) => {
      for (const n of nodes) {
        let count = 0;
        if (n.kind === 'segment') {
          while (count < n.max && tagAt(p) === n.tag) {
            assigned.set(active[p]!, { key: n.def ?? n.tag, groups });
            p++;
            count++;
          }
          if (!count && n.req === 'M') missing.push({ at: p, tag: n.tag });
        } else {
          const tags = lead(n);
          while (count < n.max && tags.has(tagAt(p))) {
            const before = p;
            count++;
            walk(n.children, [...groups, { name: n.name, occurrence: count }]);
            if (p === before) break;
          }
          if (!count && n.req === 'M')
            missing.push({ at: p, tag: firstTag(n.children), group: n.name });
        }
      }
    };
    walk(def.structure, []);
    return { assigned, missing, stop: p };
  };

  let r = run();
  for (let tries = 0; r.stop < active.length && tries < MAX_RETRIES; tries++) {
    unexpected.push(active[r.stop]!);
    active.splice(r.stop, 1);
    r = run();
  }
  // Anything left after the retry limit is unexpected as well.
  for (let i = r.stop; i < active.length; i++) unexpected.push(active[i]!);

  for (const [i, a] of r.assigned) {
    const sdef = def.segments[a.key];
    infos[i] = { ...infos[i]!, key: a.key, groups: a.groups, ...(sdef ? { def: sdef } : {}) };
  }
  for (const i of unexpected.sort((a, b) => a - b)) {
    const seg = segments[i]!;
    const sdef = def.segments[seg.tag];
    infos[i] = { ...infos[i]!, unexpected: true, ...(sdef ? { key: seg.tag, def: sdef } : {}) };
    push({
      severity: 'error',
      code: 'EDI-STRUCT-002',
      message: sdef ? 'edi.unexpectedSegment' : 'edi.unknownSegment',
      params: { tag: seg.tag },
      path: infos[i]!.path,
      start: seg.start,
      end: seg.tagSpan.end,
    });
  }
  for (const miss of r.missing) {
    const at = active[Math.min(miss.at, active.length - 1)];
    const seg = at === undefined ? segments[segments.length - 1]! : segments[at]!;
    push({
      severity: 'error',
      code: 'EDI-STRUCT-001',
      message: miss.group ? 'edi.missingGroup' : 'edi.missingSegment',
      params: { tag: miss.tag, ...(miss.group ? { group: miss.group } : {}) },
      start: seg.start,
      end: seg.tagSpan.end,
    });
  }
}

/** Depth of the explicit nesting indices of a 3i segment. */
function expectedNesting(info: EdiSegmentInfo, def: EdiMessageDef): number {
  let nodes = def.structure;
  for (const g of info.groups) {
    const group = nodes.find((n) => n.kind === 'group' && n.name === g.name);
    if (!group || group.kind !== 'group') return -1;
    nodes = group.children;
  }
  const node = nodes.find((n) => n.kind === 'segment' && (n.def ?? n.tag) === info.key);
  if (!node) return -1;
  return info.groups.length + (node.max > 1 ? 1 : 0);
}

function checkNesting(
  seg: EdiSegment,
  info: EdiSegmentInfo,
  def: EdiMessageDef,
  push: (d: Diagnostic) => void,
) {
  if (seg.tag === 'UNH' || seg.tag === 'UNT') return;
  const expected = expectedNesting(info, def);
  if (expected < 0 || seg.nesting.length === expected) return;
  push({
    severity: 'warning',
    code: 'EDI-3I-001',
    message: 'edi.nesting',
    params: { tag: seg.tag, count: seg.nesting.length, expected },
    path: info.path,
    start: seg.tagSpan.start,
    end: seg.tagSpan.end,
  });
}

// ------------------------------------------------------------------ elements

function checkSegment(
  seg: EdiSegment,
  def: EdiSegmentDef,
  path: string,
  d: Delimiters,
  messageIndex: number | undefined,
  diagnostics: Diagnostic[],
) {
  const push = (
    severity: Severity,
    code: string,
    message: string,
    where: string,
    span: { start: number; end: number },
    params: Record<string, string | number> = {},
  ) =>
    diagnostics.push({
      severity,
      code,
      message,
      params,
      path: where,
      start: span.start,
      end: span.end,
      ...(messageIndex !== undefined ? { messageIndex } : {}),
    });

  if (seg.elements.length > def.elements.length) {
    const extra = seg.elements[def.elements.length]!;
    const last = seg.elements[seg.elements.length - 1]!;
    // Trailing empty elements are harmless.
    if (seg.elements.slice(def.elements.length).some((e) => e.raw !== ''))
      push(
        'warning',
        'EDI-ELEM-004',
        'edi.tooManyElements',
        path,
        { start: extra.start, end: last.end },
        {
          count: seg.elements.length,
          max: def.elements.length,
        },
      );
  }

  def.elements.forEach((edef, i) => {
    const el = seg.elements[i];
    const where = `${path}-${i + 1}`;
    const rep = el?.repetitions[0];
    const empty = !el || el.raw === '';
    const span = el ?? { start: seg.end, end: seg.end };
    if (empty) {
      if (edef.req === 'M')
        push('error', 'EDI-ELEM-001', 'edi.missingElement', where, span, { name: edef.name });
      else if (edef.usage === 'R')
        push('warning', 'EDI-ELEM-002', 'edi.requiredByGuide', where, span, { name: edef.name });
      return;
    }
    if (edef.usage === 'X' || edef.usage === 'N')
      push(edef.usage === 'X' ? 'warning' : 'info', 'EDI-ELEM-003', 'edi.notUsed', where, el, {
        name: edef.name,
      });

    if (!edef.components) {
      if (rep && rep.components.length > 1 && rep.components.slice(1).some((c) => c.raw !== ''))
        push('warning', 'EDI-ELEM-005', 'edi.tooManyComponents', where, el, {
          count: rep.components.length,
          max: 1,
        });
      checkValue(
        edef,
        unescapeEdi(rep?.components[0]?.raw ?? el.raw, d.release),
        where,
        el,
        d,
        push,
      );
      return;
    }
    const comps = rep?.components ?? [];
    if (
      comps.length > edef.components.length &&
      comps.slice(edef.components.length).some((c) => c.raw !== '')
    ) {
      const extra = comps[edef.components.length]!;
      push(
        'warning',
        'EDI-ELEM-005',
        'edi.tooManyComponents',
        where,
        { start: extra.start, end: el.end },
        {
          count: comps.length,
          max: edef.components.length,
        },
      );
    }
    edef.components.forEach((cdef, j) => {
      const comp = comps[j];
      const cwhere = `${where}.${j + 1}`;
      const cspan = comp ?? { start: el.end, end: el.end };
      if (!comp || comp.raw === '') {
        if (cdef.req === 'M')
          push('error', 'EDI-ELEM-001', 'edi.missingComponent', cwhere, cspan, { name: cdef.name });
        else if (cdef.usage === 'R' && edef.usage !== 'N' && edef.usage !== 'X')
          push('warning', 'EDI-ELEM-002', 'edi.requiredByGuide', cwhere, cspan, {
            name: cdef.name,
          });
        return;
      }
      if ((cdef.usage === 'X' || cdef.usage === 'N') && edef.usage !== cdef.usage)
        push(cdef.usage === 'X' ? 'warning' : 'info', 'EDI-ELEM-003', 'edi.notUsed', cwhere, comp, {
          name: cdef.name,
        });
      checkValue(cdef, unescapeEdi(comp.raw, d.release), cwhere, comp, d, push);
    });
  });
}

type Push = (
  severity: Severity,
  code: string,
  message: string,
  where: string,
  span: { start: number; end: number },
  params?: Record<string, string | number>,
) => void;

function checkValue(
  def: EdiComponentDef,
  value: string,
  where: string,
  span: { start: number; end: number },
  d: Delimiters,
  push: Push,
) {
  const f = def.format;
  if (f) {
    let length = value.length;
    if (f.type === 'n') {
      const num = new RegExp(`^-?\\d*(?:[${escapeClass(d.decimal)}.,]\\d*)?$`);
      if (!num.test(value) || !/\d/.test(value)) {
        push('warning', 'EDI-FORMAT-001', 'edi.notNumeric', where, span, {
          name: def.name,
          value: clip(value),
        });
        return;
      }
      length = value.replace(/[^0-9]/g, '').length;
    }
    if (length > f.max)
      push('warning', 'EDI-FORMAT-002', 'edi.tooLong', where, span, {
        name: def.name,
        length,
        max: f.max,
        format: f.text,
      });
    else if (length < f.min)
      push('warning', 'EDI-FORMAT-003', 'edi.tooShort', where, span, {
        name: def.name,
        length,
        min: f.min,
        format: f.text,
      });
  }
  if (def.codes && !def.openCodes && !Object.hasOwn(def.codes, value))
    push('warning', 'EDI-CODE-001', 'edi.unknownCode', where, span, {
      name: def.name,
      value: clip(value),
      codes: Object.keys(def.codes).slice(0, 12).join(', '),
    });
}

const escapeClass = (ch: string) => ch.replace(/[\\\]^-]/g, '\\$&');
const clip = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);
