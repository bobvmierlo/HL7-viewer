import { describe, expect, it } from 'vitest';
import { findInContact, findPersonalText, readFeedback } from './feedback';
import en from './locales/en.json';
import nl from './locales/nl.json';

const now = new Date('2026-12-23T10:00:00Z');
const kinds = (text: string, known?: string[]) => [
  ...new Set(findPersonalText(text, now, known).map((f) => f.kind)),
];

describe('findPersonalText', () => {
  it.each([
    ['message', 'Dit gaat fout: PID|1||42^^^ZKH||Test'],
    ['message', 'MSH|^~\\&|HIS|ZKH'],
    ['message', 'In PID-5 staat Jansen&&Jansen^Jan'],
    ['message', 'JANSEN^JAN wordt niet getoond'],
    ['message', "NAD+PAT+42'"],
    ['message', 'PNA+PAT+42'],
    ['message', '<PID.5><FN.1>x</FN.1></PID.5>'],
    ['message', 'Hier: "family": "Testpersoon"'],
    ['message', '"birthDate" : "x", "id": "y"'],
    ['message', '<family value="Testpersoon"/> klopt niet'],
    ['message', '<family>Testpersoon</family>'],
    ['message', '(0010,0010) PN [Testpersoon^Uniek]'],
    ['bsn', 'nummer 123456782 is fout'],
    ['bsn', 'nummer 1234.56.782 is fout'],
    ['bsn', 'nummer 123 456 782.'],
    ['birthdate', 'De datum 31-01-1980 klopt niet'],
    ['birthdate', 'De datum 1980-01-31 klopt niet'],
    ['birthdate', 'De datum 19800131 klopt niet'],
    ['birthdate', 'De datum 198001311200 klopt niet'],
    ['birthdate', 'Op 3 maart 1980'],
    ['birthdate', 'geb. 12-12-2026'],
    ['birthdate', 'born on 1/2/80'],
    ['phone', 'Bel 06-12345678'],
    ['phone', 'Bel (0492) 59 55 55'],
    ['phone', 'Bel +31 (0)6 1234 5678'],
    ['phone', 'Call +44 20 7946 0958'],
    ['email', 'Mail naar jan@example.org'],
    ['address', 'Woont op 5707 HA'],
    ['address', 'Woont op Dorpsstraat 12'],
    ['name', 'Het bericht van mevrouw de Vries'],
    ['name', 'Dhr. J. van der Meer kwam binnen'],
    ['name', 'Bij patiënt Jan Jansen gaat het mis'],
    ['name', 'Achternaam: Jansen'],
    ['name', 'Patient name: John Smith'],
  ] as const)('finds %s in "%s"', (kind, text) => {
    expect(kinds(text)).toContain(kind);
  });

  it.each([
    'Mooie tool! Kan er ook FHIR bij? Bedankt alvast.',
    'Bij ADT^A04 (v2.5.1) toont PID-5.1.2 en OBX[3]-5[1].2 geen naam.',
    'Het segment Patient Identification en het veld Patient Class (PV1-2) missen uitleg.',
    'De patiënt wordt niet getoond en de naam: klopt niet.',
    'Sinds 12-12-2026 10:00 werkt versie 0.10.1 niet meer; op 01-01-2026 10:15 nog wel.',
    'OID 2.16.840.1.113883.2.4.6.3 wordt niet herkend, tabel 0203 ook niet.',
    'Het bestand is 2048 KB en telt 1500 berichten.',
    'Testnummer 999999990 geeft een melding.',
    'ADT|ORM als filter, 100% goed & snel + gratis',
    'Tag (0010,0010) toont geen naam, en Patient.name in FHIR ook niet',
    'Bij <family> en "birthDate" ontbreekt uitleg',
    'The patient list is empty when I open the message in Firefox 140.',
  ])('allows "%s"', (text) => {
    expect(findPersonalText(text, now)).toEqual([]);
  });

  it('finds values of the opened message', () => {
    const known = ['JANSEN', 'van der', 'Bos', '12', '4711', 'de'];
    expect(findPersonalText('Jansen ontbreekt', now, known)).toEqual([
      { kind: 'message', text: 'JANSEN' },
    ]);
    expect(kinds('nummer 4711', known)).toEqual(['message']);
    expect(kinds('Van der 12 velden in het bos gaat de helft mis', known)).toEqual([]);
    expect(kinds('nummer 14711', known)).toEqual([]);
  });
});

it('reads only complete feedback', () => {
  expect(readFeedback({ message: ' Hoi ', contact: ' a@b.nl ' })).toEqual({
    message: 'Hoi',
    contact: 'a@b.nl',
  });
  expect(readFeedback({ message: 'Hoi', contact: '' })).toBeDefined();
  expect(readFeedback({ message: ' ', contact: '' })).toBeUndefined();
  expect(readFeedback({ message: 'x'.repeat(4001), contact: '' })).toBeUndefined();
  expect(readFeedback({ message: 'Hoi', contact: 'bel mij a@b.nl' })).toBeUndefined();
  expect(readFeedback({ message: 'Hoi' })).toBeUndefined();
  expect(readFeedback(null)).toBeUndefined();
});

it('has the same texts in both languages', () => {
  for (const key of ['feedback', 'about'] as const) {
    expect(Object.keys(en[key])).toEqual(Object.keys(nl[key]));
  }
});

describe('evasive spellings', () => {
  it.each([
    '123/456/782',
    '123_456_782',
    '1 2 3 4 5 6 7 8 2',
    '１２３４５６７８２',
    '1234\u200b56782',
  ])('recognises a BSN written as %s', (text) => {
    expect(kinds(`Patiënt ${text} klopt niet`)).toContain('bsn');
  });

  it('refuses a BSN in the address for a reply, not the address itself', () => {
    expect(findInContact('123456782@example.org')).toHaveLength(1);
    expect(findInContact('piet@example.org')).toEqual([]);
  });

  it('stays fast on a text made to slow it down', () => {
    const start = performance.now();
    findPersonalText('(0010,0010)['.repeat(340), now);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
