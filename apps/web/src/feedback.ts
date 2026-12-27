import { isValidBsn, type PiiKind } from '@hl7-viewer/hl7v2-tools';

/**
 * Feedback form: what may be sent. Shared by the app, which checks before anything leaves the
 * browser, and the Worker (worker/index.ts), which checks again before storing.
 */

export const FEEDBACK_PATH = '/api/feedback';
export const MAX_MESSAGE = 4000;
export const MAX_CONTACT = 254;

export interface Feedback {
  message: string;
  /** E-mail address for a reply; empty when not given. */
  contact: string;
}

/** `message`: a piece of an HL7 or EDIFACT message; it can hold anything, so it never goes out. */
export type FindingKind = PiiKind | 'message' | 'email';
export interface Finding {
  kind: FindingKind;
  /** The text that looks like personal data, shown to the writer only. */
  text: string;
}

const EMAIL = /[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.\p{L}{2,}/gu;

/** Trimmed feedback, or undefined when it is empty, too long or not feedback at all. */
export function readFeedback(value: unknown): Feedback | undefined {
  const { message, contact } = (value ?? {}) as Record<string, unknown>;
  if (typeof message !== 'string' || typeof contact !== 'string') return undefined;
  const f = { message: message.trim(), contact: contact.trim() };
  if (!f.message || f.message.length > MAX_MESSAGE || f.contact.length > MAX_CONTACT) {
    return undefined;
  }
  if (f.contact && f.contact.replace(EMAIL, '') !== '') return undefined;
  return f;
}

// Not in the middle of a word or number.
const START = '(?<![\\p{L}\\d])';
const END = '(?![\\p{L}\\d])';
const PREFIXES = "(?:(?:van|de|der|den|ten|ter|te|het|'t|von|la|le|el|al)\\s+)*";
const NAME = `(?:\\p{Lu}\\.\\s*)*${PREFIXES}\\p{Lu}[\\p{L}'’-]+(?:\\s+${PREFIXES}\\p{Lu}[\\p{L}'’-]+)*`;
const MONTHS = '(?:jan|feb|mar|mrt|maart|apr|may|mei|jun|jul|aug|sep|oct|okt|nov|dec)\\p{L}*\\.?';
const DATE = `(?:\\d{1,2}[-/. ]\\d{1,2}[-/. ]\\d{2,4}|\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{8}|\\d{1,2}\\s+${MONTHS}\\s+\\d{2,4})`;
// After "patient": terms of the standard (Patient Class, Patient Identification, …), not a name.
const TERMS =
  '(?!(?:ID|Identif|Name|Class|Visit|Address|Account|Admin|Location|Type|Data|Death|Record|Result|Referral|Status|Demographic|Info|Master|Birth|Phone|Number|Order|Portal)\\p{L}*)';

const PATTERNS: ReadonlyArray<readonly [FindingKind, RegExp]> = [
  // PID|1||123… : a segment with at least two field separators.
  ['message', new RegExp(`${START}[A-Z][A-Z\\d]{2}\\|[^|\\n]*\\|[^\\n]*`, 'gu')],
  // Jansen&&Jansen^Jan : components of a field, but not ADT^A04.
  ['message', new RegExp(`${START}\\p{L}{4,}(?:&[^\\s^]*)?\\^[^\\n]*`, 'gu')],
  // EDIFACT: a segment with its terminator, or the start of one that is about the patient.
  ['message', new RegExp(`${START}[A-Z]{3}\\+[^'\\n]*'`, 'gu')],
  ['message', new RegExp(`${START}(?:UNB|UNH|PNA|NAD|PID|PAD|ANO|ADR|DTM)\\+[^\\n]*`, 'gu')],
  // The tool's own export to XML.
  ['message', /<[A-Z][A-Z\d]{2}\.\d+[^\n]*/g],
  // "family": "Jansen" and <family value="Jansen"/> or <family>Jansen</family> from FHIR or CDA.
  ['message', /"[A-Za-z_]\w*"\s*:\s*(?:"[^"\n]*"|[[{\d])[^\n]*/g],
  ['message', /<(?:\w+:)?[A-Za-z]\w*(?:\s+[\w:]+="[^"\n]*")+\s*\/?>[^\n]*/g],
  [
    'message',
    /<((?:\w+:)?(?:family|given|name|city|streetName|postalCode|streetAddressLine))>[^<\n]+<\//g,
  ],
  // (0010,0010) PN [Jansen^Jan]: a DICOM tag with its value, unlike a tag on its own.
  ['message', /\(?\b[\dA-Fa-f]{4},[\dA-Fa-f]{4}\)?[^\n[^]{0,200}(?:\^|\[[^\]\n]{1,200}\])[^\n]*/g],
  ['email', EMAIL],
  [
    'phone',
    /(?<![\d.+])(?!\d\d-\d\d-\d{4})(?:(?:\+|00)31[ -]?(?:\(0\)[ -]?)?|\(?0)[1-9](?:[ )-]{0,2}\d){8}(?!\d)/g,
  ],
  ['phone', /\+\d(?:[ ()-]{0,2}\d){8,13}(?!\d)/g],
  [
    'address',
    new RegExp(`${START}[1-9]\\d{3}(?: ?(?!KB|MB|GB|TB|SA|SD|SS)[A-Z]{2}|[a-z]{2})${END}`, 'gu'),
  ],
  [
    'address',
    new RegExp(
      `${START}\\p{Lu}\\p{L}*(?:straat|laan|weg|plein|gracht|kade|dijk|singel|hof|pad)\\s+\\d+`,
      'gu',
    ),
  ],
  [
    'birthdate',
    new RegExp(
      `${START}(?:geb|geboren|geboortedatum|dob|date of birth|birth ?date|born)${END}[^\\n\\d]{0,15}${DATE}`,
      'giu',
    ),
  ],
  ['birthdate', new RegExp(`(?<!\\d)${DATE}\\s+(?:geboren|born)${END}`, 'giu')],
  [
    'name',
    new RegExp(
      `${START}(?:[Dd]hr|[Hh]eer|[Mm]evr|[Mm]evrouw|[Mm]w|[Mm]eneer|Mr|Mrs|Ms|Miss)\\.?\\s+${NAME}`,
      'gu',
    ),
  ],
  [
    'name',
    new RegExp(
      `${START}[Pp]ati[eë]nte?(?:\\s+(?:heet|genaamd|named|is))?\\s*:?\\s+${TERMS}${NAME}`,
      'gu',
    ),
  ],
  ['name', new RegExp(`(?:[Nn]aam|${START}[Nn]ame)\\s*[:=]\\s*${NAME}`, 'gu')],
];

// In one piece, in groups, or digit by digit: 123456782, 123.456.782, 1 2 3 4 5 6 7 8 2.
const BSN =
  /(?<![\d.])(?:\d{9}|\d{4}[. /_-]\d{2}[. /_-]\d{3}|\d{3}([ ./_-])\d{3}\1\d{3}|\d([ /_-])\d(?:\2\d){7})(?!\d|\.\d)/g;
// Written with the year last, first (also as in HL7: 19800101, with or without a time) or in words.
const DATES = [
  /(?<!\d)(?:0?[1-9]|[12]\d|3[01])([-/.])(?:0?[1-9]|1[0-2])\1(?<year>(?:19|20)\d{2})(?!\d)/g,
  /(?<!\d)(?<year>(?:19|20)\d{2})([-/.]?)(?:0[1-9]|1[0-2])\2(?:0[1-9]|[12]\d|3[01])(?:\d{4}|\d{6})?(?!\d)/g,
  new RegExp(`(?<!\\d)\\d{1,2}\\s+${MONTHS}\\s+(?<year>(?:19|20)\\d{2})(?!\\d)`, 'giu'),
];

const PREFIX_ONLY = new RegExp(`^${PREFIXES}$`, 'iu');
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

/** Ordinary characters for look-alikes (１２３), and without invisible ones. */
const plain = (text: string) => text.normalize('NFKC').replace(/\p{Cf}/gu, '');

function findBsn(text: string): string[] {
  return [...text.matchAll(BSN)]
    .map(([match]) => match)
    .filter((match) => {
      const digits = match.replace(/\D/g, '');
      // 9999…: test numbers, as in the examples.
      return isValidBsn(digits) && !digits.startsWith('9999');
    });
}

/** The e-mail address is for a reply, so only a BSN in it is refused. */
export const findInContact = (contact: string): Finding[] =>
  findBsn(plain(contact)).map((text) => ({ kind: 'bsn', text }));

/** Personal values of the opened message (names, numbers, …) that also occur in the text. */
function findKnown(text: string, known: readonly string[]): string[] {
  return [...new Set(known.map((v) => v.trim()))].filter((v) => {
    // Too short or too common to say anything: "12", "van der".
    if (v.length < (/^\d+$/.test(v) ? 4 : 3) || PREFIX_ONLY.test(`${v} `)) return false;
    // As it is, as a name (JANSEN → Jansen) or in capitals; not "bos" for the name Bos.
    const lower = v.toLowerCase();
    const forms = [v, lower.replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase()), v.toUpperCase()];
    return new RegExp(`${START}(?:${forms.map(escapeRegExp).join('|')})${END}`).test(text);
  });
}

/**
 * What in the text looks like patient data. Deliberately strict: feedback can always be written
 * without it. A name that stands on its own is only recognised when it is in `known`, the personal
 * values of the message that is open in the app.
 */
export function findPersonalText(
  text: string,
  now: Date,
  known: readonly string[] = [],
): Finding[] {
  text = plain(text);
  const found: Finding[] = [];
  for (const [kind, pattern] of PATTERNS) {
    for (const [match] of text.matchAll(pattern)) found.push({ kind, text: match });
  }
  for (const match of findBsn(text)) found.push({ kind: 'bsn', text: match });
  for (const pattern of DATES) {
    for (const m of text.matchAll(pattern)) {
      // A recent date is more likely about the feedback itself ("since 12-12-2026").
      if (Number(m.groups!['year']) < now.getUTCFullYear() - 1) {
        found.push({ kind: 'birthdate', text: m[0] });
      }
    }
  }
  for (const value of findKnown(text, known)) found.push({ kind: 'message', text: value });
  return found.filter((f, i) => found.findIndex((g) => g.text === f.text) === i);
}

export type SendResult = 'sent' | 'personal' | 'full' | 'failed';

/** Send feedback that passed the check. Only on the user's own click, and only these two texts. */
export async function sendFeedback(feedback: Feedback): Promise<SendResult> {
  try {
    // eslint-disable-next-line no-restricted-globals -- sent by the user, see above
    const res = await fetch(FEEDBACK_PATH, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feedback),
    });
    if (res.status === 204) return 'sent';
    if (res.status === 422) return 'personal';
    return res.status === 429 ? 'full' : 'failed';
  } catch {
    return 'failed';
  }
}
