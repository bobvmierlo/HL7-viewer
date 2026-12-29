import {
  applyEdits,
  cryptoRandom,
  Faker,
  isValidBsn,
  remainingBsns,
  splitStreet,
  type PiiKind,
  type TextEdit,
} from '@hl7-viewer/hl7v2-tools';
import { escapeXml } from '@hl7-viewer/markup';
import {
  BSN_SYSTEMS,
  child,
  childValue,
  resolveReference,
  walk,
  type FhirNode,
  type FhirResult,
} from './parse.js';

const PERSONS = new Set(['Patient', 'RelatedPerson', 'Person']);
/** Text a person typed: reported, not changed. */
const FREE_TEXT = new Set([
  'conclusion',
  'comment',
  'description',
  'valueString',
  'patientInstruction',
]);

/** The replacement is only worked out when it is used: recognising alone needs none. */
type Visit = (kind: PiiKind | 'id', node: FhirNode, replacement: () => string) => void;

const set = (
  visit: Visit,
  kind: PiiKind | 'id',
  node: FhirNode | undefined,
  make: (v: string) => string,
) => {
  const value = node?.value;
  if (node && value) visit(kind, node, () => make(value));
};

/** Extensions inside an element by the end of their URL, e.g. the parts of a Dutch surname. */
function extension(node: FhirNode, url: string): FhirNode | undefined {
  for (const n of walk(node)) {
    if (n.type === 'Extension' && childValue(n, 'url').endsWith(url))
      return child(n, 'valueString');
  }
  return undefined;
}

const surnameOf = (family: string) => family.replace(/^(?:\p{Ll}[\p{L}'’]*\s+)+/u, '');

function given(f: Faker, original: string): string {
  // Initials keep their shape: `J.`, `A.B.`
  return /^(\p{Lu}\.?)+$/u.test(original)
    ? f.shape('initials', original)
    : original.replace(/\S+/g, (word) => f.given(word));
}

/** A name in one piece: the last word (after any prefixes) is the surname. */
function wholeName(f: Faker, text: string): string {
  const m = /^(?:(.*?\S)\s+)?((?:\p{Ll}[\p{L}'’]*\s+)*\S+)$/u.exec(text.trim());
  if (!m) return text;
  const surname = f.surname(surnameOf(m[2]!)).filter(Boolean).join(' ');
  return [m[1] && given(f, m[1]), surname].filter(Boolean).join(' ');
}

function name(n: FhirNode, f: Faker, visit: Visit) {
  const family = child(n, 'family');
  const own = family && extension(family, 'own-name');
  const surname = own?.value || surnameOf(family?.value ?? '');
  const fake = f.surname(surname);
  const full = fake.filter(Boolean).join(' ');
  if (family) {
    set(visit, 'name', family, () => full);
    set(visit, 'name', own, () => fake[1]);
    set(visit, 'name', extension(family, 'own-prefix'), () => fake[0] || '-');
    set(visit, 'name', extension(family, 'partner-name'), (v) => f.surname(v)[1]);
    set(visit, 'name', extension(family, 'partner-prefix'), (v) => f.shape('prefix', v));
  }
  const givens = n.children.filter((c) => c.name === 'given' && c.value);
  // Titles and additions say something about who it is.
  for (const p of n.children) {
    if (p.name === 'prefix' || p.name === 'suffix')
      set(visit, 'name', p, (v) => f.shape('title', v));
  }
  for (const g of givens) set(visit, 'name', g, (v) => given(f, v));
  set(visit, 'name', child(n, 'text'), (v) =>
    surname ? [...givens.map((g) => given(f, g.value!)), full].join(' ') : wholeName(f, v),
  );
}

function streetLine(f: Faker, line: string): string {
  const parts = splitStreet(line);
  if (!parts) return f.street(line);
  const [street, number] = parts;
  return `${f.street(street)} ${houseNumber(f, street, number)}`;
}
const houseNumber = (f: Faker, street: string, v: string) =>
  f.map('houseNumber', `${street}|${/^\d+/.exec(v)?.[0] ?? v}`, () =>
    String(1 + Math.floor(f.random() * 150)),
  );

function address(n: FhirNode, f: Faker, visit: Visit) {
  const lines = n.children.filter((c) => c.name === 'line');
  for (const line of lines) {
    const street = extension(line, 'ADXP-streetName');
    set(visit, 'address', line, (v) => streetLine(f, v));
    set(visit, 'address', street, (v) => f.street(v));
    set(visit, 'address', extension(line, 'ADXP-houseNumber'), (v) =>
      houseNumber(f, street?.value ?? '', v),
    );
    set(visit, 'address', extension(line, 'ADXP-buildingNumberSuffix'), (v) =>
      f.shape('suffix', v),
    );
  }
  set(visit, 'address', child(n, 'city'), (v) => f.city(v));
  set(visit, 'address', child(n, 'postalCode'), (v) => f.shape('postcode', v));
  for (const part of ['district', 'state']) {
    set(visit, 'address', child(n, part), (v) => f.shape(part, v));
  }
  set(visit, 'address', child(n, 'text'), () =>
    [
      ...lines.map((l) => streetLine(f, l.value ?? '')),
      f.shape('postcode', childValue(n, 'postalCode')),
      f.city(childValue(n, 'city')),
    ]
      .filter(Boolean)
      .join(', '),
  );
}

/** `1980-03-05T…` → another day in the same year, with the same precision. */
function date(f: Faker, v: string): string {
  const day = f.date(v.slice(0, 10).replaceAll('-', ''));
  return (
    [day.slice(0, 4), day.slice(4, 6), day.slice(6, 8)].filter(Boolean).join('-') + v.slice(10)
  );
}

/** Datatypes whose text is a label, or that are replaced or belong to staff and organisations. */
const LABELS =
  /^(Coding|CodeableConcept|Quantity|Identifier|HumanName|Address|ContactPoint|Reference|Meta)$/;

/** Values that are not changed but may say something about the patient: for the user to check. */
function mayBePersonal(n: FhirNode, person: boolean): boolean {
  if (/^(xhtml|markdown|base64Binary)$/.test(n.type) || FREE_TEXT.has(n.name)) return true;
  const parent = n.parent?.type ?? '';
  if (parent === 'Attachment') return n.name === 'title' || n.name === 'url';
  if (parent === 'Annotation') return n.name !== 'time';
  if (n.name === 'id') return false; // of a person: replaced
  // A text without a code next to it was typed by someone.
  if (parent === 'CodeableConcept') return n.name === 'text' && !child(n.parent!, 'coding');
  if (n.unknown) return true;
  // Of a person every text counts; elsewhere what a system wrote as a title or name does not.
  return n.type === 'string' && !LABELS.test(parent) && (person || n.name === 'title');
}

/** `https://server/fhir/Patient/123` → `Patient`. */
const typeInReference = (reference: string): string =>
  reference.split('/').at(-2)?.split(/\W/).at(-1) ?? '';

/** Every personal value of a patient, relative or other person, with a fictitious replacement. */
function visitPersonal(root: FhirNode, f: Faker, visit: Visit, freeText?: string[]) {
  /** Links keep working: `Patient/123` changes everywhere, also when the patient is not included. */
  const link = (v: string) =>
    v.replace(
      /\b(Patient|RelatedPerson|Person)\/([^/\s?#|]+)/,
      (_all, type: string, id: string) => `${type}/${f.shape('id', id)}`,
    );

  const go = (n: FhirNode, person: boolean) => {
    if (n.resource) person = PERSONS.has(n.type);
    if (n.resource && person && n.name !== 'contained') {
      set(visit, 'id', child(n, 'id'), (v) => f.shape('id', v));
    }
    if (n.type === 'Identifier') {
      const value = child(n, 'value');
      if (BSN_SYSTEMS.includes(childValue(n, 'system'))) set(visit, 'bsn', value, (v) => f.bsn(v));
      else if (person) set(visit, 'id', value, (v) => f.shape('id', v));
      return;
    }
    if (n.type === 'Reference') {
      const ref = child(n, 'reference');
      if (ref?.value && link(ref.value) !== ref.value) visit('id', ref, () => link(ref.value!));
      const type =
        childValue(n, 'type') ||
        (ref?.value && resolveReference(n, ref.value)?.type) ||
        typeInReference(ref?.value ?? '');
      const subject = n.name === 'subject' || n.name === 'patient' || n.name === 'beneficiary';
      if (PERSONS.has(type) || (subject && !type)) {
        set(visit, 'name', child(n, 'display'), (v) => wholeName(f, v));
      }
      const identifier = child(n, 'identifier');
      if (identifier) go(identifier, PERSONS.has(type) || subject);
      return;
    }
    if (n.name === 'fullUrl' && n.value && link(n.value) !== n.value)
      visit('id', n, () => link(n.value!));
    if (person && n.type === 'HumanName') return name(n, f, visit);
    if (person && n.type === 'Address') return address(n, f, visit);
    if (person && n.type === 'ContactPoint') {
      const mail = childValue(n, 'system') === 'email' || childValue(n, 'value').includes('@');
      return set(visit, 'phone', child(n, 'value'), (v) =>
        mail ? f.map('email', v, (i) => `persoon${i}@example.org`) : f.phone(v),
      );
    }
    if (person && n.name === 'birthDate') {
      for (const d of walk(n)) {
        if (/^date(Time)?$/.test(d.type)) set(visit, 'birthdate', d, (v) => date(f, v));
      }
      return;
    }
    if (n.name === 'subscriberId') return set(visit, 'id', n, (v) => f.shape('id', v));
    if (freeText && n.value && mayBePersonal(n, person)) {
      freeText.push(n.path);
    }
    for (const c of n.children) go(c, person);
  };
  go(root, false);
}

export function detectFhirPersonalData(result: FhirResult): PiiKind[] {
  const found = new Set<PiiKind>();
  if (result.root) {
    visitPersonal(result.root, new Faker(() => 0.5), (kind, node) => {
      if (kind === 'id') return;
      if (kind === 'bsn' && (!isValidBsn(node.value!) || node.value!.startsWith('9999'))) return;
      found.add(kind);
    });
  }
  return [...found];
}

/** A new value as it has to be written at the place of the node. */
export function encodeFhir(node: FhirNode, value: string, format: FhirResult['format']): string {
  if (format === 'xml') return node.type === 'xhtml' ? value : escapeXml(value);
  if (node.json === 'number' || node.json === 'boolean') {
    // Written without quotes; other text needs them to stay JSON.
    return /^(true|false|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?)$/.test(value)
      ? value
      : JSON.stringify(value);
  }
  return JSON.stringify(value).slice(1, -1);
}

export interface AnonymiseResult {
  output: string;
  replaced: number;
  originals: string[];
  freeText: string[];
}

/** Replace the personal data of patients and relatives by fictitious values. */
export function anonymiseFhir(
  input: string,
  result: FhirResult,
  random: () => number = cryptoRandom,
): AnonymiseResult {
  const edits: TextEdit[] = [];
  const originals: string[] = [];
  const freeText: string[] = [];
  const f = new Faker(random);
  if (result.root) {
    visitPersonal(
      result.root,
      f,
      (_kind, node, replacement) => {
        const value = replacement();
        originals.push(node.value!);
        if (value === node.value) return;
        edits.push({
          start: node.valueStart!,
          end: node.valueEnd!,
          text: encodeFhir(node, value, result.format),
        });
      },
      freeText,
    );
  }
  const rest = remainingBsns(input, edits, (v) => f.bsn(v));
  edits.push(...rest);
  originals.push(...rest.map((e) => input.slice(e.start, e.end)));
  return { output: applyEdits(input, edits), replaced: edits.length, originals, freeText };
}
