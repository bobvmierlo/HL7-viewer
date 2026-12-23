/** Specific Character Set (0008,0005) → label for the browser's own TextDecoder. */
const LABELS: Record<string, string> = {
  '': 'iso-8859-1',
  'ISO_IR 6': 'iso-8859-1',
  'ISO_IR 100': 'iso-8859-1',
  'ISO_IR 101': 'iso-8859-2',
  'ISO_IR 109': 'iso-8859-3',
  'ISO_IR 110': 'iso-8859-4',
  'ISO_IR 144': 'iso-8859-5',
  'ISO_IR 127': 'iso-8859-6',
  'ISO_IR 126': 'iso-8859-7',
  'ISO_IR 138': 'iso-8859-8',
  'ISO_IR 148': 'windows-1254',
  'ISO_IR 203': 'iso-8859-15',
  'ISO_IR 13': 'shift_jis',
  'ISO_IR 166': 'windows-874',
  'ISO_IR 192': 'utf-8',
  'ISO 2022 IR 87': 'iso-2022-jp',
  'ISO 2022 IR 159': 'iso-2022-jp',
  'ISO 2022 IR 149': 'euc-kr',
  'ISO 2022 IR 58': 'gb2312',
  GB18030: 'gb18030',
  GBK: 'gbk',
};

export type Decode = (bytes: Uint8Array) => string;

const latin1 = new TextDecoder('iso-8859-1');
export const decodeLatin1: Decode = (bytes) => latin1.decode(bytes);

/** Decoder for the text in a data set; `known` is false for a character set we cannot read. */
export function charset(value: string): { decode: Decode; known: boolean } {
  const terms = value.split('\\').map((v) => v.trim());
  const label = (term: string) => LABELS[term] ?? LABELS[term.replace(/^ISO 2022 IR /, 'ISO_IR ')];
  // With code extensions the multi-byte set is not the first; it reads plain ASCII as well.
  const extended = terms.slice(1).find((t) => /IR (87|159|149|58)$/.test(t));
  const chosen = label(extended ?? terms[0]!);
  const decoder = new TextDecoder(chosen ?? 'iso-8859-1');
  if (chosen === 'iso-2022-jp') {
    const first = new TextDecoder(label(terms[0]!) ?? 'iso-8859-1');
    return { known: true, decode: (bytes) => japanese(bytes, decoder, first) };
  }
  return {
    known: chosen !== undefined,
    decode: (bytes) => {
      const text = decoder.decode(bytes);
      // Designations such as ESC $ ) C select a set; TextDecoder does not know them here.
      // eslint-disable-next-line no-control-regex
      return terms.length > 1 ? text.replace(/\x1b[$()\-.,/]*[A-Z0-9]/g, '') : text;
    },
  };
}

/** Two-byte kanji (after ESC $) in between text in the first character set, e.g. half-width kana. */
function japanese(bytes: Uint8Array, kanji: TextDecoder, first: TextDecoder): string {
  let out = '';
  let start = 0;
  for (let i = 1; i <= bytes.length; i++) {
    if (i < bytes.length && bytes[i] !== 0x1b) continue;
    const part = bytes.subarray(start, i);
    if (part[0] !== 0x1b) out += first.decode(part);
    else if (part[1] === 0x24) out += kanji.decode(part);
    else out += first.decode(part.subarray(3));
    start = i;
  }
  return out;
}
