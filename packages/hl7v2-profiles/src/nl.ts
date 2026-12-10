import type { ElementDef, Optionality } from '@hl7-viewer/hl7v2-defs';
import nlTables from '../data/nl-tables.json' with { type: 'json' };
import type { Profile, Rule } from './types.js';

/** Shorthand for a field definition: name, datatype, optionality, length, repeats, table. */
function f(
  name: string,
  dt: string,
  opt: Optionality = 'O',
  len?: number,
  more: { max?: number; table?: string } = {},
): ElementDef {
  return { name, dt, opt, ...(len ? { len } : {}), ...more };
}
const REP = { max: -1 };
const OLD = ['2.1', '2.2', '2.3', '2.3.1'];

/** Vektis is written as VEKTIS, Vektis or VektisNL in practice. */
const VEKTIS = ['VEKTIS', 'VektisNL'];

/** XCN fields that carry a care provider, with an AGB code when the authority is Vektis. */
const PROVIDER_FIELDS = [
  'PD1-4',
  'PV1-7',
  'PV1-8',
  'PV1-9',
  'PV1-17',
  'ORC-12',
  'OBR-16',
  'OBR-28',
  'ROL-4',
];

const providerRules: Rule[] = PROVIDER_FIELDS.map((field) => ({
  id: 'NL-AGB-001',
  severity: 'warning',
  field,
  when: { component: '9', in: VEKTIS },
  check: 'agb',
  message: {
    nl: 'AGB-code "{value}" heeft niet het juiste formaat (8 cijfers).',
    en: 'AGB code "{value}" is not in the right format (8 digits).',
  },
}));

const postcodeRules: Rule[] = ['PID-11', 'NK1-4', 'GT1-5', 'IN1-5', 'ROL-11'].map((field) => ({
  id: 'NL-ADR-001',
  severity: 'warning',
  field,
  when: { component: '6', in: ['NL', 'NLD', ''] },
  component: '5',
  check: 'pattern',
  pattern: '[1-9][0-9]{3}[A-Z]{2}',
  message: {
    nl: 'Postcode "{value}" is geen Nederlandse postcode in de vorm 1234AB (zonder spatie).',
    en: 'Postcode "{value}" is not a Dutch postcode like 1234AB (without a space).',
  },
}));

/**
 * NL base profile: the Dutch implementation guide for HL7 v2.4 (Stichting HL7 Nederland) and
 * common Dutch practice. Applies to every version, because Dutch systems use 2.3–2.5 alike.
 */
export const NL_BASE: Profile = {
  id: 'nl-base',
  name: { nl: 'Nederland (HL7 NL v2.4-gids)', en: 'Netherlands (HL7 NL v2.4 guide)' },
  description: {
    nl: 'BSN, AGB, UZOVI, postcode, naamvolgorde, NL-tabellen en de Z-segmenten ZCO (toestemmingen) en ZDB (DBC).',
    en: 'BSN, AGB, UZOVI, postcode, name assembly order, Dutch tables and the Z-segments ZCO (consent) and ZDB (DBC).',
  },
  sources: [
    {
      title:
        'Stichting HL7 Nederland, Implementatiegids HL7 v2.4 (hoofdstuk 2, 3, 9, Appendix A, Bijlage DBC)',
      url: 'https://hl7.nl',
    },
    { title: 'Stichting HL7 Nederland, Het Burgerservicenummer in HL7 v2.4-berichten (2008)' },
    { title: 'Stichting HL7 Nederland, Implementatiegids HL7 v2.2 (ZPI, ZPV)' },
  ],
  tables: nlTables,
  elements: {
    // NL0–NL4 are three characters; 2.5+ limits the component to one.
    'XPN.11': { table: '0444', len: 3 },
  },
  segments: {
    ZCO: {
      desc: 'Consent segment NL',
      fields: [
        f('Set ID - ZCO', 'SI', 'R', 4),
        f('Consent Type', 'CWE', 'O', 250, { table: '0496' }),
        f('Consent Form ID and Version', 'ST', 'O', 40),
        f('Consent Form Number', 'EI', 'O', 180),
        f('Consent Text', 'FT', 'O', 65536, REP),
        f('Subject-specific Consent Text', 'FT', 'O', 65536, REP),
        f('Consent Background', 'FT', 'O', 65536, REP),
        f('Subject-specific Consent Background', 'FT', 'O', 65536, REP),
        f('Consenter-imposed Limitations', 'FT', 'O', 65536, REP),
        f('Consent Mode', 'CNE', 'O', undefined, { table: '0497' }),
        f('Consent Status', 'CNE', 'R', undefined, { table: '0498' }),
        f('Consent Discussion Date/Time', 'TS', 'O', 26),
        f('Consent Decision Date/Time', 'TS', 'C', 26),
        f('Consent Effective Date/Time', 'TS', 'O', 26),
        f('Consent End Date/Time', 'TS', 'O', 26),
        f('Subject Competence Indicator', 'ID', 'O', 1, { table: '0136' }),
        f('Translator Assistance Indicator', 'ID', 'O', 1, { table: '0136' }),
        f('Language Translated To', 'ID', 'O', 1, { table: '0296' }),
        f('Informational Material Supplied Indicator', 'ID', 'O', 1, { table: '0136' }),
        f('Consent Bypass Reason', 'CWE', 'C', 250, { table: '0499' }),
        f('Consent Disclosure Level', 'ID', 'O', 1, { table: '0500' }),
        f('Consent Non-disclosure Reason', 'CWE', 'O', 250, { table: '0501' }),
        f('Non-subject Consenter Reason', 'CWE', 'O', 250, { table: '0502' }),
        f('Consenter ID', 'XPN', 'O', 250, REP),
        f('Relationship to Subject', 'IS', 'O', 100, { max: -1, table: '0548' }),
        f('Consent Requester ID', 'XCN', 'O', 250, REP),
      ],
    },
    ZDB: {
      desc: 'DBC-informatie',
      fields: [
        f('DBC-trajectvolgnummer', 'EI', 'C', 60),
        f('Begindatum', 'TS', 'C', 26),
        f('Einddatum', 'TS', 'O', 26),
        f('Zorgtypecode', 'CE', 'C', 250, { table: '9041' }),
        f('Typerende diagnosecode', 'CE', 'O', 250),
        f('Samengestelde diagnosecode', 'CE', 'O', 250),
        f('Behandelingscode', 'CE', 'O', 250),
        f('Afsluitreden', 'CE', 'O', 250, { table: '9045' }),
        f('DBC-dataset', 'CE', 'O', 250),
        f('Zorgtrajectnummer', 'EI', 'C', 60),
        f('Autorisatiedatum', 'TS', 'O', 26),
        f('Autorisator', 'XCN', 'O', 250),
        f('Zorgvraagcode (vervallen)', 'CE', 'O', 250),
        f('Arts auteurcode DBC', 'CE', 'O', 250),
        f('Mutatie auteurcode', 'CE', 'C', 250),
        f('Gebruikercode', 'CE', 'O', 250),
        f('Registratiedatum', 'TS', 'O', 26),
        f('Kleurbekenner / indicatie verzekerde zorg', 'ST', 'O', 1, { table: '9053' }),
        f('Verwacht DOT-zorgproduct', 'CE', 'O', 250),
        f('Afgeleid DOT-zorgproduct', 'CE', 'O', 250),
        f('DBC-status', 'CWE', 'O', 250, { table: '9054' }),
      ],
    },
    ZDH: {
      desc: 'DBC-informatie hashcode',
      fields: [
        f('Hashtotaal ZV', 'ST', 'R', 200),
        f('Hashversie ZV', 'ST', 'R', 12),
        f('Certificaatversie hash', 'ST', 'R', 12),
        f('Grouperidentificatie', 'ST', 'R', 3),
        f('Grouperversie', 'ST', 'R', 12),
        f('Tabelsetversie grouper', 'ST', 'R', 20),
        f('Grouperwerkomgeving', 'IS', 'R', 1, { table: '9055' }),
      ],
    },
    // Versions 2.1 and 2.2 (HL7 NL guide 2.2); no longer needed from 2.3 on.
    ZPI: {
      desc: 'Patient identification - aanvullend',
      fields: [
        f('Set ID - ZPI', 'SI', 'R', 4),
        f('Indicatie overleden', 'ID', 'O', 1),
        f('Geboorteplaats', 'ST', 'O', 25),
        f('Naam echtgenoot/partner', 'PN', 'O', 48),
        f('Verwijzend patiëntnummer', 'CK', 'O', 16),
        f('Huisarts', 'CN', 'O', 60),
        f('Voorletters ouder', 'ST', 'O', 10),
        f('Girorekening', 'NM', 'O', 7),
        f('Bankrekening', 'NM', 'O', 9),
        f('Bloedgroep', 'ID', 'O', 3),
        f('Datum en tijd overlijden', 'TS', 'O', 26),
        f('Tandarts', 'CN', 'O', 60),
      ],
    },
    ZPV: {
      desc: 'Patient visit - aanvullend',
      fields: [
        f('Set ID - ZPV', 'SI', 'R', 4),
        f('Beroep', 'ST', 'O', 25),
        f('Kruisvereniging', 'ST', 'O', 25),
        f('Datum medische indicatie', 'DT', 'O', 8),
        f('Opname-afdeling', 'CM', 'O', 12),
        f('Opnameklasse', 'ID', 'O', 2),
      ],
    },
    ZOP: {
      desc: 'Ordering provider (aanvrager)',
      fields: [
        f('Code aanvrager', 'XCN', 'R', 250),
        f('Instelling', 'CE', 'O', 250),
        f('Afdeling', 'CE', 'O', 250),
        f('Specialisme', 'CE', 'O', 250),
      ],
    },
    ZFT: {
      desc: 'Financial transaction (NL)',
      fields: [
        f('Uitvoerder transactie', 'CN', 'R', 60),
        f('Type uitvoerder', 'ST', 'O', 5),
        f('Honorarium uitvoerder', 'MO', 'O', 12),
        f('Factor honorarium', 'NM', 'O', 4),
        f('Begindatum', 'DT', 'O', 8),
        f('Einddatum', 'DT', 'O', 8),
        f('Aanvragende afdeling', 'CE', 'O', 60),
      ],
    },
    ZJP: {
      desc: 'Journaalpost',
      fields: [
        f('Gebeurtenistype', 'ID', 'R', 5),
        f('Boekstuknummer', 'NM', 'O', 8),
        f('Mutatiedatum', 'DT', 'O', 8),
        f('Boekjaar', 'ST', 'O', 4),
        f('Code grootboek', 'NM', 'O', 2),
      ],
    },
    ZJR: {
      desc: 'Journaalpostregel',
      fields: [
        f('Set ID', 'SI', 'O', 4),
        f('Boekdatum', 'DT', 'R', 8),
        f('Bedrag', 'MO', 'R', 12),
        f('Credit/debet', 'ID', 'R', 1, { table: '9015' }),
        f('Relatie', 'ST', 'O', 15),
        f('Omschrijving', 'ST', 'O', 30),
        f('Grootboekrekening', 'CE', 'O', 36),
        f('Grootboekafdeling', 'CE', 'R', 36),
        f('BTW', 'ST', 'O', 20),
        f('Vreemde valuta', 'ST', 'O', 20),
        f('Tegenrekening', 'CE', 'O', 36),
      ],
    },
    ZRO: {
      desc: 'Role (honorarium aanvrager)',
      fields: [f('Honorarium aanvrager', 'MO', 'O', 12), f('Factor honorarium', 'NM', 'O', 4)],
    },
  },
  placements: [
    { segment: 'ZPI', structures: ['ADT_*'], after: 'PID', versions: OLD },
    { segment: 'ZPV', structures: ['ADT_*'], after: ['PV2', 'PV1'], versions: OLD },
    // DBC trajectory after PV2; consent at patient level (after the ROL after PD1) and at visit
    // level (after the ROL after PV2/ZDB).
    { segment: 'ZDB', structures: ['ADT_A01'], after: 'PV2', max: -1 },
    { segment: 'ZCO', structures: ['ADT_A01'], after: 'ROL', occurrence: 1, max: -1 },
    { segment: 'ZCO', structures: ['ADT_A01'], after: 'ROL', occurrence: 2, max: -1 },
    { segment: 'ZDB', structures: ['ADR_A19'], group: 'QUERY_RESPONSE', after: 'PV2', max: -1 },
    {
      segment: 'ZCO',
      structures: ['ADR_A19'],
      group: 'QUERY_RESPONSE',
      after: 'ROL',
      occurrence: 1,
      max: -1,
    },
    {
      segment: 'ZCO',
      structures: ['ADR_A19'],
      group: 'QUERY_RESPONSE',
      after: 'ROL',
      occurrence: 2,
      max: -1,
    },
  ],
  rules: [
    {
      id: 'NL-BSN-001',
      severity: 'error',
      field: 'PID-3',
      when: { component: '5', in: ['NNNLD'] },
      check: 'bsn',
      message: {
        nl: 'BSN "{value}" is ongeldig: het moet 9 cijfers hebben en voldoen aan de 11-proef.',
        en: 'BSN "{value}" is invalid: it must have 9 digits and pass the 11-test.',
      },
    },
    {
      id: 'NL-BSN-002',
      severity: 'warning',
      field: 'PID-3',
      when: { component: '5', in: ['NNNLD'] },
      component: '4.1',
      check: 'oneOf',
      values: ['NLMINBIZA'],
      message: {
        nl: 'Bij een BSN hoort assigning authority NLMINBIZA, niet "{value}".',
        en: 'A BSN needs assigning authority NLMINBIZA, not "{value}".',
      },
    },
    {
      id: 'NL-BSN-003',
      severity: 'info',
      field: 'PID-3',
      when: { component: '5', in: ['NNNLD'] },
      check: 'present',
      messageTypes: ['ADT', 'ORU', 'ORM', 'OML', 'OUL', 'SIU', 'DFT', 'MDM', 'BAR'],
      message: {
        nl: 'Er staat geen BSN (identifier type NNNLD) in PID-3.',
        en: 'PID-3 contains no BSN (identifier type NNNLD).',
      },
    },
    {
      id: 'NL-PID-001',
      severity: 'warning',
      field: 'PID-32',
      if: { field: 'PID-31', in: ['Y'] },
      check: 'present',
      message: {
        nl: 'PID-31 is Y (identiteit niet volledig gecontroleerd): geef in PID-32 aan wat niet geverifieerd is, bijvoorbeeld NNNLD of NNWID.',
        en: 'PID-31 is Y (identity not fully verified): PID-32 should say what is not verified, e.g. NNNLD or NNWID.',
      },
    },
    {
      id: 'NL-NAME-001',
      severity: 'warning',
      field: 'PID-5',
      repetition: 1,
      component: '7',
      check: 'oneOf',
      values: ['L', 'S'],
      message: {
        nl: 'De eerste naam in PID-5 moet de officiële naam zijn (name type L), niet "{value}".',
        en: 'The first name in PID-5 must be the legal name (name type L), not "{value}".',
      },
    },
    {
      id: 'NL-UZOVI-001',
      severity: 'warning',
      field: 'IN1-3',
      when: { component: '5', in: ['UZOVI'] },
      check: 'uzovi',
      message: {
        nl: 'UZOVI-code "{value}" heeft niet het juiste formaat (4 cijfers).',
        en: 'UZOVI code "{value}" is not in the right format (4 digits).',
      },
    },
    {
      id: 'NL-ZCO-001',
      severity: 'warning',
      field: 'ZCO-13',
      if: { field: 'ZCO-11', in: ['A', 'L', 'R', 'X'] },
      check: 'present',
      message: {
        nl: 'Bij een bekende toestemming (ZCO-11 A, L, R of X) is de beslisdatum ZCO-13 verplicht.',
        en: 'With a known consent (ZCO-11 A, L, R or X) the decision date ZCO-13 is required.',
      },
    },
    {
      id: 'NL-ZCO-002',
      severity: 'warning',
      field: 'ZCO-20',
      if: { field: 'ZCO-11', in: ['B'] },
      check: 'present',
      message: {
        nl: 'Bij ZCO-11 = B (niet gevraagd) moet ZCO-20 de reden geven.',
        en: 'With ZCO-11 = B (bypassed) ZCO-20 must give the reason.',
      },
    },
    ...providerRules,
    ...postcodeRules,
  ],
};
