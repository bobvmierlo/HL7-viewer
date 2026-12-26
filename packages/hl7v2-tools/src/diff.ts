import {
  formatPath,
  unescapeValue,
  type Message,
  type ParseResult,
  type Segment,
} from '@hl7-viewer/hl7v2-parser';

export type DiffKind = 'changed' | 'added' | 'removed';

export interface DiffRow {
  kind: DiffKind;
  /** Path in message A (or B for added values), e.g. `PID-5.1`, `OBX[2]-5`. */
  path: string;
  segment: string;
  field?: number;
  /** Decoded values. */
  a?: string;
  b?: string;
}

export interface CompareOptions {
  /** Fields to leave out, e.g. MSH-7 and MSH-10, or every date/time field. */
  ignoreField?: (segment: string, field: number) => boolean;
}

export interface MessageDiff {
  rows: DiffRow[];
  /** Number of leaf values compared. */
  compared: number;
}

interface Leaf {
  field: number;
  repetition: number;
  component: number;
  subcomponent: number;
  raw: string;
}

const key = (l: Leaf) => `${l.field}[${l.repetition}].${l.component}.${l.subcomponent}`;

function leaves(seg: Segment, ignore: CompareOptions['ignoreField']): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  for (const f of seg.fields) {
    if (ignore?.(seg.id, f.position)) continue;
    const literal = seg.id === 'MSH' && f.position <= 2;
    f.repetitions.forEach((r, ri) => {
      if (literal) {
        out.set(`${f.position}[1].1.1`, {
          field: f.position,
          repetition: 1,
          component: 1,
          subcomponent: 1,
          raw: r.raw,
        });
        return;
      }
      r.components.forEach((c, ci) =>
        c.subcomponents.forEach((s, si) => {
          if (s.raw === '') return;
          const leaf = {
            field: f.position,
            repetition: ri + 1,
            component: ci + 1,
            subcomponent: si + 1,
            raw: s.raw,
          };
          out.set(key(leaf), leaf);
        }),
      );
    });
  }
  return out;
}

/** The field that says what a repeated segment is about, e.g. the test code in OBX-3. */
const KEY_FIELD: Record<string, number> = {
  AL1: 3,
  DG1: 3,
  FT1: 7,
  GT1: 3,
  IN1: 3,
  NK1: 2,
  OBR: 4,
  OBX: 3,
  ORC: 2,
  PR1: 3,
  RXA: 5,
  RXC: 2,
  RXE: 2,
  RXO: 1,
  SPM: 4,
  ZCO: 2,
};

/** Fields that only number the segments: no sign that two segments are the same. */
const SEQUENCE_FIELDS: Record<string, number[]> = { OBX: [1, 4] };

interface Aligned {
  id: string;
  key: string;
  /** Leaf values by position, without the sequence numbers. */
  values: Map<string, string>;
}

function describe(seg: Segment, ignore: CompareOptions['ignoreField']): Aligned {
  const skip = SEQUENCE_FIELDS[seg.id] ?? [1];
  const values = new Map<string, string>();
  for (const [k, l] of leaves(seg, ignore)) if (!skip.includes(l.field)) values.set(k, l.raw);
  const keyField = KEY_FIELD[seg.id];
  const field = keyField ? seg.fields.find((f) => f.position === keyField) : undefined;
  return { id: seg.id, key: field?.repetitions[0]?.components[0]?.raw ?? '', values };
}

/** Share of the values that are the same, 0 to 1. */
function similarity(a: Aligned, b: Aligned): number {
  let same = 0;
  for (const [k, v] of a.values) if (b.values.get(k) === v) same++;
  const total = a.values.size + b.values.size - same;
  return total === 0 ? 1 : same / total;
}

/** Above this many combinations, long messages are aligned on their keys only. */
const MAX_SIMILARITY = 1_000_000;

/**
 * Pairs of indexes that line up, in order. Segments with the same id are paired on what they are
 * about and how much they have in common, so one missing result does not shift all the others.
 */
function alignSegments(
  a: Segment[],
  b: Segment[],
  ignore: CompareOptions['ignoreField'],
): Array<[number | null, number | null]> {
  const n = a.length;
  const m = b.length;
  const da = a.map((s) => describe(s, ignore));
  const db = b.map((s) => describe(s, ignore));
  const count = (list: Aligned[]) => {
    const c = new Map<string, number>();
    for (const s of list) c.set(s.id, (c.get(s.id) ?? 0) + 1);
    return c;
  };
  const countA = count(da);
  const countB = count(db);
  const compareValues = n * m <= MAX_SIMILARITY;

  /** How well two segments fit together; 0 = do not pair. Whole numbers, so sums are exact. */
  const score = (x: Aligned, y: Aligned): number => {
    if (x.id !== y.id) return 0;
    const same = compareValues ? Math.round(similarity(x, y) * 1000) : 0;
    if (!x.key || !y.key) return 1000 + same;
    if (x.key === y.key) return 2000 + same;
    // Another code: the same segment only if most of it is equal, or if there is no other.
    const only = countA.get(x.id) === 1 && countB.get(x.id) === 1;
    return only || same >= 500 ? 500 + Math.floor(same / 2) : 0;
  };

  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const s = score(da[i]!, db[j]!);
      const skip = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      dp[i]![j] = s > 0 ? Math.max(skip, dp[i + 1]![j + 1]! + s) : skip;
    }
  }
  const pairs: Array<[number | null, number | null]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const s = score(da[i]!, db[j]!);
    if (s > 0 && dp[i]![j] === dp[i + 1]![j + 1]! + s) pairs.push([i++, j++]);
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) pairs.push([i++, null]);
    else pairs.push([null, j++]);
  }
  while (i < n) pairs.push([i++, null]);
  while (j < m) pairs.push([null, j++]);
  return pairs;
}

const occurrence = (path: string) => Number(/\[(\d+)\]/.exec(path)?.[1] ?? 1);

/** The text of a segment, rebuilt from its fields. */
function segmentText(seg: Segment, fieldSeparator: string): string {
  if (seg.fields[0]?.position === 1 && seg.fields[0].raw === fieldSeparator) {
    // MSH, FHS, BHS: MSH-1 is the separator itself.
    return (
      seg.id +
      fieldSeparator +
      seg.fields
        .slice(1)
        .map((f) => f.raw)
        .join(fieldSeparator)
    );
  }
  return [seg.id, ...seg.fields.map((f) => f.raw)].join(fieldSeparator);
}

function occurrencePaths(segments: Segment[]): string[] {
  const counts = new Map<string, number>();
  return segments.map((s) => {
    const n = (counts.get(s.id) ?? 0) + 1;
    counts.set(s.id, n);
    return n > 1 ? `${s.id}[${n}]` : s.id;
  });
}

/**
 * Compare two messages field by field, down to subcomponents. Segments are aligned on id
 * and content, so an inserted segment shows as one added segment instead of shifting the rest.
 */
export function compareMessages(a: Message, b: Message, options: CompareOptions = {}): MessageDiff {
  const rows: DiffRow[] = [];
  let compared = 0;
  const pathsA = occurrencePaths(a.segments);
  const pathsB = occurrencePaths(b.segments);

  for (const [ia, ib] of alignSegments(a.segments, b.segments, options.ignoreField)) {
    const sa = ia === null ? undefined : a.segments[ia];
    const sb = ib === null ? undefined : b.segments[ib];
    const seg = (sa ?? sb)!;
    const segPath = ia !== null ? pathsA[ia]! : pathsB[ib!]!;
    const segmentIndex = occurrence(segPath);
    if (!sa || !sb) {
      rows.push({
        kind: sa ? 'removed' : 'added',
        path: segPath,
        segment: seg.id,
        ...(sa ? { a: segmentText(sa, a.encoding.field) } : {}),
        ...(sb ? { b: segmentText(sb, b.encoding.field) } : {}),
      });
      continue;
    }
    const la = leaves(sa, options.ignoreField);
    const lb = leaves(sb, options.ignoreField);
    // Show component/subcomponent numbers only where either side has more than one.
    const comps = new Map<string, number>();
    const subs = new Map<string, number>();
    for (const l of [...la.values(), ...lb.values()]) {
      const fr = `${l.field}[${l.repetition}]`;
      comps.set(fr, Math.max(comps.get(fr) ?? 0, l.component));
      const frc = `${fr}.${l.component}`;
      subs.set(frc, Math.max(subs.get(frc) ?? 0, l.subcomponent));
    }
    const reps = new Map<number, number>();
    for (const l of [...la.values(), ...lb.values()])
      reps.set(l.field, Math.max(reps.get(l.field) ?? 0, l.repetition));

    const shift = occurrence(pathsA[ia!]!) - occurrence(pathsB[ib!]!);
    const keys = [...new Set([...la.keys(), ...lb.keys()])].sort((x, y) => {
      const px = x.split(/[[\].]+/).map(Number);
      const py = y.split(/[[\].]+/).map(Number);
      for (let k = 0; k < px.length; k++) if (px[k] !== py[k]) return px[k]! - py[k]!;
      return 0;
    });
    for (const k of keys) {
      compared++;
      const va = la.get(k);
      const vb = lb.get(k);
      if (va && vb && va.raw === vb.raw) continue;
      // A set ID that only moved along with an added or removed segment is not a difference.
      if (shift !== 0 && k === '1[1].1.1' && Number(va?.raw) - Number(vb?.raw) === shift) continue;
      const l = (va ?? vb)!;
      const fr = `${l.field}[${l.repetition}]`;
      const showComponent = (comps.get(fr) ?? 1) > 1;
      const showSub = (subs.get(`${fr}.${l.component}`) ?? 1) > 1;
      const path = formatPath({
        segment: seg.id,
        segmentIndex,
        field: l.field,
        repetition: l.repetition,
        showRepetition: (reps.get(l.field) ?? 1) > 1,
        ...(showComponent || showSub ? { component: l.component } : {}),
        ...(showSub ? { subcomponent: l.subcomponent } : {}),
      });
      rows.push({
        kind: va && vb ? 'changed' : va ? 'removed' : 'added',
        path,
        segment: seg.id,
        field: l.field,
        ...(va ? { a: unescapeValue(va.raw, a.encoding) } : {}),
        ...(vb ? { b: unescapeValue(vb.raw, b.encoding) } : {}),
      });
    }
  }
  return { rows, compared };
}

export interface InputDiff {
  /** One entry per message pair (by position); missing messages compare against nothing. */
  messages: Array<{ index: number; diff: MessageDiff | null; onlyIn?: 'a' | 'b' }>;
}

/** Compare two inputs message by message (first with first, second with second, …). */
export function compareInputs(
  a: ParseResult,
  b: ParseResult,
  options: CompareOptions = {},
): InputDiff {
  const n = Math.max(a.messages.length, b.messages.length);
  const messages: InputDiff['messages'] = [];
  for (let i = 0; i < n; i++) {
    const ma = a.messages[i];
    const mb = b.messages[i];
    if (ma && mb) messages.push({ index: i, diff: compareMessages(ma, mb, options) });
    else messages.push({ index: i, diff: null, onlyIn: ma ? 'a' : 'b' });
  }
  return { messages };
}
