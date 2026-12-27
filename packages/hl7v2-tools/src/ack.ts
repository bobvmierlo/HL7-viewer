import type { Diagnostic } from '@hl7-viewer/core';
import { compareVersions } from '@hl7-viewer/hl7v2-defs';
import { getValue, type Message } from '@hl7-viewer/hl7v2-parser';
import { encodingCharacters, escapeValue } from './escape.js';
import { parsePath } from './paths.js';

/** Original mode (AA/AE/AR) and enhanced mode commit acknowledgements (CA/CE/CR). */
export type AckCode = 'AA' | 'AE' | 'AR' | 'CA' | 'CE' | 'CR';

export interface AckOptions {
  code: AckCode;
  /** Findings to report in ERR segments (normally the errors of the message). */
  diagnostics?: Diagnostic[];
  /** Text for a finding, e.g. the translated message. */
  describe?: (d: Diagnostic) => string;
  now?: Date;
  /** MSH-10 of the acknowledgement; default `ACK` + the original control ID. */
  controlId?: string;
  /** At most this many ERR segments. */
  maxErrors?: number;
}

/** HL7 table 0357 (message error condition codes) for our finding codes. */
function errorCode(code: string): [string, string] {
  if (code.startsWith('HL7-STRUCT-')) return ['100', 'Segment sequence error'];
  if (code === 'HL7-FIELD-001') return ['101', 'Required field missing'];
  if (code === 'HL7-TYPE-006') return ['103', 'Table value not found'];
  if (code === 'HL7-MSG-003') return ['200', 'Unsupported message type'];
  if (
    code.startsWith('HL7-TYPE-') ||
    code.startsWith('HL7-FIELD-') ||
    code.startsWith('HL7-SYNTAX-')
  )
    return ['102', 'Data type error'];
  return ['207', 'Application internal error'];
}

const SEVERITY: Record<Diagnostic['severity'], string> = { error: 'E', warning: 'W', info: 'I' };

/** HL7 DTM in local time, to the second, with offset: 20261209101500+0100. */
export function formatHl7DateTime(d: Date): string {
  const p = (n: number, l = 2) => String(Math.abs(n)).padStart(l, '0');
  const off = -d.getTimezoneOffset();
  return (
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` +
    `${off >= 0 ? '+' : '-'}${p(Math.floor(Math.abs(off) / 60))}${p(Math.abs(off) % 60)}`
  );
}

/** Without separators at the end; any character can be one, so no regular expression. */
function trimEnd(text: string, separator: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === separator) end--;
  return text.slice(0, end);
}

/**
 * Build an acknowledgement for a message: sender and receiver swapped, MSA with the original
 * control ID and, for errors, ERR segments in the layout of the message's version (ERR-1 up to
 * v2.4, ERR-2..8 from v2.5).
 */
export function buildAck(message: Message, options: AckOptions): string {
  const enc = message.encoding;
  const { component: c, subcomponent: s, field: f } = enc;
  const esc = (v: string) => escapeValue(v, enc);
  const v = (n: number, comp?: number) => getValue(message, 'MSH', n, comp);
  const fieldRaw = (n: number) =>
    message.segments[0]?.fields.find((x) => x.position === n)?.raw ?? '';

  const version = v(12) || '2.5';
  const event = v(9, 2);
  const modern = compareVersions(version, '2.5') >= 0;
  const originalId = v(10);
  const controlId = options.controlId ?? `ACK${originalId}`.slice(0, 20);
  const now = formatHl7DateTime(options.now ?? new Date());
  const messageType = modern ? ['ACK', event, 'ACK'] : ['ACK', event];

  const msh = [
    'MSH',
    encodingCharacters(enc),
    fieldRaw(5),
    fieldRaw(6),
    fieldRaw(3),
    fieldRaw(4),
    now,
    '',
    trimEnd(messageType.join(c), c),
    esc(controlId),
    fieldRaw(11),
    fieldRaw(12),
  ];
  const lines = [msh.join(f)];

  const describe = options.describe ?? ((d: Diagnostic) => d.message);
  const findings =
    options.code === 'AA' || options.code === 'CA' ? [] : (options.diagnostics ?? []);
  const shown = findings.slice(0, options.maxErrors ?? 20);
  const textMessage = !modern && shown[0] ? esc(describe(shown[0])) : '';
  lines.push(trimEnd(['MSA', options.code, esc(originalId), textMessage].join(f), f));

  for (const d of shown) {
    const p = d.path ? parsePath(d.path) : undefined;
    const [code, text] = errorCode(d.code);
    if (modern) {
      const erl = p
        ? trimEnd(
            [
              p.segment,
              p.segmentIndex,
              p.field ?? '',
              p.field ? p.repetition : '',
              p.component ?? '',
              p.subcomponent ?? '',
            ].join(c),
            c,
          )
        : '';
      const err = [
        'ERR',
        '',
        erl,
        [code, text, 'HL70357'].join(c),
        SEVERITY[d.severity],
        '',
        '',
        '',
        esc(describe(d)),
      ];
      lines.push(err.join(f));
    } else {
      const eld = [
        p?.segment ?? '',
        p?.segmentIndex ?? '',
        p?.field ?? '',
        [code, text, 'HL70357'].join(s),
      ].join(c);
      lines.push(['ERR', eld].join(f));
    }
  }
  return lines.join('\r');
}
