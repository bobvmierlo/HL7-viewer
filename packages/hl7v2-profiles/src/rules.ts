import type { Diagnostic } from '@hl7-viewer/core';
import {
  formatPath,
  getValue,
  type Message,
  type Repetition,
  type Segment,
  type Span,
} from '@hl7-viewer/hl7v2-parser';
import { DIGITS, hasDigits, isValidBsn, isValidPostcode } from './checks.js';
import type { Localized, Profile, Rule } from './types.js';

/** Value and span of component path `4.1` in a repetition. */
function pick(rep: Repetition, path: string): { value: string; span: Span } | undefined {
  const [c, s] = path.split('.').map(Number);
  const comp = rep.components[(c ?? 1) - 1];
  if (!comp) return undefined;
  if (s === undefined) return { value: comp.raw, span: comp };
  const sub = comp.subcomponents[s - 1];
  return sub ? { value: sub.raw, span: sub } : undefined;
}

/** Value of a component path, also when the component has no subcomponent separators. */
function pickValue(rep: Repetition, path: string): string {
  const [c, s] = path.split('.').map(Number);
  const comp = rep.components[(c ?? 1) - 1];
  if (!comp) return '';
  if (s === undefined) return comp.raw;
  return comp.subcomponents[s - 1]?.raw ?? (s === 1 ? comp.raw : '');
}

/** Whether `SEG-n[.c]` (same segment, else its first occurrence) has one of the values. */
function conditionHolds(
  message: Message,
  seg: Segment,
  cond: { field: string; component?: string; in: string[] },
): boolean {
  const m = /^([A-Z][A-Z0-9]{2})-(\d+)$/.exec(cond.field);
  if (!m) return false;
  const source = seg.id === m[1] ? seg : message.segments.find((s) => s.id === m[1]);
  const rep = source?.fields.find((f) => f.position === Number(m[2]))?.repetitions[0];
  const value = rep ? pickValue(rep, cond.component ?? '1') : '';
  return cond.in.map((v) => v.toUpperCase()).includes(value.toUpperCase());
}

function valueOk(rule: Rule, value: string): boolean {
  switch (rule.check) {
    case 'bsn':
      return isValidBsn(value);
    case 'agb':
    case 'uzovi':
      return hasDigits(value, DIGITS[rule.check]);
    case 'postcode':
      return isValidPostcode(value);
    case 'pattern':
      // Codes are short; a very long value cannot be one, and could take long to check.
      return value.length <= 1000 && new RegExp(`^(?:${rule.pattern ?? ''})$`).test(value);
    case 'oneOf':
      return (rule.values ?? []).includes(value);
    case 'present':
      return true;
  }
}

function text(message: Localized, value: string): Record<string, string> {
  const all = typeof message === 'string' ? { en: message } : message;
  return Object.fromEntries(
    Object.entries(all).map(([lang, t]) => [lang, t.replaceAll('{value}', value)]),
  );
}

/** Run the rules of the profiles on one message. */
export function checkRules(
  message: Message,
  profiles: Profile[],
  version: string,
  messageIndex?: number,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const type = getValue(message, 'MSH', 9, 1);
  const counts = new Map<string, number>();
  const occurrence = message.segments.map((s) => {
    const n = (counts.get(s.id) ?? 0) + 1;
    counts.set(s.id, n);
    return n;
  });

  for (const profile of profiles) {
    if (profile.versions && !profile.versions.includes(version)) continue;
    for (const rule of profile.rules ?? []) {
      if (rule.messageTypes && !rule.messageTypes.includes(type)) continue;
      const m = /^([A-Z][A-Z0-9]{2})-(\d+)$/.exec(rule.field);
      if (!m) continue;
      const segId = m[1]!;
      const position = Number(m[2]);
      const emit = (span: Span | undefined, path: string, value: string) => {
        const text_ = text(rule.message, value);
        out.push({
          severity: rule.severity,
          code: rule.id,
          message: text_['en'] ?? Object.values(text_)[0] ?? rule.id,
          text: text_,
          source: profile.id,
          path,
          ...(span ? { start: span.start, end: span.end } : {}),
          ...(messageIndex !== undefined ? { messageIndex } : {}),
        });
      };

      message.segments.forEach((seg, si) => {
        if (seg.id !== segId) return;
        const field = seg.fields.find((f) => f.position === position);
        const base = { segment: segId, segmentIndex: occurrence[si]!, field: position };
        if (rule.if && !conditionHolds(message, seg, rule.if)) return;
        let reps = field?.repetitions.filter((r) => r.raw !== '') ?? [];
        if (rule.repetition) {
          const only = field?.repetitions[rule.repetition - 1];
          reps = only && only.raw !== '' ? [only] : [];
        }
        const wanted = rule.when?.in.map((v) => v.toUpperCase());
        const matching = wanted
          ? reps.filter((r) => wanted.includes(pickValue(r, rule.when!.component).toUpperCase()))
          : reps;

        if (rule.check === 'present') {
          if (matching.length === 0) emit(field ?? seg, formatPath(base), '');
          return;
        }
        const showRepetition = (field?.repetitions.length ?? 0) > 1;
        for (const rep of matching) {
          const target = pick(rep, rule.component ?? '1');
          const value = target?.value ?? '';
          if (value === '' || value === '""' || valueOk(rule, value)) continue;
          const repetition = field!.repetitions.indexOf(rep) + 1;
          const [c, s] = (rule.component ?? '1').split('.').map(Number);
          const path = formatPath({
            ...base,
            repetition,
            showRepetition,
            ...(field && rep.components.length > 1 ? { component: c } : {}),
            ...(s !== undefined ? { subcomponent: s } : {}),
          });
          emit(target?.span ?? rep, path, value);
        }
      });
    }
  }
  return out;
}
