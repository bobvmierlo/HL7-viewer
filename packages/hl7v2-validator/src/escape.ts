import type { Encoding } from '@hl7-viewer/hl7v2-parser';

/** Escape sequences defined by HL7 v2 (between two escape characters). */
const KNOWN =
  /^(F|S|T|R|E|H|N|\.br|\.sp\d*|\.in[+-]?\d*|\.ti[+-]?\d*|\.sk[+-]?\d*|\.ce|\.fi|\.nf|X([0-9A-Fa-f]{2})*|Z.*|C[0-9A-Fa-f]{4}|M[0-9A-Fa-f]{4}([0-9A-Fa-f]{2})?|P)$/;

export interface EscapeProblem {
  /** Offset of the problem within the value. */
  offset: number;
  length: number;
  kind: 'unknown' | 'unterminated';
  sequence: string;
}

/** Find invalid escape sequences in a raw (still escaped) value. */
export function findEscapeProblems(raw: string, enc: Encoding): EscapeProblem[] {
  const e = enc.escape;
  if (!e || !raw.includes(e)) return [];
  const problems: EscapeProblem[] = [];
  let i = raw.indexOf(e);
  while (i >= 0) {
    const close = raw.indexOf(e, i + 1);
    if (close < 0) {
      problems.push({
        offset: i,
        length: raw.length - i,
        kind: 'unterminated',
        sequence: raw.slice(i),
      });
      break;
    }
    const seq = raw.slice(i + 1, close);
    if (!KNOWN.test(seq)) {
      problems.push({
        offset: i,
        length: close - i + 1,
        kind: 'unknown',
        sequence: `${e}${seq}${e}`,
      });
    }
    i = raw.indexOf(e, close + 1);
  }
  return problems;
}
