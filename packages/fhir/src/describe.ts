import { child, childValue, type FhirNode } from './parse.js';

const all = (n: FhirNode | undefined, name: string) =>
  n?.children.filter((c) => c.name === name) ?? [];

export function humanName(n: FhirNode | undefined): string {
  if (!n) return '';
  return (
    childValue(n, 'text') ||
    [...all(n, 'given').map((g) => g.value), childValue(n, 'family')].filter(Boolean).join(' ')
  );
}

export function concept(n: FhirNode | undefined): string {
  if (!n) return '';
  const coding = n.type === 'Coding' ? n : child(n, 'coding');
  return childValue(n, 'text') || childValue(coding, 'display') || childValue(coding, 'code');
}

export function address(n: FhirNode | undefined): string {
  if (!n) return '';
  const place = [childValue(n, 'postalCode'), childValue(n, 'city')].filter(Boolean).join(' ');
  const lines = [...all(n, 'line').map((l) => l.value), place].filter(Boolean);
  return childValue(n, 'text') || lines.join(', ');
}

function quantity(n: FhirNode): string {
  const unit = childValue(n, 'unit') || childValue(n, 'code');
  return [childValue(n, 'comparator') + childValue(n, 'value'), unit].filter(Boolean).join(' ');
}

/** Short text for an element of one of the common datatypes, shown next to it in the tree. */
export function describeElement(n: FhirNode): string {
  switch (n.type) {
    case 'HumanName':
      return humanName(n);
    case 'CodeableConcept':
    case 'Coding':
      return concept(n);
    case 'Address':
      return address(n);
    case 'Identifier':
    case 'ContactPoint':
      return childValue(n, 'value');
    case 'Quantity':
    case 'SimpleQuantity':
    case 'Age':
    case 'Duration':
      return quantity(n);
    case 'Reference':
      return childValue(n, 'display') || childValue(n, 'reference');
    case 'Period':
      return `${childValue(n, 'start')} – ${childValue(n, 'end')}`;
    case 'Extension':
      return childValue(n, 'url').split('/').pop() ?? '';
    default:
      return '';
  }
}

const DATES = [
  'effectiveDateTime',
  'issued',
  'authoredOn',
  'occurrenceDateTime',
  'recordedDate',
  'date',
  'birthDate',
  'timestamp',
  'started',
  'start',
];

/** What a resource is about, in one line: a person's name, a code with its value, a title. */
export function describeResource(n: FhirNode): string {
  const names = all(n, 'name');
  const name = names[0]?.type === 'HumanName' ? humanName(names[0]) : names[0]?.value;
  const medication = n.children.find((c) => c.name.startsWith('medication'));
  const title =
    name ||
    childValue(n, 'title') ||
    concept(child(n, 'code')) ||
    (medication ? describeElement(medication) : '') ||
    concept(child(n, 'type')) ||
    concept(child(n, 'class')) ||
    childValue(n, 'description');
  const valueNode = n.children.find((c) => c.def?.name === 'value[x]');
  const value = valueNode ? (valueNode.value ?? describeElement(valueNode)) : '';
  const date = DATES.map((d) => childValue(n, d)).find(Boolean);
  return [[title, value].filter(Boolean).join(': '), date?.slice(0, 10)]
    .filter(Boolean)
    .join(' · ');
}
