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
import { attribute, escapeXml } from '@hl7-viewer/markup';
import { isBsn, tidy, type V3Node, type V3Result } from './parse.js';

/** Elements that are about the patient or a relative; staff is in `assigned…` elements. */
const PERSONS = new Set([
  'recordTarget',
  'patientRole',
  'patient',
  'Patient',
  'patientPerson',
  'Person',
  'identifiedPerson',
  'relatedSubject',
  'relatedEntity',
  'associatedEntity',
  'guardian',
]);
const NOT_PERSONAL =
  /^(assigned|represented|providerOrganization|scopingOrganization|author|performer|custodian)/;

/** The replacement is only worked out when it is used: recognising alone needs none. */
type Visit = (kind: PiiKind | 'id', node: V3Node, replacement: () => string) => void;

/** Search terms of a patient query, e.g. `livingSubjectName/value`: which kind of value it is. */
const QUERY = /^(?:livingSubject|patient)(Name|BirthTime|Id|ID|Address|Telecom)$/;
const QUERY_KIND: Record<string, string> = {
  Name: 'name',
  BirthTime: 'birthTime',
  Id: 'id',
  ID: 'id',
  Address: 'addr',
  Telecom: 'telecom',
};

const attr = (n: V3Node, name: string) =>
  n.children.find((c) => c.attribute && c.name === name && c.value);

function visitPersonal(root: V3Node, f: Faker, visit: Visit, freeText?: string[]) {
  const set = (kind: PiiKind | 'id', node: V3Node | undefined, make: (v: string) => string) => {
    const value = node?.value;
    if (node && value?.trim()) visit(kind, node, () => make(tidy(value)));
  };

  const name = (n: V3Node) => {
    const parts = n.children.filter((c) => !c.attribute);
    const prefix = parts.find(
      (c) => c.name === 'prefix' && !/AC|NB/.test(attribute(c.el, 'qualifier') ?? ''),
    );
    for (const p of parts) {
      if (p.name === 'family') {
        set('name', p, (v) => {
          const fake = f.surname(v);
          return prefix ? fake[1] : fake.filter(Boolean).join(' ');
        });
      } else if (p.name === 'suffix' || (p.name === 'prefix' && p !== prefix)) {
        set('name', p, (v) => f.shape('title', v));
      } else if (p.name === 'given') {
        set('name', p, (v) =>
          /^(\p{Lu}\.?)+$/u.test(v)
            ? f.shape('initials', v)
            : v.replace(/\S+/g, (word) => f.given(word)),
        );
      }
    }
    const family = parts.find((p) => p.name === 'family');
    if (prefix && family) set('name', prefix, () => f.surname(tidy(family.value ?? ''))[0]);
    // The whole name as text: the last word is the surname.
    set('name', n, (v) => {
      const words = v.split(' ');
      const surname = f.surname(words.at(-1)!).filter(Boolean).join(' ');
      return words.length > 1 ? `${f.given(words[0]!)} ${surname}` : surname;
    });
  };

  const address = (n: V3Node) => {
    const street = n.children.find((c) => c.name === 'streetName')?.value ?? '';
    const number = (of: string, v: string) =>
      f.map('houseNumber', `${of}|${v}`, () => String(1 + Math.floor(f.random() * 150)));
    const line = (v: string) => {
      const parts = splitStreet(v);
      return parts ? `${f.street(parts[0])} ${number(...parts)}` : f.street(v);
    };
    for (const p of n.children) {
      if (p.attribute || p.name === 'country' || p.name === 'useablePeriod') continue;
      if (p.name === 'streetName') set('address', p, (v) => f.street(v));
      else if (p.name === 'streetAddressLine') set('address', p, line);
      else if (p.name === 'houseNumber') set('address', p, (v) => number(tidy(street), v));
      else if (p.name === 'city') set('address', p, (v) => f.city(v));
      else set('address', p, (v) => f.shape(p.name, v));
    }
    set('address', n, (v) => f.shape('address', v));
  };

  const go = (n: V3Node, person: boolean, as = n.name) => {
    if (n.attribute) return;
    // A participant can also be a care provider (class PROV).
    const provider = attribute(n.el, 'classCode') === 'PROV';
    if (PERSONS.has(n.name)) person = !provider;
    else if (NOT_PERSONAL.test(n.name)) person = false;
    const extension = attr(n, 'extension');
    if (isBsn(n.el)) return set('bsn', extension, (v) => f.bsn(v));
    if (person) {
      if (as === 'id') return set('id', extension, (v) => f.shape('id', v));
      if (as === 'name') return name(n);
      if (as === 'addr') return address(n);
      if (as === 'birthTime') return set('birthdate', attr(n, 'value'), (v) => f.date(v));
      if (as === 'telecom') {
        return set('phone', attr(n, 'value'), (v) => {
          const [, scheme = '', rest = ''] = /^(\w+:)?(.*)$/.exec(v)!;
          return rest.includes('@')
            ? f.map('email', v, (i) => `${scheme}persoon${i}@example.org`)
            : scheme + f.phone(rest);
        });
      }
    }
    const query = QUERY_KIND[QUERY.exec(n.name)?.[1] ?? ''];
    if (query) {
      for (const c of n.children) if (c.name === 'value') go(c, true, query);
      return;
    }
    // The title of the document itself, and results in words or as a file, can name the patient.
    const loose =
      (n.name === 'title' && n.path.split('/').at(-2) === 'ClinicalDocument') ||
      (n.name === 'value' && !!n.value?.trim());
    if (loose) return void freeText?.push(n.path);
    if (n.name === 'text' || n.name === 'originalText') {
      if (n.el.children.length) freeText?.push(n.path);
      return;
    }
    for (const c of n.children) go(c, person);
  };
  go(root, false);
}

export function detectV3PersonalData(result: V3Result): PiiKind[] {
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

/** Replace the personal data of the patient by fictitious values; readable text stays as it is. */
export function anonymiseV3(
  input: string,
  result: V3Result,
  random: () => number = cryptoRandom,
): { output: string; replaced: number; originals: string[]; freeText: string[] } {
  const edits: TextEdit[] = [];
  const originals: string[] = [];
  const freeText: string[] = [];
  const f = new Faker(random);
  if (result.root) {
    visitPersonal(
      result.root,
      f,
      (_kind, node, replacement) => {
        const original = tidy(node.value!);
        const value = replacement();
        originals.push(original);
        if (value === original) return;
        edits.push({ start: node.valueStart!, end: node.valueEnd!, text: escapeXml(value) });
      },
      freeText,
    );
  }
  const rest = remainingBsns(input, edits, (v) => f.bsn(v));
  edits.push(...rest);
  originals.push(...rest.map((e) => input.slice(e.start, e.end)));
  return { output: applyEdits(input, edits), replaced: edits.length, originals, freeText };
}
