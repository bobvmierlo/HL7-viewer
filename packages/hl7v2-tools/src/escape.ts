import type { Encoding } from '@hl7-viewer/hl7v2-parser';

/**
 * Escape a plain value for use inside an HL7 v2 message: delimiters become \F\ \S\ \T\ \R\ \E\,
 * line breaks become \.br\ and other control characters \Xhh\.
 */
export function escapeValue(value: string, enc: Encoding): string {
  const e = enc.escape || '\\';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]!;
    if (ch === e) out += `${e}E${e}`;
    else if (ch === enc.field) out += `${e}F${e}`;
    else if (ch === enc.component) out += `${e}S${e}`;
    else if (ch === enc.subcomponent) out += `${e}T${e}`;
    else if (ch === enc.repetition) out += `${e}R${e}`;
    else if (ch === '\r' && value[i + 1] === '\n') {
      out += `${e}.br${e}`;
      i++;
    } else if (ch === '\n' || ch === '\r') out += `${e}.br${e}`;
    else if (ch < ' ')
      out += `${e}X${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}${e}`;
    else out += ch;
  }
  return out;
}

/** The encoding characters as written in MSH-2. */
export function encodingCharacters(enc: Encoding): string {
  return `${enc.component}${enc.repetition}${enc.escape}${enc.subcomponent}`;
}
