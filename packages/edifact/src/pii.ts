import {
  applyEdits,
  type TextEdit,
  CITIES,
  fakeBsn,
  GIVEN_NAMES,
  isValidBsn,
  sameShape,
  STREETS,
  SURNAMES,
  type PiiKind,
} from '@hl7-viewer/hl7v2-tools';
import { escapeEdi, unescapeEdi } from './parse.js';
import type { EdiComponent, EdiParseResult, EdiSegment } from './types.js';
import type { EdiValidation } from './validate.js';

class Faker {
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
}

type Visit = (
  kind: PiiKind | 'id',
  comp: EdiComponent | undefined,
  replacement: (value: string) => string,
) => void;

interface Ctx {
  seg: EdiSegment;
  key: string | undefined;
  f: Faker;
  value: (e: number, c?: number) => string;
  comp: (e: number, c?: number) => EdiComponent | undefined;
  visit: Visit;
}

/** Name parts with the surname's own prefix, so a fake surname gets a matching prefix. */
function surnameWithPrefix(x: Ctx, surname: [number, number], prefix?: [number, number]) {
  const original = x.value(...surname);
  if (!original) return;
  const [p, name] = x.f.surname(original);
  const upper = original === original.toUpperCase() && /[A-Z]/.test(original);
  x.visit('name', x.comp(...surname), () => (upper ? name.toUpperCase() : name));
  if (prefix) x.visit('name', x.comp(...prefix), () => p);
}

/** Initials keep their shape (`X.X.`, `ABC`); the first matches the fake given name. */
function initials(x: Ctx, e: number, c: number, givenFrom?: string) {
  x.visit('name', x.comp(e, c), (v) => {
    const first = (givenFrom ? x.f.given(givenFrom) : x.f.given(v))[0]!;
    const rest = x.f.shape('initials', v);
    let done = false;
    return rest.replace(/[A-Za-z]/, (ch) => {
      if (done) return ch;
      done = true;
      return ch === ch.toLowerCase() ? first.toLowerCase() : first;
    });
  });
}

/** Explicit rules per segment: 3i segments first, then the UN-family segments. */
const RULES: Record<string, (x: Ctx, family: '3i' | 'un') => void> = {
  PID(x, family) {
    if (family === '3i') {
      // Geboortedatum eeuwjaar:maand:dag; keep the year.
      const y = x.value(1, 1);
      if (/^\d{4}$/.test(y) && y !== '0000') {
        const fake = x.f.date(
          `${y}${x.value(1, 2).padStart(2, '0')}${x.value(1, 3).padStart(2, '0')}`,
        );
        // Keep the original width: `1` stays one digit where possible.
        const fit = (v: string, part: string) =>
          v.length === 1 && part.startsWith('0') ? part.slice(1) : part;
        x.visit('birthdate', x.comp(1, 2), (v) => fit(v, fake.slice(4, 6)));
        x.visit('birthdate', x.comp(1, 3), (v) => fit(v, fake.slice(6, 8)));
      }
      surnameWithPrefix(x, [3, 1], [3, 2]);
      surnameWithPrefix(x, [3, 3], [3, 4]);
      x.visit('name', x.comp(3, 5), (v) => x.f.given(v));
      initials(x, 3, 6, x.value(3, 5) || undefined);
      x.visit('id', x.comp(4), (v) => x.f.shape('id', v));
      x.visit('bsn', x.comp(5), (v) => {
        const m = /^(\D*)(\d{8,9})$/.exec(v);
        return m ? `${m[1]}${x.f.bsn(m[2]!)}` : x.f.shape('id', v);
      });
      return;
    }
    x.visit('id', x.comp(2, 1), (v) => x.f.shape('id', v));
    surnameWithPrefix(x, [3, 2], [3, 4]);
    initials(x, 3, 3, x.value(3, 5) || undefined);
    x.visit('name', x.comp(3, 5), (v) => x.f.given(v));
    surnameWithPrefix(x, [3, 6], [3, 7]);
  },
  PAD(x) {
    address3i(x, 1);
    x.visit('phone', x.comp(2), (v) => phone(x.f, v));
  },
  ANO(x) {
    address3i(x, 1);
  },
  VPA(x) {
    x.visit('id', x.comp(1), (v) => x.f.shape('id', v));
  },
  DTM(x) {
    if (!['BTH', '329'].includes(x.value(1, 1))) return;
    x.visit('birthdate', x.comp(1, 2), (v) => x.f.date(v));
  },
  NAD(x) {
    if (x.value(1) !== 'PAT') return;
    x.visit('bsn', x.comp(2, 1), (v) =>
      isValidBsn(v) || /^\d{9}$/.test(v) ? x.f.bsn(v) : x.f.shape('id', v),
    );
    surnameWithPrefix(x, [4, 1]);
    street(x, [5, 1], [5, 2]);
    x.visit('address', x.comp(6), (v) => x.f.city(v));
    x.visit('address', x.comp(8), (v) => x.f.shape('postcode', v));
  },
  PNA(x) {
    if (x.value(1) !== 'PAT') return;
    x.visit('id', x.comp(2, 1), (v) => x.f.shape('id', v));
    for (let e = 5; e <= 9; e++) {
      const q = x.value(e, 1);
      if (q === 'NAN' || q === 'NEA') surnameWithPrefix(x, [e, 2]);
      else if (q === 'NVN') x.visit('name', x.comp(e, 2), (v) => x.f.given(v));
      else if (q === 'NVV') initials(x, e, 2);
    }
  },
  ADR(x) {
    if (x.value(1, 1) !== 'HO') return;
    street(x, [2, 2], [2, 3]);
    x.visit('address', x.comp(3), (v) => x.f.city(v));
    x.visit('address', x.comp(4), (v) => x.f.shape('postcode', v));
  },
  GIR(x) {
    for (let e = 2; e <= 6; e++) x.visit('id', x.comp(e, 1), (v) => x.f.shape('id', v));
  },
  COM(x) {
    // Phone numbers of the patient (MEDMUT group 2); other COM segments belong to organisations.
    if (x.key === 'COM:g2') x.visit('phone', x.comp(1, 1), (v) => phone(x.f, v));
  },
};

function address3i(x: Ctx, e: number) {
  street(x, [e, 1], [e, 2]);
  x.visit('address', x.comp(e, 3), (v) => x.f.shape('postbus', v));
  x.visit('address', x.comp(e, 4), (v) => x.f.city(v));
  x.visit('address', x.comp(e, 5), (v) => x.f.shape('postcode', v));
}

function street(x: Ctx, name: [number, number], number: [number, number]) {
  const original = x.value(...name);
  x.visit('address', x.comp(...name), (v) => x.f.street(v));
  x.visit('address', x.comp(...number), (v) =>
    x.f.map('houseNumber', `${original}|${v}`, () => String(1 + Math.floor(x.f.random() * 150))),
  );
}

function phone(f: Faker, v: string): string {
  // Keep an international prefix such as 0031 or +31, or the leading 0; randomise the rest.
  const m = /^(\+\d{2}|00\d{2}|0)?(.*)$/.exec(v)!;
  return (m[1] ?? '') + f.shape('phone', m[2]!);
}

/** Free-text segments that are reported but not changed. */
const FREE_TEXT = new Set(['TXT', 'VRS', 'VRG', 'OPB', 'OPM', 'OPU', 'CON', 'ADD', 'KTX', 'FTX']);

function walk(
  result: EdiParseResult,
  validation: EdiValidation,
  f: Faker,
  visit: Visit,
  freeText?: string[],
) {
  const release = result.delimiters.release;
  result.messages.forEach((m, mi) => {
    const analysis = validation.messages[mi];
    const family = analysis?.def?.family ?? (analysis?.version === '1' ? '3i' : 'un');
    m.segments.forEach((seg, si) => {
      const info = analysis?.segments[si];
      const comp = (e: number, c = 1) => seg.elements[e - 1]?.repetitions[0]?.components[c - 1];
      const ctx: Ctx = {
        seg,
        key: info?.key,
        f,
        comp,
        value: (e, c = 1) => unescapeEdi(comp(e, c)?.raw ?? '', release),
        visit,
      };
      RULES[seg.tag]?.(ctx, family);
      // In 3i, COM is the lab's general comment (free text).
      const text = FREE_TEXT.has(seg.tag) || (family === '3i' && seg.tag === 'COM');
      if (freeText && text && seg.elements.some((e) => e.raw !== ''))
        freeText.push(info?.path ?? seg.tag);
    });
  });
}

function cryptoRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}

/**
 * Signs that EDIFACT messages contain personal data, for the warning banner: a patient name,
 * birth date, address, phone number, or a BSN that passes the 11-proef (not a 9999 test number).
 */
export function detectEdiPersonalData(
  result: EdiParseResult,
  validation: EdiValidation,
): PiiKind[] {
  const found = new Set<PiiKind>();
  walk(result, validation, new Faker(() => 0.5), (kind, comp) => {
    const raw = comp?.raw ?? '';
    if (!raw) return;
    if (kind === 'id') return;
    if (kind === 'bsn') {
      const digits = raw.replace(/^\D+/, '');
      if (isValidBsn(digits) && !digits.startsWith('9999')) found.add('bsn');
      return;
    }
    found.add(kind);
  });
  return [...found];
}

export interface EdiAnonymiseResult {
  output: string;
  /** Number of values replaced. */
  replaced: number;
  /** The personal values that were found, as they were. */
  originals: string[];
  /** Paths of free-text segments that were left unchanged, for the user to check. */
  freeText: string[];
}

/**
 * Replace the patient's name, identifiers (BSN included), birth date, address and phone numbers
 * with fictitious values; the same original gets the same replacement within one run. Free text
 * is reported, not changed.
 */
export function anonymiseEdifact(
  input: string,
  result: EdiParseResult,
  validation: EdiValidation,
  random: () => number = cryptoRandom,
): EdiAnonymiseResult {
  const f = new Faker(random);
  const edits: TextEdit[] = [];
  const freeText: string[] = [];
  const d = result.delimiters;
  walk(
    result,
    validation,
    f,
    (_kind, comp, replacement) => {
      if (!comp || comp.raw === '') return;
      const value = replacement(unescapeEdi(comp.raw, d.release));
      edits.push({ start: comp.start, end: comp.end, text: escapeEdi(value, d) });
    },
    freeText,
  );
  const changed = edits.filter((e) => input.slice(e.start, e.end) !== e.text);
  return {
    output: applyEdits(input, changed),
    replaced: changed.length,
    originals: edits.map((e) => input.slice(e.start, e.end)),
    freeText,
  };
}
