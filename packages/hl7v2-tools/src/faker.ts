import type { TextEdit } from './edit.js';
import { CITIES, fakeBsn, GIVEN_NAMES, isValidBsn, sameShape, STREETS, SURNAMES } from './fake.js';

/** Fictitious values for one anonymisation run, shared by the message formats. */
/** `Lange Kerkstraat 12 a` → `Lange Kerkstraat` and `12 a`; undefined without a house number. */
export function splitStreet(line: string): [street: string, number: string] | undefined {
  // Starts at a character that is not a space, so a long row of spaces is read only once.
  const m = /\S\s+\d/.exec(line);
  return m ? [line.slice(0, m.index + 1), line.slice(m.index + m[0].length - 1)] : undefined;
}

export class Faker {
  private readonly maps = new Map<string, Map<string, string>>();
  private readonly counters = new Map<string, number>();
  constructor(readonly random: () => number) {}

  /** Same input → same output within one run, so links between messages survive. */
  map(kind: string, original: string, make: (n: number) => string): string {
    let m = this.maps.get(kind);
    if (!m) this.maps.set(kind, (m = new Map()));
    let v = m.get(original);
    if (v === undefined) {
      const n = this.counters.get(kind) ?? Math.floor(this.random() * 1000);
      this.counters.set(kind, n + 1);
      v = make(n);
      m.set(original, v);
    }
    return v;
  }

  pick<T>(list: readonly T[], n: number): T {
    return list[n % list.length]!;
  }

  surname(original: string): readonly [string, string] {
    return this.pick(
      SURNAMES,
      Number(this.map('surname', original.toLowerCase(), (n) => String(n))),
    );
  }
  given(original: string): string {
    return this.map('given', original, (n) => this.pick(GIVEN_NAMES, n));
  }
  street(original: string): string {
    return this.map('street', original, (n) => this.pick(STREETS, n));
  }
  city(original: string): string {
    const fake = this.map('city', original.toLowerCase(), (n) => this.pick(CITIES, n));
    return original === original.toUpperCase() ? fake.toUpperCase() : fake;
  }
  shape(kind: string, original: string): string {
    return this.map(kind, original, () => sameShape(original, this.random));
  }
  bsn(original: string): string {
    return this.map('bsn', original, () => fakeBsn(this.random));
  }
  /** Keep the year and the precision; replace month and day. */
  date(original: string): string {
    return this.map('date', original, () => {
      const m = /^(\d{4})(\d{2})?(\d{2})?(.*)$/.exec(original);
      if (!m) return sameShape(original, this.random);
      const month = String(1 + Math.floor(this.random() * 12)).padStart(2, '0');
      const day = String(1 + Math.floor(this.random() * 28)).padStart(2, '0');
      return `${m[1]}${m[2] ? month : ''}${m[3] ? day : ''}${m[4]!.replace(/\d/g, '0')}`;
    });
  }
  phone(original: string): string {
    // Keep an international prefix such as 0031 or +31, or the leading 0; randomise the rest.
    const m = /^(\+\d{2}|00\d{2}|0)?(.*)$/.exec(original)!;
    return (m[1] ?? '') + this.shape('phone', m[2]!);
  }
}

// Not part of a longer number, a word, an OID or a UUID.
const BSN = /(?<![\p{L}\d.-])\d{9}(?![\p{L}\d]|[.-]\d)/gu;

/** Every number in a text that passes the 11-proef and is not a 9999 test number. */
export function* findBsns(text: string): Generator<{ value: string; start: number; end: number }> {
  for (const m of text.matchAll(BSN)) {
    const value = m[0];
    if (!isValidBsn(value) || value.startsWith('9999')) continue;
    yield { value, start: m.index, end: m.index + value.length };
  }
}

/** Edits for the BSNs that `edits` does not cover: in free text, Z-segments, unexpected fields. */
export function remainingBsns(
  input: string,
  edits: readonly TextEdit[],
  replacement: (bsn: string) => string,
): TextEdit[] {
  const sorted = [...edits].sort((a, b) => a.start - b.start);
  const out: TextEdit[] = [];
  let i = 0;
  for (const { value, start, end } of findBsns(input)) {
    while (i < sorted.length && sorted[i]!.end <= start) i++;
    if (i < sorted.length && sorted[i]!.start < end) continue;
    out.push({ start, end, text: replacement(value) });
  }
  return out;
}

export function cryptoRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}
