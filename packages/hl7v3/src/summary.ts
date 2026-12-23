import {
  attribute,
  childElements,
  textContent,
  walkXml,
  type XmlElement,
} from '@hl7-viewer/markup';
import { formatTime, isBsn, joined, tidy, walk, type V3Node, type V3Result } from './parse.js';

export type SummaryKey =
  | 'type'
  | 'id'
  | 'time'
  | 'patient'
  | 'birthDate'
  | 'gender'
  | 'bsn'
  | 'author'
  | 'custodian'
  | 'interaction'
  | 'sender'
  | 'receiver';

export interface V3Section {
  title: string;
  path: string;
  /** Narrative of the section, to be shown as readable text. */
  text: XmlElement;
}

export interface V3Summary {
  title: string;
  items: { key: SummaryKey; value: string }[];
  sections: V3Section[];
}

/** First element with one of these names, depth-first. */
function find(el: XmlElement | undefined, ...names: string[]): XmlElement | undefined {
  if (!el) return undefined;
  for (const x of walkXml(el)) if (names.includes(x.name)) return x;
  return undefined;
}

const text = (el: XmlElement | undefined) => (el ? tidy(textContent(el)) : '');
const coded = (el: XmlElement | undefined) =>
  el ? (attribute(el, 'displayName') ?? attribute(el, 'code') ?? '') : '';
const time = (el: XmlElement | undefined) => {
  const value = el ? (attribute(el, 'value') ?? '') : '';
  return formatTime(value) ?? value;
};
const identifier = (el: XmlElement | undefined) =>
  el ? (attribute(el, 'extension') ?? attribute(el, 'root') ?? '') : '';

/** The element about the patient, in a CDA document or in a message. */
const patientOf = (el: XmlElement) => find(el, 'patientRole', 'Patient', 'patient');

export function summarise(result: V3Result): V3Summary {
  const main = result.main?.el;
  if (!main) return { title: result.root?.name ?? '', items: [], sections: [] };
  const direct = (name: string) => childElements(main, name)[0];
  const patient = patientOf(main);
  const bsn = patient && [...walkXml(patient)].find((x) => x.name === 'id' && isBsn(x));
  const author = direct('author') ?? find(main, 'authorOrPerformer', 'author');
  const organisation = find(author, 'representedOrganization', 'Organization');
  const party = (name: string) => {
    const el = direct(name);
    return joined(find(el, 'name')) || identifier(find(el, 'id'));
  };

  const values: [SummaryKey, string][] = [
    ['interaction', identifier(direct('interactionId'))],
    ['type', result.kind === 'cda' ? coded(direct('code')) : ''],
    ['id', identifier(direct('id'))],
    ['time', time(direct('effectiveTime') ?? direct('creationTime'))],
    ['sender', party('sender')],
    ['receiver', party('receiver')],
    ['patient', joined(find(patient, 'name'))],
    ['birthDate', time(find(patient, 'birthTime'))],
    ['gender', coded(find(patient, 'administrativeGenderCode'))],
    ['bsn', bsn ? identifier(bsn) : ''],
    [
      'author',
      [
        joined(find(find(author, 'assignedPerson', 'Person'), 'name')),
        joined(find(organisation, 'name')),
      ]
        .filter(Boolean)
        .join(', '),
    ],
    ['custodian', joined(find(direct('custodian'), 'name'))],
  ];

  const sections: V3Section[] = [];
  const nodes = result.main ? walk(result.main) : [];
  for (const n of nodes) {
    if (n.attribute || n.name !== 'section') continue;
    const body = childElements(n.el, 'text')[0];
    if (!body) continue;
    sections.push({
      title: text(childElements(n.el, 'title')[0]) || coded(childElements(n.el, 'code')[0]),
      path: (n.children.find((c: V3Node) => c.name === 'text' && !c.attribute) ?? n).path,
      text: body,
    });
  }
  return {
    title: text(direct('title')) || coded(direct('code')) || main.name,
    items: values.filter(([, value]) => value).map(([key, value]) => ({ key, value })),
    sections,
  };
}
