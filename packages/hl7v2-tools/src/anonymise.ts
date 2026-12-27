import { cryptoRandom, remainingBsns } from './faker.js';
import type { Component, Message, ParseResult, Repetition } from '@hl7-viewer/hl7v2-parser';
import { applyEdits, type TextEdit } from './edit.js';
import { escapeValue } from './escape.js';
import { CITIES, fakeBsn, GIVEN_NAMES, isValidBsn, sameShape, STREETS, SURNAMES } from './fake.js';

type Kind = 'name' | 'address' | 'phone' | 'id' | 'birthdate' | 'text';

/** Fields with personal data, by segment. Positions are stable across HL7 v2 versions. */
const RULES: Record<string, Record<number, Kind>> = {
  PID: {
    2: 'id',
    3: 'id',
    4: 'id',
    5: 'name',
    6: 'name',
    7: 'birthdate',
    9: 'name',
    11: 'address',
    12: 'text',
    13: 'phone',
    14: 'phone',
    18: 'id',
    19: 'text',
    20: 'text',
    21: 'id',
    23: 'text',
    29: 'birthdate',
    40: 'phone',
  },
  PD1: { 10: 'id', 12: 'text' },
  NK1: {
    2: 'name',
    4: 'address',
    5: 'phone',
    6: 'phone',
    10: 'text',
    12: 'id',
    13: 'text',
    16: 'birthdate',
    26: 'name',
    30: 'name',
    31: 'phone',
    32: 'address',
    33: 'id',
    37: 'text',
    38: 'text',
    40: 'phone',
    41: 'phone',
  },
  GT1: {
    2: 'id',
    3: 'name',
    4: 'name',
    5: 'address',
    6: 'phone',
    7: 'phone',
    8: 'birthdate',
    12: 'text',
    16: 'name',
    17: 'address',
    18: 'phone',
    19: 'id',
    21: 'text',
    29: 'id',
    42: 'name',
    45: 'name',
    46: 'phone',
    49: 'text',
    51: 'text',
    56: 'text',
  },
  IN1: {
    10: 'id',
    11: 'text',
    16: 'name',
    18: 'birthdate',
    19: 'address',
    36: 'text',
    44: 'address',
    49: 'id',
    52: 'text',
  },
  IN2: {
    1: 'id',
    2: 'text',
    6: 'text',
    7: 'name',
    8: 'text',
    9: 'name',
    10: 'text',
    26: 'id',
    40: 'name',
    46: 'text',
    49: 'name',
    50: 'phone',
    52: 'name',
    53: 'phone',
    61: 'id',
    63: 'phone',
    64: 'phone',
    69: 'text',
    70: 'text',
  },
  MRG: { 1: 'id', 2: 'id', 3: 'id', 4: 'id', 5: 'id', 6: 'id', 7: 'name' },
  PV1: { 5: 'id', 19: 'id', 50: 'id', 54: 'id' },
  ACC: { 11: 'address' },
};

/**
 * What is not changed but may still say something about the patient, by segment. Only segments listed
 * here are known: any other segment (such as a Z-segment) is reported as a whole.
 */
const REPORTED: Record<string, readonly number[]> = {
  ...Object.fromEntries(
    'MSH SFT UAC EVN QAK PID PD1 NK1 GT1 IN1 IN2 MRG ROL RGS AIG AIL AIP AIS TXA CTI BLG'
      .split(' ')
      .map((id) => [id, []]),
  ),
  MSA: [3],
  ERR: [7, 8],
  ORC: [16],
  OBR: [13, 31],
  NTE: [3],
  PV1: [53],
  PV2: [3, 5, 6, 12],
  DG1: [3, 4],
  AL1: [3, 5],
  PR1: [3, 4],
  ACC: [3, 8, 9],
  SCH: [7],
  SPM: [14],
  TQ1: [10, 11],
};
/** Types of OBX-5 that cannot hold text. */
const NOT_TEXT = /^(NM|SN|SI|DT|TM|DTM|TS)$/;

export interface AnonymiseResult {
  output: string;
  /** Number of values replaced. */
  replaced: number;
  /** The personal values that were found, as they were. */
  originals: string[];
  /** Paths of fields and segments left unchanged that may hold personal data, for the user to check. */
  freeText: string[];
}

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
}

type Edit = (c: { start: number; end: number; raw: string } | undefined, value: string) => void;

function fakeSurname(f: Faker, original: string): readonly [string, string] {
  return f.pick(SURNAMES, Number(f.map('surname', original, (n) => String(n))));
}

function anonymiseName(rep: Repetition, f: Faker, edit: Edit) {
  const family = rep.components[0];
  if (family?.raw) {
    const subs = family.subcomponents;
    if (subs.length === 1) {
      const [prefix, name] = fakeSurname(f, family.raw);
      edit(subs[0], [prefix, name].filter(Boolean).join(' '));
    } else {
      // Dutch FN: full surname & own prefix & own surname & partner prefix & partner surname.
      const own = fakeSurname(f, subs[2]?.raw || subs[0]!.raw);
      const partner = subs[4]?.raw ? fakeSurname(f, subs[4].raw) : undefined;
      const ownText = own.filter(Boolean).join(' ');
      const full = partner ? `${partner.filter(Boolean).join(' ')}-${ownText}` : ownText;
      edit(subs[0], subs[0]!.raw.includes('-') || !partner ? full : ownText);
      edit(subs[1], own[0]);
      edit(subs[2], own[1]);
      if (partner) {
        edit(subs[3], partner[0]);
        edit(subs[4], partner[1]);
      }
    }
  }
  const given = rep.components[1];
  const givenName = given?.raw ? f.map('given', given.raw, (n) => f.pick(GIVEN_NAMES, n)) : '';
  edit(given, givenName);
  // Middle names or initials.
  const middle = rep.components[2];
  if (middle?.raw) edit(middle, `${(givenName || 'A')[0]}.`);
  // Suffix, prefix (title), degree and professional suffix say something about who it is.
  for (const i of [3, 4, 5, 13]) edit(rep.components[i], '');
}

function anonymiseAddress(rep: Repetition, f: Faker, edit: Edit) {
  const street = rep.components[0];
  if (street?.raw) {
    const key = street.raw;
    const name = f.map('street', key, (n) => f.pick(STREETS, n));
    const number = f.map('houseNumber', key, () => String(1 + Math.floor(f.random() * 150)));
    const subs = street.subcomponents;
    if (subs.length === 1) edit(subs[0], `${name} ${number}`);
    else {
      // SAD: street address & street name & house number.
      edit(subs[0], `${name} ${number}`);
      edit(subs[1], name);
      edit(subs[2], number);
    }
  }
  const city = rep.components[2];
  if (city?.raw)
    edit(
      city,
      f.map('city', city.raw, (n) => f.pick(CITIES, n)),
    );
  for (const i of [1, 4, 7, 8]) {
    // other designation (e.g. house number addition), zip, other geographic designation, county
    const c = rep.components[i];
    if (c?.raw)
      edit(
        c,
        f.map(`shape${i}`, c.raw, () => sameShape(c.raw, f.random)),
      );
  }
}

function anonymisePhone(rep: Repetition, f: Faker, edit: Edit) {
  const shaped = (c: Component | undefined) => {
    if (!c?.raw) return;
    // Keep an international prefix such as +31, randomise the rest.
    const m = /^(\+\d{2})?(.*)$/.exec(c.raw)!;
    edit(c, (m[1] ?? '') + f.map('phone', c.raw, () => sameShape(m[2]!, f.random)));
  };
  shaped(rep.components[0]);
  const email = rep.components[3];
  if (email?.raw)
    edit(
      email,
      f.map('email', email.raw, (n) => `test${n}@example.org`),
    );
  for (const i of [5, 6, 11]) shaped(rep.components[i]); // area code, local number, unformatted
}

function anonymiseId(rep: Repetition, f: Faker, edit: Edit) {
  const id = rep.components[0];
  if (!id?.raw) return;
  const type = rep.components[4]?.raw ?? '';
  const authority = rep.components[3]?.raw ?? '';
  const bsn = type === 'NNNLD' || authority.includes('NLMINBIZA') || isValidBsn(id.raw);
  edit(
    id,
    f.map(bsn ? 'bsn' : 'id', id.raw, () =>
      bsn ? fakeBsn(f.random) : sameShape(id.raw, f.random),
    ),
  );
}

function anonymiseBirthdate(rep: Repetition, f: Faker, edit: Edit) {
  const c = rep.components[0];
  const m = c ? /^(\d{4})(\d{2})?(\d{2})?(.*)$/.exec(c.raw) : null;
  if (!c || !m) return;
  // Keep the year and the precision; replace month and day, and set any time to midnight.
  const value = f.map('date', c.raw, () => {
    const month = String(1 + Math.floor(f.random() * 12)).padStart(2, '0');
    const day = String(1 + Math.floor(f.random() * 28)).padStart(2, '0');
    const time = m[4]!.replace(/\d/g, '0');
    return `${m[1]}${m[2] ? month : ''}${m[3] ? day : ''}${time}`;
  });
  edit(c, value);
}

function anonymiseText(rep: Repetition, f: Faker, edit: Edit) {
  const c = rep.components[0];
  if (c?.raw)
    edit(
      c,
      f.map('text', c.raw, () => sameShape(c.raw, f.random)),
    );
}

const HANDLERS: Record<Kind, (rep: Repetition, f: Faker, edit: Edit) => void> = {
  name: anonymiseName,
  address: anonymiseAddress,
  phone: anonymisePhone,
  id: anonymiseId,
  birthdate: anonymiseBirthdate,
  text: anonymiseText,
};

/** More than separators and the HL7 null value. */
const hasValue = (raw: string, enc: Message['encoding']) =>
  raw !== '""' &&
  [...raw].some((c) => c !== enc.component && c !== enc.repetition && c !== enc.subcomponent);

function anonymiseMessage(message: Message, f: Faker, edits: TextEdit[], freeText: string[]) {
  const enc = message.encoding;
  const edit = (c: { start: number; end: number; raw: string } | undefined, value: string) => {
    if (!c || c.raw === '' || c.raw === '""') return;
    edits.push({ start: c.start, end: c.end, text: escapeValue(value, enc) });
  };
  const counts = new Map<string, number>();
  for (const seg of message.segments) {
    const n = (counts.get(seg.id) ?? 0) + 1;
    counts.set(seg.id, n);
    const rules = Object.hasOwn(RULES, seg.id) ? RULES[seg.id] : undefined;
    if (rules) {
      for (const field of seg.fields) {
        const kind = rules[field.position];
        if (!kind) continue;
        for (const rep of field.repetitions) HANDLERS[kind](rep, f, edit);
      }
    }
    const raw = (position: number) => seg.fields.find((x) => x.position === position)?.raw ?? '';
    const name = n > 1 ? `${seg.id}[${n}]` : seg.id;
    const reported = seg.id === 'OBX' ? (NOT_TEXT.test(raw(2)) ? [] : [5]) : undefined;
    const known = Object.hasOwn(REPORTED, seg.id) ? REPORTED[seg.id] : undefined;
    const positions = reported ?? known;
    if (positions) {
      for (const p of positions) if (hasValue(raw(p), enc)) freeText.push(`${name}-${p}`);
    } else if (seg.fields.some((x) => hasValue(x.raw, enc))) freeText.push(name);
  }
}

/**
 * Replace personal data (names, identifiers incl. BSN, birth dates, addresses, phone numbers,
 * e-mail) with fictitious values. The same original value gets the same replacement within
 * one run, so links between messages remain; a new run uses new random values, so the mapping
 * cannot be reproduced. A BSN is replaced wherever it stands. Other fields that may hold personal
 * data (free text, documents, unknown segments) are reported but not changed.
 */
export function anonymise(
  input: string,
  result: ParseResult,
  random: () => number = cryptoRandom,
): AnonymiseResult {
  const f = new Faker(random);
  const edits: TextEdit[] = [];
  const freeText: string[] = [];
  for (const m of result.messages) anonymiseMessage(m, f, edits, freeText);
  edits.push(...remainingBsns(input, edits, (v) => f.map('bsn', v, () => fakeBsn(f.random))));
  const changed = edits.filter((e) => input.slice(e.start, e.end) !== e.text);
  return {
    output: applyEdits(input, changed),
    replaced: changed.length,
    originals: edits.map((e) => input.slice(e.start, e.end)),
    freeText,
  };
}
