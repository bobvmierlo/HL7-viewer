import type { Diagnostic, Severity } from '@hl7-viewer/core';
import { charset, decodeLatin1, type Decode } from './charset.js';
import { lookupTag, type DicomDictionary } from './dictionary.js';

export interface DicomElement {
  /** `GGGGEEEE` in capitals. */
  tag: string;
  /** Unique within the file: `(0040,0275)[1].(0040,0007)`. */
  path: string;
  vr: string;
  name: string;
  /** Value multiplicity according to the standard. */
  vm: string;
  retired: boolean;
  private: boolean;
  /** Private creator of a private element. */
  creator?: string;
  length: number;
  /** Value as text; for binary data a summary is up to the user interface. */
  value: string;
  /** Binary data, or text cut off because of its size. */
  binary: boolean;
  truncated: boolean;
  /** Number of fragments of encapsulated pixel data. */
  fragments?: number;
  /** Items of a sequence. */
  items?: DicomElement[][];
}

export interface DicomResult {
  elements: DicomElement[];
  transferSyntax: string;
  diagnostics: Diagnostic[];
}

const EXPLICIT_BE = '1.2.840.10008.1.2.2';
const IMPLICIT_LE = '1.2.840.10008.1.2';
const DEFLATED = new Set(['1.2.840.10008.1.2.1.99', '1.2.840.10008.1.2.8.1']);
/** VRs with two reserved bytes and a 32-bit length. */
const LONG = new Set('OB OD OF OL OV OW SQ SV UC UN UR UT UV'.split(' '));
const VRS = new Set(
  'AE AS AT CS DA DS DT FD FL IS LO LT OB OD OF OL OV OW PN SH SL SQ SS ST SV TM UC UI UL UN UR US UT UV'.split(
    ' ',
  ),
);
const BINARY = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'UN']);
/** Text in the character set of the file; the other text VRs are always plain ASCII. */
const LOCALISED = new Set(['LO', 'LT', 'PN', 'SH', 'ST', 'UC', 'UT']);
/** Trailing spaces are padding, leading ones too except in free text. */
const FREE_TEXT = new Set(['LT', 'ST', 'UT', 'UR']);
const NUMBERS: Record<string, [size: number, read: keyof DataView & `get${string}`]> = {
  US: [2, 'getUint16'],
  SS: [2, 'getInt16'],
  UL: [4, 'getUint32'],
  SL: [4, 'getInt32'],
  FL: [4, 'getFloat32'],
  FD: [8, 'getFloat64'],
  SV: [8, 'getBigInt64'],
  UV: [8, 'getBigUint64'],
};
const MAX_LENGTH: Record<string, number> = {
  AE: 16,
  CS: 16,
  SH: 16,
  LO: 64,
  UI: 64,
  IS: 12,
  DS: 16,
};

const UNDEFINED = 0xffffffff;
const MAX_TEXT = 20_000;
const MAX_DEPTH = 50;
const MAX_FINDINGS = 500;
/** Far more than a real header has; protects the memory of the browser. */
const MAX_ELEMENTS = 250_000;
const MAX_INFLATED = 256 * 1024 * 1024;

const hex = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');
export const formatTag = (tag: string) => `(${tag.slice(0, 4)},${tag.slice(4)})`;

/** Is this a DICOM file: the `DICM` mark, or a data set without the header of a file? */
export function isDicom(bytes: Uint8Array): boolean {
  if (bytes.length >= 132 && decodeLatin1(bytes.subarray(128, 132)) === 'DICM') return true;
  if (bytes.length < 16) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const group = view.getUint16(0, true);
  if ((group !== 0x0008 && group !== 0x0002) || view.getUint16(2, true) > 0x0100) return false;
  return VRS.has(decodeLatin1(bytes.subarray(4, 6))) || view.getUint32(4, true) < 1024;
}

/**
 * Undo the deflate compression of a data set, with what the browser has built in. Some files have a
 * padding byte, a checksum and length (8 bytes) or both after the data. A browser rejects that and
 * drops the end of the output, so then it is tried without those bytes.
 */
interface Inflated {
  data: Uint8Array;
  complete: boolean;
  /** Stopped because the result became too large. */
  tooLarge: boolean;
}

async function inflate(bytes: Uint8Array): Promise<Inflated> {
  const whole = await inflateExact(bytes);
  if (whole.complete || whole.tooLarge) return whole;
  for (const extra of [1, 8, 9]) {
    const r = await inflateExact(bytes.subarray(0, Math.max(0, bytes.length - extra)));
    if (r.complete) return r;
  }
  return whole;
}

async function inflateExact(bytes: Uint8Array): Promise<Inflated> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  // A failure shows up on the reading side as well.
  writer.write(bytes as Uint8Array<ArrayBuffer>).catch(() => {});
  writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let complete = true;
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_INFLATED) {
        void reader.cancel().catch(() => {});
        return { data: new Uint8Array(), complete: false, tooLarge: true };
      }
      parts.push(value);
    }
  } catch {
    complete = false;
  }
  const data = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    data.set(p, at);
    at += p.length;
  }
  return { data, complete, tooLarge: false };
}

/**
 * Read the elements of a DICOM file. Never throws: a damaged file gives what could be read and a
 * finding. Pixel data is skipped; only its length is given.
 */
export async function parseDicom(bytes: Uint8Array, dict: DicomDictionary): Promise<DicomResult> {
  const diagnostics: Diagnostic[] = [];
  const report = (
    code: string,
    severity: Severity,
    message: string,
    params: Record<string, string | number> = {},
    path?: string,
  ) => {
    if (diagnostics.length >= MAX_FINDINGS) return;
    diagnostics.push({
      code,
      severity,
      message: `dicom.${message}`,
      params,
      ...(path ? { path } : {}),
    });
  };

  interface Source {
    bytes: Uint8Array;
    view: DataView;
    little: boolean;
    explicit: boolean;
  }
  const source = (b: Uint8Array, little: boolean, explicit: boolean): Source => ({
    bytes: b,
    view: new DataView(b.buffer, b.byteOffset, b.byteLength),
    little,
    explicit,
  });

  interface Context {
    decode: Decode;
    path: string;
    depth: number;
    signed: boolean;
    creators: Map<string, string>;
  }

  let count = 0;

  const looksExplicit = (b: Uint8Array, at: number) =>
    VRS.has(decodeLatin1(b.subarray(at + 4, at + 6)));

  /** Text of a value; numbers and tags separated by a backslash, as DICOM separates text. */
  const read = (
    s: Source,
    vr: string,
    at: number,
    length: number,
    decode: Decode,
  ): Pick<DicomElement, 'value' | 'binary' | 'truncated'> => {
    const plain = { binary: false, truncated: false };
    if (vr === 'AT' || NUMBERS[vr]) {
      const [size, method] = NUMBERS[vr] ?? [4, 'getUint16' as const];
      const count = Math.floor(length / size);
      const out: string[] = [];
      for (let i = 0; i < Math.min(count, 1000); i++) {
        const p = at + i * size;
        if (vr === 'AT') {
          out.push(
            `(${hex(s.view.getUint16(p, s.little))},${hex(s.view.getUint16(p + 2, s.little))})`,
          );
          continue;
        }
        const n = (s.view[method] as (p: number, l: boolean) => number | bigint)(p, s.little);
        out.push(vr === 'FL' ? String(Number(Number(n).toPrecision(8))) : String(n));
      }
      return { ...plain, value: out.join('\\'), truncated: count > 1000 };
    }
    if (BINARY.has(vr)) return { value: '', binary: true, truncated: false };
    const raw = s.bytes.subarray(at, at + Math.min(length, MAX_TEXT));
    const text = withoutPadding((LOCALISED.has(vr) ? decode : decodeLatin1)(raw));
    return {
      ...plain,
      value: FREE_TEXT.has(vr)
        ? text
        : text
            .split('\\')
            .map((v) => v.trim())
            .join('\\'),
      truncated: length > MAX_TEXT,
    };
  };

  /** Elements from `pos` up to `end`, or up to a delimiter for an undefined length. */
  const dataset = (
    s: Source,
    pos: number,
    end: number,
    ctx: Context,
    until?: (group: number) => boolean,
  ): { elements: DicomElement[]; pos: number; ok: boolean } => {
    const elements: DicomElement[] = [];
    ctx = { ...ctx, creators: new Map() };
    const done = (ok = true) => ({ elements, pos, ok });
    while (pos + 8 <= end) {
      const group = s.view.getUint16(pos, s.little);
      if (until?.(group)) return done();
      const tag = hex(group) + hex(s.view.getUint16(pos + 2, s.little));
      if (tag === 'FFFEE00D' || tag === 'FFFEE0DD') {
        pos += 8;
        return done();
      }
      const path = ctx.path + formatTag(tag);
      if (++count > MAX_ELEMENTS) {
        if (count === MAX_ELEMENTS + 1) report('DICOM-002', 'error', 'tooMany', {}, path);
        return done(false);
      }
      const def = lookupTag(dict, tag);
      const isPrivate = group % 2 === 1;
      let vr = def?.vr ?? '';
      let length: number;
      let at: number;
      const written = decodeLatin1(s.bytes.subarray(pos + 4, pos + 6));
      // Some files switch to the implicit form inside a sequence.
      const explicit = s.explicit && VRS.has(written);
      if (s.explicit && !explicit && !/^[A-Z]{2}$/.test(written) && ctx.depth === 0) {
        report('DICOM-002', 'error', 'badElement', { tag: formatTag(tag) }, path);
        return done(false);
      }
      if (explicit || (s.explicit && /^[A-Z]{2}$/.test(written))) {
        if (def && vr && written !== vr && written !== 'UN' && !samePurpose(written, vr)) {
          report('DICOM-005', 'info', 'otherVr', { vr: written, expected: vr }, path);
        }
        vr = written;
        if (LONG.has(vr)) {
          if (pos + 12 > end) break;
          length = s.view.getUint32(pos + 8, s.little);
          at = pos + 12;
        } else {
          length = s.view.getUint16(pos + 6, s.little);
          at = pos + 8;
        }
        // The value of a known element is readable even when it was written as "unknown".
        if (vr === 'UN' && def?.vr && length !== UNDEFINED && def.vr !== 'SQ') vr = def.vr;
      } else {
        length = s.view.getUint32(pos + 4, s.little);
        at = pos + 8;
        if (isPrivate && /00[1-9A-F][0-9A-F]$/.test(tag)) vr = 'LO';
        vr ||= 'UN';
        if ((vr === 'US' || vr === 'SS') && ctx.signed && def?.vr === 'US' && isSigned(tag))
          vr = 'SS';
      }

      const block = tag.slice(4, 6);
      const creator = isPrivate && block !== '00' ? ctx.creators.get(tag.slice(0, 4) + block) : '';
      const base = {
        tag,
        path,
        name: def?.name ?? (isPrivate && block === '00' ? 'Private Creator' : ''),
        vm: def?.vm ?? '',
        retired: def?.retired ?? false,
        private: isPrivate,
        ...(creator ? { creator } : {}),
      };

      const undefinedLength = length === UNDEFINED;
      if (tag === '7FE00010' && undefinedLength) {
        // Encapsulated pixel data: a list of fragments.
        let p = at;
        let fragments = -1; // the first item is the offset table
        let size = 0;
        while (p + 8 <= end) {
          const item = hex(s.view.getUint16(p, s.little)) + hex(s.view.getUint16(p + 2, s.little));
          const n = s.view.getUint32(p + 4, s.little);
          p += 8;
          if (item !== 'FFFEE000') break;
          if (fragments >= 0) size += n;
          fragments++;
          p += n;
        }
        elements.push({
          ...base,
          vr,
          length: size,
          value: '',
          binary: true,
          truncated: false,
          fragments: Math.max(0, fragments),
        });
        if (p > end) {
          report('DICOM-001', 'error', 'truncated', { tag: formatTag(tag) }, path);
          pos = end;
          return done(false);
        }
        pos = p;
        continue;
      }

      const sequence =
        vr === 'SQ' || undefinedLength || (vr === 'UN' && length >= 8 && isItem(s, at));
      let stop = undefinedLength ? end : at + length;
      const cut = stop > end;
      if (cut) stop = end;
      if (sequence) {
        // A sequence written with an unknown VR is always in the implicit little endian form.
        const inner = vr === 'UN' && s.explicit ? { ...s, explicit: false, little: true } : s;
        const items: DicomElement[][] = [];
        const el: DicomElement = {
          ...base,
          vr: 'SQ',
          length: undefinedLength ? 0 : length,
          value: '',
          binary: false,
          truncated: false,
          items,
        };
        elements.push(el);
        if (ctx.depth >= MAX_DEPTH) {
          report('DICOM-002', 'error', 'tooDeep', {}, path);
          return done(false);
        }
        let p = at;
        while (p + 8 <= stop) {
          const item =
            hex(s.view.getUint16(p, inner.little)) + hex(s.view.getUint16(p + 2, inner.little));
          const n = s.view.getUint32(p + 4, inner.little);
          if (item === 'FFFEE0DD') {
            p += 8;
            break;
          }
          if (item !== 'FFFEE000') {
            report('DICOM-002', 'error', 'badItem', { tag: formatTag(tag) }, path);
            if (undefinedLength) {
              pos = p;
              return done(false);
            }
            p = stop;
            break;
          }
          p += 8;
          const itemEnd = n === UNDEFINED ? stop : Math.min(stop, p + n);
          const r = dataset(inner, p, itemEnd, {
            ...ctx,
            path: `${path}[${items.length + 1}].`,
            depth: ctx.depth + 1,
          });
          items.push(r.elements);
          if (!r.ok && n === UNDEFINED) {
            pos = r.pos;
            return done(false);
          }
          p = n === UNDEFINED ? r.pos : itemEnd;
        }
        if (undefinedLength) el.length = p - at;
        pos = undefinedLength ? p : stop;
      } else {
        const value = read(s, vr, at, stop - at, ctx.decode);
        const el: DicomElement = { ...base, vr, length: stop - at, ...value };
        elements.push(el);
        pos = stop;
        if (tag === '00080005') {
          const set = charset(el.value);
          ctx.decode = set.decode;
          if (!set.known) report('DICOM-006', 'warning', 'charset', { value: el.value }, path);
        }
        if (tag === '00280103') ctx.signed = el.value === '1';
        if (isPrivate && block === '00') {
          ctx.creators.set(tag.slice(0, 4) + tag.slice(6), el.value);
        }
        if (!cut && length % 2) report('DICOM-003', 'warning', 'oddLength', { length }, path);
        checkValue(el);
      }
      if (cut) {
        report('DICOM-001', 'error', 'truncated', { tag: formatTag(tag) }, path);
        return done(false);
      }
    }
    if (pos < end && ctx.depth === 0) {
      // A few zero bytes at the end of a file are harmless padding.
      if (s.bytes.subarray(pos, end).some((b) => b !== 0)) {
        report('DICOM-001', 'error', 'trailing', { count: end - pos });
      }
    }
    return done();
  };

  const checkValue = (el: DicomElement) => {
    if (el.binary || el.value === '' || el.private) return;
    const values = el.value.split('\\');
    const bad = (code: string, message: string, params: Record<string, string | number>) =>
      report(code, 'warning', message, { vr: el.vr, ...params }, el.path);
    for (const v of values) {
      if (v === '') continue;
      const max = MAX_LENGTH[el.vr];
      if (max && v.length > max) bad('DICOM-004', 'tooLong', { length: v.length, max });
      else if (INVALID[el.vr]?.(v)) bad('DICOM-004', 'invalid', { value: v.slice(0, 80) });
      else continue;
      return;
    }
  };

  const context = (): Context => ({
    decode: decodeLatin1,
    path: '',
    depth: 0,
    signed: false,
    creators: new Map(),
  });

  let pos = 0;
  if (bytes.length >= 132 && decodeLatin1(bytes.subarray(128, 132)) === 'DICM') pos = 132;
  else report('DICOM-007', 'warning', 'noPreamble');

  // The file meta information (group 0002) is always explicit little endian.
  const meta =
    bytes.length >= pos + 8 && bytes[pos] === 2 && bytes[pos + 1] === 0
      ? dataset(
          source(bytes, true, looksExplicit(bytes, pos)),
          pos,
          bytes.length,
          context(),
          (group) => group !== 2,
        )
      : { elements: [], pos, ok: true };
  const metaValue = (tag: string) => meta.elements.find((e) => e.tag === tag)?.value ?? '';
  let transferSyntax = metaValue('00020010');
  if (!meta.ok) return { elements: meta.elements, transferSyntax, diagnostics };

  let data = bytes;
  pos = meta.pos;
  if (transferSyntax && !Object.hasOwn(dict.uids, transferSyntax)) {
    report('DICOM-008', 'warning', 'transferSyntax', { uid: transferSyntax }, '(0002,0010)');
  }
  if (DEFLATED.has(transferSyntax) && transferSyntax.endsWith('.99')) {
    const r = await inflate(bytes.subarray(pos));
    if (r.tooLarge) report('DICOM-001', 'error', 'tooLarge');
    else if (!r.complete) report('DICOM-001', 'error', 'inflate');
    data = r.data;
    pos = 0;
  }
  let little = transferSyntax !== EXPLICIT_BE;
  let explicit = transferSyntax !== IMPLICIT_LE;
  if (pos + 8 <= data.length) {
    // Trust the data over the header: a file may lack one, or state the wrong syntax.
    const seen = looksExplicit(data, pos);
    if (transferSyntax && seen !== explicit) {
      report('DICOM-008', 'warning', 'otherSyntax', {}, '(0002,0010)');
    }
    explicit = seen;
    if (!transferSyntax && data[pos] === 0 && data[pos + 1]! > 0) little = false;
  }
  if (!transferSyntax) {
    transferSyntax = !little ? EXPLICIT_BE : explicit ? '1.2.840.10008.1.2.1' : IMPLICIT_LE;
    if (meta.elements.length) report('DICOM-008', 'warning', 'noTransferSyntax');
  }
  const main = dataset(source(data, little, explicit), pos, data.length, context());
  checkIdentity(meta.elements, main.elements, report);
  return { elements: [...meta.elements, ...main.elements], transferSyntax, diagnostics };
}

/** Pixel values whose sign follows from Pixel Representation (0028,0103). */
const isSigned = (tag: string) => /^0028(0106|0107|0108|0109|0120|0121)$/.test(tag);

const isItem = (s: { bytes: Uint8Array }, at: number) =>
  s.bytes[at] === 0xfe &&
  s.bytes[at + 1] === 0xff &&
  s.bytes[at + 2] === 0 &&
  s.bytes[at + 3] === 0xe0;

const samePurpose = (a: string, b: string) => {
  const same = (set: string) => set.includes(a) && set.includes(b);
  return same('OB OW OF OD OL OV') || same('US SS OW');
};

function realDate(v: string): boolean {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** Without the spaces and NULs at the end that make a value an even length. */
function withoutPadding(s: string): string {
  let end = s.length;
  while (end > 0 && (s[end - 1] === ' ' || s[end - 1] === '\0')) end--;
  return s.slice(0, end);
}

const INVALID: Record<string, (v: string) => boolean> = {
  // The old notation with dots is still read everywhere.
  DA: (v) => !realDate(v.replaceAll('.', '')),
  TM: (v) => !/^([01]\d|2[0-3])(:?[0-5]\d(:?([0-5]\d|60)(\.\d{1,6})?)?)?$/.test(v),
  UI: (v) => !/^(0|[1-9]\d*)(\.(0|[1-9]\d*))*$/.test(v),
  IS: (v) => !/^[+-]?\d+$/.test(v),
  DS: (v) => !/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(v),
  AS: (v) => !/^\d{3}[DWMY]$/.test(v),
  CS: (v) => !/^[A-Z0-9 _]*$/.test(v),
};

/** The identifiers every stored object needs, and that the file header has to agree with. */
function checkIdentity(
  meta: DicomElement[],
  main: DicomElement[],
  report: (
    code: string,
    severity: Severity,
    message: string,
    params?: Record<string, string>,
    path?: string,
  ) => void,
) {
  const get = (list: DicomElement[], tag: string) => list.find((e) => e.tag === tag)?.value ?? '';
  // A DICOMDIR is an index of files, not an object of a study.
  if (!main.length || get(meta, '00020002') === '1.2.840.10008.1.3.10') return;
  const required: [string, string][] = [
    ['00080016', 'SOP Class UID'],
    ['00080018', 'SOP Instance UID'],
    ['0020000D', 'Study Instance UID'],
    ['0020000E', 'Series Instance UID'],
  ];
  for (const [tag, name] of required) {
    if (!get(main, tag)) report('DICOM-009', 'warning', 'missing', { tag: formatTag(tag), name });
  }
  for (const [head, tag, name] of [
    ['00020002', '00080016', 'SOP Class UID'],
    ['00020003', '00080018', 'SOP Instance UID'],
  ] as const) {
    const [a, b] = [get(meta, head), get(main, tag)];
    if (a && b && a !== b) report('DICOM-009', 'warning', 'differs', { name }, formatTag(head));
  }
}
