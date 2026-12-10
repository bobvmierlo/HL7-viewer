/**
 * Inspector tree for EDIFACT: Segment → Data element → (Repetition) → Component, annotated with
 * the message definition. Paths follow the HL7 style: `NAD[2]-3.1`.
 */
import {
  unescapeEdi,
  type EdiComponentDef,
  type EdiElementDef,
  type EdiInterchange,
  type EdiMessageAnalysis,
  type EdiParseResult,
  type EdiSegment,
  type EdiSegmentInfo,
  type EdiValidation,
} from '@hl7-viewer/edifact';
import type { EdiNodeInfo, TreeNode } from './model';

export interface EdiView {
  analysis: EdiMessageAnalysis;
  interchange?: EdiInterchange;
  /** Envelope (UNB, UNG) + message + envelope (UNE, UNZ). */
  segments: TreeNode[];
  /** Range of the message with its envelope, for finding the message at a position. */
  start: number;
  end: number;
}

function info(def: EdiComponentDef | undefined): { edi?: EdiNodeInfo } {
  if (!def) return {};
  const edi: EdiNodeInfo = {
    ...(def.id ? { id: def.id } : {}),
    ...(def.format ? { format: def.format.text } : {}),
    req: def.req,
    ...(def.usage ? { usage: def.usage } : {}),
    ...(def.note ? { note: def.note } : {}),
    ...(def.codes && Object.keys(def.codes).length ? { codes: def.codes } : {}),
    ...(def.openCodes ? { openCodes: true } : {}),
  };
  return { edi };
}

function meaningOf(def: EdiComponentDef | undefined, value: string): { meaning?: string } {
  const m = def?.codes && Object.hasOwn(def.codes, value) ? def.codes[value] : undefined;
  return m ? { meaning: m } : {};
}

function groupLabel(s: EdiSegmentInfo): { group?: string } {
  if (!s.groups.length) return {};
  return {
    group: s.groups
      .map((g) => (g.occurrence > 1 ? `${g.name}[${g.occurrence}]` : g.name))
      .join(' › '),
  };
}

function segmentNode(seg: EdiSegment, s: EdiSegmentInfo, release: string): TreeNode {
  const segDef = s.def;
  const elements = seg.elements.map((el): TreeNode => {
    const def: EdiElementDef | undefined = segDef?.elements[el.position - 1];
    const path = `${s.path}-${el.position}`;
    const base = {
      kind: 'field' as const,
      label: String(el.position),
      name: def?.name ?? '',
      raw: el.raw,
      value: unescapeEdi(el.raw, release),
      ...info(def),
      ...(segDef && !def ? { undefinedInStandard: true } : {}),
      start: el.start,
      end: el.end,
    };
    const composite = !!def?.components || el.repetitions.some((r) => r.components.length > 1);
    const components = (
      rep: EdiSegment['elements'][number]['repetitions'][number],
      prefix: string,
    ) =>
      rep.components.map((c, ci): TreeNode => {
        const cdef = def?.components?.[ci];
        const value = unescapeEdi(c.raw, release);
        return {
          path: `${prefix}.${ci + 1}`,
          kind: 'component',
          label: String(ci + 1),
          name: cdef?.name ?? (!def?.components && ci === 0 ? (def?.name ?? '') : ''),
          raw: c.raw,
          value,
          ...info(cdef ?? (!def?.components && ci === 0 ? def : undefined)),
          ...meaningOf(cdef, value),
          ...(def && !cdef && (def.components || ci > 0) ? { undefinedInStandard: true } : {}),
          start: c.start,
          end: c.end,
          children: [],
        };
      });
    if (el.repetitions.length > 1) {
      return {
        path,
        ...base,
        children: el.repetitions.map((r, ri) => {
          const rpath = `${path}[${ri + 1}]`;
          return {
            path: rpath,
            kind: 'repetition',
            label: `[${ri + 1}]`,
            name: def?.name ?? '',
            raw: r.raw,
            value: unescapeEdi(r.raw, release),
            start: r.start,
            end: r.end,
            children: composite ? components(r, rpath) : [],
          };
        }),
      };
    }
    const rep = el.repetitions[0]!;
    return {
      path,
      ...base,
      ...(composite ? {} : meaningOf(def, base.value)),
      children: composite ? components(rep, path) : [],
    };
  });
  return {
    path: s.path,
    kind: 'segment',
    label: seg.tag,
    name: segDef?.name ?? '',
    raw: '',
    value: '',
    ...groupLabel(s),
    ...(s.unexpected ? { edi: { unexpected: true } } : {}),
    start: seg.start,
    end: seg.end,
    children: elements,
  };
}

export function buildEdiViews(parsed: EdiParseResult, validation: EdiValidation): EdiView[] {
  const release = parsed.delimiters.release;
  return parsed.messages.map((m, i) => {
    const analysis = validation.messages[i]!;
    const interchange = m.interchange >= 0 ? parsed.interchanges[m.interchange] : undefined;
    const before: EdiSegment[] = [];
    const after: EdiSegment[] = [];
    if (interchange?.header) before.push(interchange.header);
    for (const g of interchange?.groupSegments ?? []) (g.start < m.start ? before : after).push(g);
    if (interchange?.trailer) after.push(interchange.trailer);
    const envelope = (seg: EdiSegment) =>
      segmentNode(seg, validation.envelope.get(seg) ?? { path: seg.tag, groups: [] }, release);
    const segments = [
      ...before.map(envelope),
      ...m.segments.map((seg, si) => segmentNode(seg, analysis.segments[si]!, release)),
      ...after.map(envelope),
    ];
    return {
      analysis,
      ...(interchange ? { interchange } : {}),
      segments,
      start: Math.min(m.start, before[0]?.start ?? m.start),
      end: Math.max(m.end, after[after.length - 1]?.end ?? m.end),
    };
  });
}

/** Index of the message at a position: inside the message, else in its envelope. */
export function ediMessageAt(views: EdiView[], pos: number): number {
  const exact = views.findIndex((v) =>
    v.segments.some(
      (s) =>
        s.kind === 'segment' &&
        pos >= s.start &&
        pos <= s.end &&
        !['UNB', 'UNZ', 'UNG', 'UNE'].includes(s.label),
    ),
  );
  if (exact >= 0) return exact;
  return views.findIndex((v) => pos >= v.start && pos <= v.end);
}
