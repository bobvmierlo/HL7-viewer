import type { Diagnostic } from '@hl7-viewer/core';
import type {
  Component,
  Encoding,
  Field,
  Message,
  ParseResult,
  Repetition,
  Segment,
  Subcomponent,
} from './types.js';

export const DEFAULT_ENCODING: Encoding = {
  field: '|',
  component: '^',
  repetition: '~',
  escape: '\\',
  subcomponent: '&',
};

const HEADER_RE = /^(MSH|FHS|BHS)/;
const BATCH_IDS = new Set(['FHS', 'BHS', 'BTS', 'FTS']);
const MLLP_CHARS = new Set(['\u000b', '\u001c']);

interface Line {
  start: number;
  end: number;
}

/** Split into segment lines on CR, LF or CRLF, keeping offsets into the original input. */
function splitLines(input: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (let i = 0; i <= input.length; i++) {
    const ch = input[i];
    if (i === input.length || ch === '\r' || ch === '\n') {
      let s = start;
      let e = i;
      // Strip BOM, MLLP framing characters and surrounding whitespace without changing offsets.
      while (s < e && (input[s] === '﻿' || MLLP_CHARS.has(input[s]!) || /\s/.test(input[s]!))) s++;
      while (e > s && (MLLP_CHARS.has(input[e - 1]!) || /\s/.test(input[e - 1]!))) e--;
      if (e > s) lines.push({ start: s, end: e });
      if (ch === '\r' && input[i + 1] === '\n') i++;
      start = i + 1;
    }
  }
  return lines;
}

function readEncoding(input: string, line: Line): Encoding | null {
  if (line.end - line.start < 4) return null;
  const at = (k: number) => (line.start + k < line.end ? input[line.start + k]! : '');
  const field = at(3);
  if (!field || /[A-Za-z0-9\s]/.test(field)) return null;
  // MSH-2 runs until the next field separator; missing characters fall back to defaults.
  const encChars: string[] = [];
  for (let k = 4; line.start + k < line.end && at(k) !== field && encChars.length < 5; k++) {
    encChars.push(at(k));
  }
  return {
    field,
    component: encChars[0] ?? DEFAULT_ENCODING.component,
    repetition: encChars[1] ?? DEFAULT_ENCODING.repetition,
    escape: encChars[2] ?? '',
    subcomponent: encChars[3] ?? DEFAULT_ENCODING.subcomponent,
  };
}

/** Split `[start, end)` on `sep`, honouring the escape character. */
function splitRange(
  input: string,
  start: number,
  end: number,
  sep: string,
  escape: string,
): Array<[number, number]> {
  const parts: Array<[number, number]> = [];
  let s = start;
  let inEscape = false;
  for (let i = start; i < end; i++) {
    const ch = input[i];
    if (escape && ch === escape) inEscape = !inEscape;
    else if (!inEscape && ch === sep) {
      parts.push([s, i]);
      s = i + 1;
    }
  }
  parts.push([s, end]);
  return parts;
}

function parseRepetition(input: string, start: number, end: number, enc: Encoding): Repetition {
  const components: Component[] = splitRange(input, start, end, enc.component, enc.escape).map(
    ([cs, ce]) => ({
      start: cs,
      end: ce,
      raw: input.slice(cs, ce),
      subcomponents: splitRange(input, cs, ce, enc.subcomponent, enc.escape).map(
        ([ss, se]): Subcomponent => ({ start: ss, end: se, raw: input.slice(ss, se) }),
      ),
    }),
  );
  return { start, end, raw: input.slice(start, end), components };
}

function parseField(
  input: string,
  start: number,
  end: number,
  position: number,
  enc: Encoding,
): Field {
  const repetitions = splitRange(input, start, end, enc.repetition, enc.escape).map(([rs, re]) =>
    parseRepetition(input, rs, re, enc),
  );
  return { start, end, position, raw: input.slice(start, end), repetitions };
}

/** A field whose value must not be split (MSH-1, MSH-2). */
function literalField(input: string, start: number, end: number, position: number): Field {
  const raw = input.slice(start, end);
  const sub: Subcomponent = { start, end, raw };
  const comp: Component = { start, end, raw, subcomponents: [sub] };
  return { start, end, position, raw, repetitions: [{ start, end, raw, components: [comp] }] };
}

function parseSegment(input: string, line: Line, enc: Encoding): Segment {
  const id = input.slice(line.start, Math.min(line.start + 3, line.end));
  const fields: Field[] = [];
  if (HEADER_RE.test(id) && input[line.start + 3] === enc.field) {
    // MSH-1 is the field separator itself, MSH-2 the encoding characters.
    const sepPos = line.start + 3;
    fields.push(literalField(input, sepPos, sepPos + 1, 1));
    const rest = splitRange(input, sepPos + 1, line.end, enc.field, '');
    rest.forEach(([s, e], i) => {
      fields.push(i === 0 ? literalField(input, s, e, 2) : parseField(input, s, e, i + 2, enc));
    });
  } else {
    const parts = splitRange(input, line.start, line.end, enc.field, enc.escape);
    parts.slice(1).forEach(([s, e], i) => fields.push(parseField(input, s, e, i + 1, enc)));
  }
  return { id, start: line.start, end: line.end, fields };
}

/**
 * Tolerant HL7 v2 parser. Never throws: problems become diagnostics.
 * Handles CR/LF/CRLF, MLLP framing, BOM, custom delimiters, multiple messages and batches.
 */
export function parseHl7v2(input: string): ParseResult {
  const diagnostics: Diagnostic[] = [];
  const messages: Message[] = [];
  const batchSegments: Segment[] = [];
  let enc: Encoding | null = null;
  let current: Message | null = null;

  for (const line of splitLines(input)) {
    const id = input.slice(line.start, line.start + 3);

    if (HEADER_RE.test(id)) {
      const e = readEncoding(input, line);
      if (!e) {
        diagnostics.push({
          severity: 'error',
          code: 'HL7-SYNTAX-001',
          message: 'invalidHeader',
          path: id,
          start: line.start,
          end: line.end,
        });
        continue;
      }
      enc = e;
      if (id === 'MSH') {
        current = { start: line.start, end: line.end, encoding: e, segments: [] };
        messages.push(current);
      }
    }

    if (!enc) {
      diagnostics.push({
        severity: 'warning',
        code: 'HL7-SYNTAX-002',
        message: 'textBeforeHeader',
        start: line.start,
        end: line.end,
      });
      continue;
    }

    const segment = parseSegment(input, line, enc);
    if (!/^[A-Z][A-Z0-9]{2}$/.test(segment.id)) {
      diagnostics.push({
        severity: 'warning',
        code: 'HL7-SYNTAX-003',
        message: 'invalidSegmentId',
        path: segment.id,
        start: line.start,
        end: line.end,
      });
    }

    if (BATCH_IDS.has(segment.id)) {
      batchSegments.push(segment);
      if (segment.id === 'BTS' || segment.id === 'FTS') current = null;
    } else if (current) {
      current.segments.push(segment);
      current.end = segment.end;
    } else {
      diagnostics.push({
        severity: 'warning',
        code: 'HL7-SYNTAX-004',
        message: 'segmentOutsideMessage',
        path: segment.id,
        start: line.start,
        end: line.end,
      });
    }
  }

  if (messages.length === 0 && input.trim().length > 0) {
    diagnostics.push({ severity: 'error', code: 'HL7-SYNTAX-000', message: 'noMsh' });
  }
  return { messages, batchSegments, diagnostics };
}

/** Value of `SEG-field[.component]` (first repetition) in a message, or '' when absent. */
export function getValue(
  message: Message,
  segmentId: string,
  field: number,
  component = 1,
): string {
  const seg = message.segments.find((s) => s.id === segmentId);
  const f = seg?.fields.find((x) => x.position === field);
  return f?.repetitions[0]?.components[component - 1]?.raw ?? '';
}
