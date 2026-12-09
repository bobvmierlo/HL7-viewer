import type { Encoding } from './types.js';

/**
 * Decode HL7 v2 escape sequences for display. Unknown or formatting sequences are kept readable:
 * `\.br\` becomes a newline, highlight markers (`\H\`, `\N\`) are removed.
 */
export function unescapeValue(raw: string, enc: Encoding): string {
  const e = enc.escape;
  if (!e || !raw.includes(e)) return raw;
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch !== e) {
      out += ch;
      i++;
      continue;
    }
    const close = raw.indexOf(e, i + 1);
    if (close < 0) {
      out += raw.slice(i);
      break;
    }
    const seq = raw.slice(i + 1, close);
    out += decodeSequence(seq, enc) ?? `${e}${seq}${e}`;
    i = close + 1;
  }
  return out;
}

function decodeSequence(seq: string, enc: Encoding): string | null {
  switch (seq) {
    case 'F':
      return enc.field;
    case 'S':
      return enc.component;
    case 'T':
      return enc.subcomponent;
    case 'R':
      return enc.repetition;
    case 'E':
      return enc.escape;
    case 'H':
    case 'N':
      return '';
    case '.br':
      return '\n';
  }
  if (/^X[0-9A-Fa-f]*$/.test(seq) && seq.length % 2 === 1) {
    const hex = seq.slice(1);
    let s = '';
    for (let i = 0; i < hex.length; i += 2)
      s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return s;
  }
  if (/^\.(sp|in|ti|sk|ce|fi|nf)/.test(seq)) return seq === '.sp' ? '\n' : '';
  return null;
}
