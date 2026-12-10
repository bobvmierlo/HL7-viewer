import type { Diagnostic } from '@hl7-viewer/core';
import type {
  Delimiters,
  EdiComponent,
  EdiElement,
  EdiInterchange,
  EdiMessage,
  EdiParseResult,
  EdiRepetition,
  EdiSegment,
  Span,
} from './types.js';

/** Defaults for syntax levels A and C (and most others) without UNA. */
export const DEFAULT_DELIMITERS: Delimiters = {
  component: ':',
  element: '+',
  decimal: '.',
  release: '?',
  repetition: '',
  segment: "'",
};

/** Syntax level B uses information separators instead of printable characters. */
const LEVEL_B: Delimiters = {
  component: '\u001f',
  element: '\u001d',
  decimal: '.',
  release: '',
  repetition: '',
  segment: '\u001c',
};

const TAG = /^[A-Z][A-Z0-9]{2}$/;

function delimitersFor(
  input: string,
  pos: number,
): { d: Delimiters; una?: Span & { raw: string } } {
  if (input.startsWith('UNA', pos) && input.length >= pos + 9) {
    const c = input.slice(pos + 3, pos + 9);
    const d: Delimiters = {
      component: c[0]!,
      element: c[1]!,
      decimal: c[2]!,
      release: c[3] === ' ' ? '' : c[3]!,
      repetition: c[4] === ' ' ? '' : c[4]!,
      segment: c[5]!,
    };
    // In syntax versions 1–3 the fifth character is reserved and must be a space.
    if (!/^UNB.{1,3}UNO[A-Z].?4/s.test(input.slice(pos + 9, pos + 40).trimStart()))
      d.repetition = '';
    return { d, una: { start: pos, end: pos + 9, raw: input.slice(pos, pos + 9) } };
  }
  const unb = /^UNB.(UNO[A-Z]).(\d)?/s.exec(input.slice(pos, pos + 20));
  if (unb?.[1] === 'UNOB' && input.slice(pos + 3, pos + 4) === LEVEL_B.element)
    return { d: LEVEL_B };
  return { d: { ...DEFAULT_DELIMITERS, repetition: unb?.[2] === '4' ? '*' : '' } };
}

/** Remove release characters: `?+` → `+`, `??` → `?`. */
export function unescapeEdi(raw: string, release: string): string {
  if (!release || !raw.includes(release)) return raw;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === release && i + 1 < raw.length) i++;
    out += raw[i];
  }
  return out;
}

/** Add release characters before every service character in a value. */
export function escapeEdi(value: string, d: Delimiters): string {
  if (!d.release) return value;
  const special = new Set(
    [d.component, d.element, d.release, d.segment, d.repetition].filter(Boolean),
  );
  let out = '';
  for (const ch of value) out += special.has(ch) ? d.release + ch : ch;
  return out;
}

/**
 * Parse UN/EDIFACT text (ISO 9735) into interchanges, messages and segments, keeping the exact
 * character offsets of every element and component. Tolerates line breaks between segments,
 * a BOM, and (with a warning) line breaks used instead of the segment terminator.
 */
export function parseEdifact(input: string): EdiParseResult {
  const diagnostics: Diagnostic[] = [];
  let pos = 0;
  if (input.charCodeAt(0) === 0xfeff) pos = 1;
  while (pos < input.length && /\s/.test(input[pos]!)) pos++;
  const { d, una } = delimitersFor(input, pos);
  if (una) pos = una.end;

  const segments: EdiSegment[] = [];
  const isSpace = (ch: string) =>
    (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') && ch !== d.segment;
  let newlineWarned = false;

  /** Is a line break at `i` the end of a segment whose terminator is missing? */
  const newSegmentAfter = (i: number) => {
    let j = i;
    while (j < input.length && (input[j] === '\r' || input[j] === '\n')) j++;
    const next = input.slice(j, j + 4);
    return (
      TAG.test(next.slice(0, 3)) && [d.element, d.component, d.segment].includes(next[3] ?? '')
    );
  };

  while (pos < input.length) {
    while (pos < input.length && isSpace(input[pos]!)) pos++;
    if (pos >= input.length) break;

    const start = pos;
    const raw: Array<{ start: number; reps: EdiRepetition[] }> = [];
    let el = { start, reps: [] as EdiRepetition[] };
    let rep = { start, components: [] as EdiComponent[] };
    let compStart = start;
    let end = -1;
    let next = input.length;

    const closeComponent = (at: number) => {
      const from = Math.min(compStart, at);
      rep.components.push({ start: from, end: at, raw: input.slice(from, at) });
    };
    const closeRepetition = (at: number) => {
      closeComponent(at);
      const from = Math.min(rep.start, at);
      el.reps.push({
        start: from,
        end: at,
        raw: input.slice(from, at),
        components: rep.components,
      });
    };
    const closeElement = (at: number) => {
      closeRepetition(at);
      raw.push(el);
    };

    let i = pos;
    for (; i < input.length; i++) {
      const ch = input[i]!;
      if (d.release && ch === d.release) {
        i++;
        continue;
      }
      if (ch === d.segment) {
        end = i;
        next = i + 1;
        break;
      }
      if ((ch === '\n' || ch === '\r') && newSegmentAfter(i)) {
        end = i;
        next = i;
        if (!newlineWarned) {
          newlineWarned = true;
          diagnostics.push({
            severity: 'warning',
            code: 'EDI-SYNTAX-003',
            message: 'edi.lineBreakTerminator',
            params: { terminator: d.segment },
            start,
            end: i,
          });
        }
        break;
      }
      if (ch === d.element) {
        closeElement(i);
        el = { start: i + 1, reps: [] };
        rep = { start: i + 1, components: [] };
        compStart = i + 1;
      } else if (ch === d.component) {
        closeComponent(i);
        compStart = i + 1;
      } else if (d.repetition && ch === d.repetition) {
        closeRepetition(i);
        rep = { start: i + 1, components: [] };
        compStart = i + 1;
      }
    }
    if (end < 0) {
      // Unterminated last segment: ignore trailing white space.
      end = input.length;
      while (end > start && /\s/.test(input[end - 1]!)) end--;
      diagnostics.push({
        severity: 'warning',
        code: 'EDI-SYNTAX-002',
        message: 'edi.missingTerminator',
        params: { terminator: d.segment },
        start,
        end,
      });
      // The loop may have read past `end` into white space: cut the last element there.
    }
    closeElement(Math.min(i, end));

    const [tagEl, ...dataEls] = raw;
    const tagComps = tagEl!.reps[0]!.components;
    const tag = tagComps[0]!.raw;
    const segment: EdiSegment = {
      start,
      end,
      tag,
      nesting: tagComps.slice(1).map((c) => c.raw),
      tagSpan: { start: tagEl!.start, end: tagEl!.reps[0]!.end },
      elements: dataEls.map((e, idx): EdiElement => ({
        position: idx + 1,
        start: e.start,
        end: e.reps[e.reps.length - 1]!.end,
        raw: input.slice(e.start, e.reps[e.reps.length - 1]!.end),
        repetitions: e.reps,
      })),
    };
    if (!TAG.test(tag)) {
      diagnostics.push({
        severity: 'error',
        code: 'EDI-SYNTAX-001',
        message: 'edi.badTag',
        params: { tag: tag.slice(0, 20) },
        start,
        end: segment.tagSpan.end,
      });
    }
    segments.push(segment);
    pos = next;
  }

  const unb = segments.find((s) => s.tag === 'UNB');
  const syntaxComps = unb?.elements[0]?.repetitions[0]?.components ?? [];
  const result: EdiParseResult = {
    delimiters: d,
    syntax: syntaxComps[0]?.raw ?? '',
    syntaxVersion: syntaxComps[1]?.raw ?? '',
    segments,
    interchanges: [],
    messages: [],
    diagnostics,
  };
  assemble(result, una);
  return result;
}

/** Group segments into interchanges and messages, reporting envelope segments out of place. */
function assemble(result: EdiParseResult, una: (Span & { raw: string }) | undefined) {
  const { segments, interchanges, messages, diagnostics } = result;
  let interchange: EdiInterchange | undefined;
  let message: EdiMessage | undefined;
  let unaPending = una;

  const report = (
    seg: EdiSegment,
    code: string,
    message: string,
    severity: 'error' | 'warning' = 'error',
  ) =>
    diagnostics.push({
      severity,
      code,
      message,
      params: { tag: seg.tag },
      start: seg.start,
      end: seg.end,
    });

  const closeMessage = (missingTrailer: boolean) => {
    if (!message) return;
    if (missingTrailer) {
      const head = message.segments[0]!;
      diagnostics.push({
        severity: 'error',
        code: 'EDI-ENV-005',
        message: 'edi.missingUnt',
        start: head.start,
        end: head.end,
      });
    }
    message.end = message.segments[message.segments.length - 1]!.end;
    message = undefined;
  };
  const closeInterchange = (missingTrailer: boolean) => {
    if (!interchange) return;
    closeMessage(true);
    if (missingTrailer && interchange.header) {
      diagnostics.push({
        severity: 'error',
        code: 'EDI-ENV-007',
        message: 'edi.missingUnz',
        start: interchange.header.start,
        end: interchange.header.end,
      });
    }
    interchange = undefined;
  };

  for (const seg of segments) {
    switch (seg.tag) {
      case 'UNB':
        closeInterchange(true);
        interchange = {
          start: unaPending?.start ?? seg.start,
          end: seg.end,
          ...(unaPending ? { una: unaPending } : {}),
          header: seg,
          groupSegments: [],
          messages: [],
        };
        unaPending = undefined;
        interchanges.push(interchange);
        break;
      case 'UNZ':
        if (!interchange) report(seg, 'EDI-ENV-008', 'edi.unexpectedEnvelope');
        else {
          closeMessage(true);
          interchange.trailer = seg;
          interchange.end = seg.end;
          interchange = undefined;
        }
        break;
      case 'UNG':
      case 'UNE':
        closeMessage(true);
        if (interchange) {
          interchange.groupSegments.push(seg);
          interchange.end = seg.end;
        } else report(seg, 'EDI-ENV-008', 'edi.unexpectedEnvelope');
        break;
      case 'UNH':
        closeMessage(true);
        message = {
          start: seg.start,
          end: seg.end,
          interchange: interchange ? interchanges.length - 1 : -1,
          segments: [seg],
        };
        if (interchange) {
          interchange.messages.push(messages.length);
          interchange.end = seg.end;
        }
        messages.push(message);
        break;
      default:
        if (message) {
          message.segments.push(seg);
          message.end = seg.end;
          if (interchange) interchange.end = seg.end;
          if (seg.tag === 'UNT') closeMessage(false);
        } else if (seg.tag === 'UNT') {
          report(seg, 'EDI-ENV-008', 'edi.unexpectedEnvelope');
        } else {
          report(seg, 'EDI-ENV-006', 'edi.outsideMessage');
        }
    }
  }
  closeInterchange(true);
}
