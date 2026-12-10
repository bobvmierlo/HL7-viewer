import {
  unescapeValue,
  type Component,
  type Message,
  type Repetition,
} from '@hl7-viewer/hl7v2-parser';
import { isValidBsn } from './checks.js';

/** The patient as a Dutch reader expects to see it: assembled name, BSN and address. */
export interface NlPatient {
  name?: string;
  bsn?: { value: string; valid: boolean; verified?: string };
  birthDate?: string;
  address?: string;
}

const join = (...parts: (string | undefined)[]) => parts.filter((p) => p).join(' ');

/**
 * Surname from the FN subcomponents (surname & own prefix & own surname & partner prefix &
 * partner surname), assembled per XPN-11 (table 0444: NL1 own name, NL2 partner name, NL3
 * partner name - own name, NL4 own name - partner name). Falls back to FN-1.
 */
export function assembleSurname(fn: string[], order: string): string {
  const [surname = '', ownPrefix, ownName, partnerPrefix, partnerName] = fn;
  const own = ownName ? join(ownPrefix, ownName) : '';
  const partner = partnerName ? join(partnerPrefix, partnerName) : '';
  switch (order.toUpperCase()) {
    case 'NL1':
      return own || surname;
    case 'NL2':
      return partner || surname;
    case 'NL3':
      return own && partner ? `${partner}-${own}` : surname;
    case 'NL4':
      return own && partner ? `${own}-${partner}` : surname;
    default:
      return surname || own;
  }
}

/** Display name of one XPN repetition: given name (else initials) and the assembled surname. */
export function formatNlName(rep: Repetition, decode: (raw: string) => string = (s) => s): string {
  const comp = (n: number): Component | undefined => rep.components[n - 1];
  const first = comp(1);
  const subs = first?.subcomponents.length
    ? first.subcomponents.map((s) => decode(s.raw))
    : [decode(first?.raw ?? '')];
  const surname = assembleSurname(subs, comp(11)?.raw ?? '');
  const given = decode(comp(2)?.raw ?? '') || decode(comp(3)?.raw ?? '');
  return join(decode(comp(5)?.raw ?? ''), given, surname);
}

/** `9737AA` → `9737 AA`; anything else is returned as is. */
export function formatPostcode(value: string): string {
  const m = /^(\d{4}) ?([A-Z]{2})$/i.exec(value);
  return m ? `${m[1]} ${m[2]!.toUpperCase()}` : value;
}

/** Address of one XAD repetition: street (SAD) with number and addition, postcode and city. */
export function formatNlAddress(
  rep: Repetition,
  decode: (raw: string) => string = (s) => s,
): string {
  const comp = (n: number) => rep.components[n - 1];
  const sad = comp(1)?.subcomponents.map((s) => decode(s.raw)) ?? [];
  const street = sad[0] || join(sad[1], sad[2]) || decode(comp(1)?.raw ?? '');
  const line1 = join(street, decode(comp(2)?.raw ?? ''));
  const line2 = join(formatPostcode(decode(comp(5)?.raw ?? '')), decode(comp(3)?.raw ?? ''));
  return [line1, line2].filter((l) => l).join(', ');
}

const isoDate = (v: string) =>
  /^\d{8}/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : v || undefined;

/** Patient details from the first PID of a message, or undefined when there is no PID. */
export function nlPatient(message: Message): NlPatient | undefined {
  const pid = message.segments.find((s) => s.id === 'PID');
  if (!pid) return undefined;
  const decode = (raw: string) => unescapeValue(raw, message.encoding);
  const field = (n: number) => pid.fields.find((f) => f.position === n)?.repetitions ?? [];
  const out: NlPatient = {};

  const names = field(5);
  const legal = names.find((r) => (r.components[6]?.raw ?? '').toUpperCase() === 'L') ?? names[0];
  const name = legal ? formatNlName(legal, decode) : '';
  if (name) out.name = name;

  const bsnRep = field(3).find((r) => (r.components[4]?.raw ?? '').toUpperCase() === 'NNNLD');
  const bsn = bsnRep?.components[0]?.raw ?? '';
  if (bsn) {
    out.bsn = { value: bsn, valid: isValidBsn(bsn) };
    const verified = isoDate(bsnRep?.components[6]?.raw ?? '');
    if (verified) out.bsn.verified = verified;
  }

  const birth = isoDate(field(7)[0]?.components[0]?.raw ?? '');
  if (birth) out.birthDate = birth;

  const address = field(11)[0];
  const formatted = address ? formatNlAddress(address, decode) : '';
  if (formatted) out.address = formatted;
  return out;
}
