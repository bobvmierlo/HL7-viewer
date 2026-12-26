/** Synthetic example messages. All data is fictitious (test BSNs in the 9999 range). */
import {
  EXAMPLE_MEDEHB,
  EXAMPLE_MEDLAB,
  EXAMPLE_MEDMUT,
  EXAMPLE_MEDRAD,
  EXAMPLE_MEDSPE,
  EXAMPLE_MEDVRI,
} from '@hl7-viewer/edifact';
import { exampleDicom, loadDicomDictionary, parseDicom } from '@hl7-viewer/dicom';
import {
  EXAMPLE_FHIR_ALLERGY,
  EXAMPLE_FHIR_BUNDLE,
  EXAMPLE_FHIR_IMAGING_BUNDLE,
  EXAMPLE_FHIR_IMAGING_STUDY,
  EXAMPLE_FHIR_MEDICATION,
  EXAMPLE_FHIR_OUTCOME,
  EXAMPLE_FHIR_PATIENT,
  EXAMPLE_FHIR_XML,
} from '@hl7-viewer/fhir';
import {
  EXAMPLE_CDA,
  EXAMPLE_CDA_RADIOLOGY,
  EXAMPLE_V3,
  EXAMPLE_V3_ACK,
  EXAMPLE_V3_RESPONSE,
} from '@hl7-viewer/hl7v3';

const lines = (...l: string[]) => l.join('\r');

export const EXAMPLE_MESSAGE = lines(
  'MSH|^~\\&|HIS|ZIEKENHUIS|LAB|ZIEKENHUIS|20261209101500||ADT^A04^ADT_A01|MSG00001|P|2.5.1|||AL|NE|NLD|8859/1',
  'EVN|A04|20261209101500',
  'PID|1||999999990^^^NLMINBIZA^NNNLD~0123456^^^ZIEKENHUIS^PI||de Vries&de&Vries&&Jansen^Jan^^^^^L||19800101|M|||Dorpsstraat 12&Dorpsstraat&12^A^Ergens^^1234AB^NL^H||+31201234567^PRN^PH',
  'PV1|1|O|POLI^^^ZIEKENHUIS||||12345678^Arts^A^^^^^^VEKTIS',
);

export interface Example {
  id: string;
  /** The message in Dutch. */
  text: string;
  /** Pairs of Dutch and English text for the English version; codes and structure stay the same. */
  en?: [nl: string, en: string][];
}

export const EXAMPLES: Example[] = [
  { id: 'adtA04', text: EXAMPLE_MESSAGE, en: [['^Arts^', '^Doctor^']] },
  {
    // After the consent example in the HL7 NL v2.4 guide: ZCO per consent (NL profile).
    id: 'adtA04Consent',
    text: lines(
      'MSH|^~\\&|ZIS|TESTZIEKENHUIS|||20261103105951||ADT^A04^ADT_A01|CLV1-1650|P|2.4|||AL|NE|NLD|8859/1|NL',
      'EVN|A04|20261103105949|||PERS001|202611031059',
      'PID|1||7137542^^^^PI~999999990^^^NLMINBIZA^NNNLD^^20260917||van Testpatiënt-van het Hek&van&Testpatiënt&van het&Hek^Jeanet^L M G^^^^L^^^^NL4||19600101|F|||Dorpsweg 16&Dorpsweg&16^^Groningen^^9737AA^NL^M||050-1234567^PRN^PH|||M|||||||Assen|N||||||N',
      'PV1||O',
      'ZCO|1|ZH^Huisartsinzage dossier via zorgverlenersportaal^LOCAL|||||||||U^Unknown/undecided^HL70498|202611031059||||Y|N||Y',
      'ZCO|2|NL002^Beschikbaar stellen diagnostische resultaten^HL70496|||||||||A^Active^HL70498||202611031059|202611031059||Y|N||Y',
      'ZCO|3|NL001^Beschikbaar stellen medicatiegegevens^HL70496|||||||||R^Refused^HL70498||202611031059|202611031059||Y|N||Y',
    ),
    en: [
      [
        'Huisartsinzage dossier via zorgverlenersportaal',
        'GP access to record via care provider portal',
      ],
      ['Beschikbaar stellen diagnostische resultaten', 'Sharing of diagnostic results'],
      ['Beschikbaar stellen medicatiegegevens', 'Sharing of medication data'],
    ],
  },
  {
    id: 'adtA01',
    text: lines(
      'MSH|^~\\&|HIS|ZIEKENHUIS|LAB|ZIEKENHUIS|20261209143000||ADT^A01^ADT_A01|MSG00101|P|2.5.1|||AL|NE|NLD|8859/1',
      'EVN|A01|20261209142500',
      'PID|1||999910048^^^NLMINBIZA^NNNLD~0234567^^^ZIEKENHUIS^PI||Dijkstra&&Dijkstra^Hendrik^^^^^L||19470322|M|||Kerkstraat 5&Kerkstraat&5^^Ergens^^1234AB^NL^H||+31201234568^PRN^PH',
      'NK1|1|Dijkstra&&Dijkstra^Grietje^^^^^L|SPO^Echtgenote^HL70063||+31612345678^PRN^CP',
      'PV1|1|I|C3^312^1^ZIEKENHUIS|E|||12345678^Chirurg^C^^^^^^VEKTIS|||CHI|||||||12345678^Chirurg^C^^^^^^VEKTIS|IP|V20261209001^^^ZIEKENHUIS^VN|||||||||||||||||||||||||20261209142500',
      'DG1|1||K40.90^Liesbreuk eenzijdig zonder obstructie of gangreen^I10|||A',
    ),
    en: [
      ['^Echtgenote^', '^Wife^'],
      [
        'Liesbreuk eenzijdig zonder obstructie of gangreen',
        'Unilateral inguinal hernia without obstruction or gangrene',
      ],
      ['^Chirurg^', '^Surgeon^'],
    ],
  },
  {
    id: 'adtA03',
    text: lines(
      'MSH|^~\\&|HIS|ZIEKENHUIS|LAB|ZIEKENHUIS|20261212110500||ADT^A03^ADT_A03|MSG00102|P|2.5.1|||AL|NE|NLD|8859/1',
      'EVN|A03|20261212110000',
      'PID|1||999910048^^^NLMINBIZA^NNNLD~0234567^^^ZIEKENHUIS^PI||Dijkstra&&Dijkstra^Hendrik^^^^^L||19470322|M|||Kerkstraat 5&Kerkstraat&5^^Ergens^^1234AB^NL^H||+31201234568^PRN^PH',
      'PV1|1|I|C3^312^1^ZIEKENHUIS|E|||12345678^Chirurg^C^^^^^^VEKTIS|||CHI|||||||12345678^Chirurg^C^^^^^^VEKTIS|IP|V20261209001^^^ZIEKENHUIS^VN|||||||||||||||||01||||||||20261209142500|20261212110000',
    ),
    en: [['^Chirurg^', '^Surgeon^']],
  },
  {
    id: 'adtA08',
    text: lines(
      'MSH|^~\\&|HIS|ZIEKENHUIS|LAB|ZIEKENHUIS|20261210091500||ADT^A08^ADT_A01|MSG00103|P|2.5.1|||AL|NE|NLD|8859/1',
      'EVN|A08|20261210091500',
      'PID|1||999910048^^^NLMINBIZA^NNNLD~0234567^^^ZIEKENHUIS^PI||Dijkstra&&Dijkstra^Hendrik^^^^^L||19470322|M|||Molenweg 18&Molenweg&18^^Ergens^^1235CD^NL^H||+31201234599^PRN^PH',
      'PV1|1|I|C3^312^1^ZIEKENHUIS|E|||12345678^Chirurg^C^^^^^^VEKTIS|||CHI|||||||12345678^Chirurg^C^^^^^^VEKTIS|IP|V20261209001^^^ZIEKENHUIS^VN|||||||||||||||||||||||||20261209142500',
    ),
    en: [['^Chirurg^', '^Surgeon^']],
  },
  {
    id: 'adtA40',
    text: lines(
      'MSH|^~\\&|HIS|ZIEKENHUIS|MPI|ZIEKENHUIS|20261209120000||ADT^A40^ADT_A39|MRG0001|P|2.5.1',
      'EVN|A40|20261209120000',
      'PID|1||9999111^^^ZIEKENHUIS^PI~999910036^^^NLMINBIZA^NNNLD||Mulder^Sanne||19781010|F',
      'MRG|9999222^^^ZIEKENHUIS^PI',
    ),
  },
  {
    id: 'omlO21',
    text: lines(
      'MSH|^~\\&|EPD|ZIEKENHUIS|LIMS|LAB|20261209100500||OML^O21^OML_O21|OML0001|P|2.5.1|||AL|NE|NLD',
      'PID|1||9999456^^^ZIEKENHUIS^PI~999910012^^^NLMINBIZA^NNNLD||Visser&&Visser^Piet^J^^^^L||19521103|M',
      'PV1|1|O|POLI-INT^^^ZIEKENHUIS',
      'ORC|NW|ORD9001^EPD||GRP9001^EPD|||||20261209100500|||87654321^Internist^I^^^^^^VEKTIS',
      'OBR|1|ORD9001^EPD||BBK^Bloedbeeld klein^L|||20261209100000||||||Moeheid, verdenking anemie',
      'NTE|1|P|Nuchter afgenomen.',
      'SPM|1|M20261209001^EPD||BLDV^Veneus bloed^HL70487|||||||P||||||20261209100000',
      'ORC|NW|ORD9002^EPD||GRP9001^EPD|||||20261209100500|||87654321^Internist^I^^^^^^VEKTIS',
      'OBR|2|ORD9002^EPD||FERR^Ferritine^L|||20261209100000||||||Moeheid, verdenking anemie',
    ),
    en: [
      ['Bloedbeeld klein', 'Complete blood count'],
      ['Moeheid, verdenking anemie', 'Fatigue, suspected anaemia'],
      ['Nuchter afgenomen.', 'Taken fasting.'],
      ['^Ferritine^', '^Ferritin^'],
      ['Veneus bloed', 'Venous blood'],
    ],
  },
  {
    id: 'oruR01',
    text: lines(
      'MSH|^~\\&|LIMS|LAB|HIS|ZIEKENHUIS|20261209143000||ORU^R01^ORU_R01|LAB20261209001|P|2.5.1|||AL|NE|NLD',
      'PID|1||9999123^^^ZIEKENHUIS^PI~999910000^^^NLMINBIZA^NNNLD||Bakker&&Bakker^Anna^^^^^L||19650412|F',
      'PV1|1|I|C3^312^1^ZIEKENHUIS',
      'ORC|RE|ORD123|LAB456||CM',
      'OBR|1|ORD123|LAB456|BLOED^Bloedbeeld^L|||20261209120000|||||||||12345678^Huisarts^H^^^^^^VEKTIS||||||20261209142500|||F',
      'OBX|1|NM|HB^Hemoglobine^L||8.1|mmol/L|7.5-10.0|N|||F|||20261209142500',
      'OBX|2|NM|LEUC^Leukocyten^L||12.4|10*9/L|4.0-10.0|H|||F|||20261209142500',
      'OBX|3|NM|TROMB^Trombocyten^L||250|10*9/L|150-400|N|||F|||20261209142500',
      'NTE|1|L|Monster gehemolyseerd, controle aanbevolen.',
    ),
    en: [
      ['^Bloedbeeld^', '^Blood count^'],
      ['^Hemoglobine^', '^Haemoglobin^'],
      ['^Leukocyten^', '^Leukocytes^'],
      ['^Trombocyten^', '^Platelets^'],
      ['^Huisarts^', '^General practitioner^'],
      [
        'Monster gehemolyseerd, controle aanbevolen.',
        'Sample haemolysed, repeat test recommended.',
      ],
    ],
  },
  {
    id: 'ormO01',
    text: lines(
      'MSH|^~\\&|EPD|ZIEKENHUIS|RIS|RADIOLOGIE|20261209091000||ORM^O01^ORM_O01|ORM0001|P|2.4',
      'PID|1||9999456^^^ZH^PI~999910012^^^NLMINBIZA^NNNLD||Visser^Piet^J||19521103|M',
      'PV1|1|O|RAD^^^ZIEKENHUIS',
      'ORC|NW|PLC789|||||^^^20261210080000^^R||20261209090500|||12345678^Specialist^S',
      'OBR|1|PLC789||XTHORAX^X-thorax 2 richtingen^L|||||||||Hoesten sinds 3 weken|||12345678^Specialist^S|||||||||||^^^20261210080000^^R',
    ),
    en: [
      ['X-thorax 2 richtingen', 'Chest X-ray, 2 views'],
      ['Hoesten sinds 3 weken', 'Coughing for 3 weeks'],
    ],
  },
  {
    id: 'oruR01Rad',
    text: lines(
      'MSH|^~\\&|RIS|RADIOLOGIE|EPD|ZIEKENHUIS|20261210103000||ORU^R01^ORU_R01|RAD0001|P|2.5.1|||AL|NE|NLD',
      'PID|1||9999456^^^ZIEKENHUIS^PI~999910012^^^NLMINBIZA^NNNLD||Visser&&Visser^Piet^J^^^^L||19521103|M',
      'PV1|1|O|RAD^^^ZIEKENHUIS',
      'ORC|RE|PLC789|ACC2026001||CM',
      'OBR|1|PLC789|ACC2026001|XTHORAX^X-thorax 2 richtingen^L|||20261210080500|||||||||12345678^Specialist^S^^^^^^VEKTIS||||||20261210102500||RAD|F',
      'OBX|1|TX|VERSLAG^Verslag^L|1|Vergeleken met 03-2025. Normale hartgrootte.||||||F',
      'OBX|2|TX|VERSLAG^Verslag^L|2|Geen consolidaties, geen pleuravocht. Geen pneumothorax.||||||F',
      'OBX|3|TX|CONCL^Conclusie^L|1|Geen afwijkingen die de klachten verklaren.||||||F',
    ),
    en: [
      ['X-thorax 2 richtingen', 'Chest X-ray, 2 views'],
      ['^Verslag^', '^Report^'],
      ['^Conclusie^', '^Conclusion^'],
      ['Vergeleken met 03-2025. Normale hartgrootte.', 'Compared with 03-2025. Normal heart size.'],
      [
        'Geen consolidaties, geen pleuravocht. Geen pneumothorax.',
        'No consolidation, no pleural effusion. No pneumothorax.',
      ],
      [
        'Geen afwijkingen die de klachten verklaren.',
        'No abnormalities that explain the symptoms.',
      ],
    ],
  },
  {
    id: 'mdmT02',
    text: lines(
      'MSH|^~\\&|EPD|ZIEKENHUIS|ARCHIEF|ZIEKENHUIS|20261209163000||MDM^T02^MDM_T02|MDM0001|P|2.5.1|||AL|NE|NLD',
      'EVN|T02|20261209163000',
      'PID|1||999910048^^^NLMINBIZA^NNNLD~0234567^^^ZIEKENHUIS^PI||Dijkstra&&Dijkstra^Hendrik^^^^^L||19470322|M|||Kerkstraat 5&Kerkstraat&5^^Ergens^^1234AB^NL^H||+31201234568^PRN^PH',
      'PV1|1|I|C3^312^1^ZIEKENHUIS',
      'TXA|1|OPV^Operatieverslag^L|TX|20261209150000|12345678^Chirurg^C^^^^^^VEKTIS|||||||DOC20261209001^EPD|||||AU',
      'OBX|1|TX|OPV^Operatieverslag^L|1|Laparoscopische liesbreukcorrectie rechts (TEP).||||||F',
      'OBX|2|TX|OPV^Operatieverslag^L|2|Indirecte breuk, mat geplaatst. Geen complicaties.||||||F',
    ),
    en: [
      ['^Operatieverslag^', '^Operative report^'],
      ['^Chirurg^', '^Surgeon^'],
      [
        'Laparoscopische liesbreukcorrectie rechts (TEP).',
        'Laparoscopic right inguinal hernia repair (TEP).',
      ],
      [
        'Indirecte breuk, mat geplaatst. Geen complicaties.',
        'Indirect hernia, mesh placed. No complications.',
      ],
    ],
  },
  {
    id: 'siuS12',
    text: lines(
      'MSH|^~\\&|AGENDA|ZIEKENHUIS|EPD|ZIEKENHUIS|20261209110000||SIU^S12^SIU_S12|SIU0001|P|2.5.1',
      'SCH|AFS123|AFS123||||CONTROLE^Controle^L|CONTROLE^Controle afspraak^L|NORMAL|20|MIN|^^20^20261215093000^20261215095000|||||12345678^Planner^P||||12345678^Planner^P|||||BOOKED',
      'PID|1||9999789^^^ZIEKENHUIS^PI~999910024^^^NLMINBIZA^NNNLD||Smit^Lotte||19900707|F',
      'RGS|1|A',
      'AIL|1|A|POLI-CARD^^^ZIEKENHUIS',
      'AIP|1|A|12345678^Cardioloog^C|ATT',
    ),
    en: [
      ['Controle afspraak', 'Follow-up appointment'],
      ['^Controle^', '^Follow-up^'],
      ['^Cardioloog^', '^Cardiologist^'],
    ],
  },
  {
    id: 'siuS15',
    text: lines(
      'MSH|^~\\&|AGENDA|ZIEKENHUIS|EPD|ZIEKENHUIS|20261211083000||SIU^S15^SIU_S12|SIU0002|P|2.5.1',
      'SCH|AFS123|AFS123||||PATCAN^Geannuleerd door patiënt^L|CONTROLE^Controle afspraak^L|NORMAL|20|MIN|^^20^20261215093000^20261215095000|||||12345678^Planner^P||||12345678^Planner^P|||||CANCELLED',
      'PID|1||9999789^^^ZIEKENHUIS^PI~999910024^^^NLMINBIZA^NNNLD||Smit^Lotte||19900707|F',
      'RGS|1|D',
      'AIL|1|D|POLI-CARD^^^ZIEKENHUIS',
      'AIP|1|D|12345678^Cardioloog^C|ATT',
    ),
    en: [
      ['Geannuleerd door patiënt', 'Cancelled by patient'],
      ['Controle afspraak', 'Follow-up appointment'],
      ['^Cardioloog^', '^Cardiologist^'],
    ],
  },
  {
    id: 'batch',
    text: lines(
      'FHS|^~\\&|LIMS|LAB|HIS|ZIEKENHUIS|20261209150000',
      'BHS|^~\\&|LIMS|LAB|HIS|ZIEKENHUIS|20261209150000',
      'MSH|^~\\&|LIMS|LAB|HIS|ZIEKENHUIS|20261209150000||ACK^R01^ACK|B0001|P|2.5.1',
      'MSA|AA|LAB20261209001',
      'MSH|^~\\&|LIMS|LAB|HIS|ZIEKENHUIS|20261209150001||ACK^R01^ACK|B0002|P|2.5.1',
      'MSA|AE|LAB20261209002',
      'ERR||OBX^2^5|102^Data type error^HL70357|E',
      'BTS|2',
      'FTS|1',
    ),
  },
  {
    id: 'errors',
    text: lines(
      'MSH|^~\\&|HIS|ZIEKENHUIS|LAB|ZIEKENHUIS|2026121|X|ADT^A01^ADT_A01|ERR0001|Q|2.5.1',
      'EVN|A01|20261209',
      'PV1|1|Z',
      'PID|1||||Jansen^Jan\\Q\\||19801301|M~F',
      'OBX|1|NM|GEWICHT^Gewicht^L||zeventig|kg',
      'XYZ|1',
    ),
    en: [
      ['^Gewicht^', '^Weight^'],
      ['|zeventig|', '|seventy|'],
    ],
  },
];

/**
 * EDIFACT examples (Dutch care messages), after real messages with fictitious data. Only offered
 * in Dutch: these messages are used in the Netherlands only.
 */
export const EDI_EXAMPLES: Example[] = [
  {
    id: 'medlab',
    text: EXAMPLE_MEDLAB,
  },
  // Sex and a two-digit birth date, as the 3i specification requires.
  {
    id: 'medrad',
    text: EXAMPLE_MEDRAD.replace('PID+1990:1:1++', 'PID+1990:01:01+V+'),
  },
  {
    id: 'medspe',
    text: EXAMPLE_MEDSPE,
  },
  {
    id: 'medehb',
    text: EXAMPLE_MEDEHB,
  },
  {
    id: 'medvri',
    text: EXAMPLE_MEDVRI,
  },
  {
    id: 'medmut',
    text: EXAMPLE_MEDMUT,
  },
];

const ALL = [...EXAMPLES, ...EDI_EXAMPLES];

/** The example in the given language: the Dutch text with the English pairs applied for 'en'. */
export function exampleText(ex: Example, lang: string): string {
  if (lang !== 'en' || !ex.en) return ex.text;
  return ex.en.reduce((text, [nl, en]) => text.replaceAll(nl, en), ex.text);
}

/** An unchanged example in the other language, or undefined when the input is not an example. */
export function translateExample(input: string, lang: string): string | undefined {
  // The editor may have changed the line endings.
  const segments = (text: string) => text.split(/\r\n|\r|\n/).join('\r');
  const text = segments(input);
  for (const ex of ALL) {
    if (!ex.en) continue;
    if (text === segments(exampleText(ex, 'nl')) || text === segments(exampleText(ex, 'en'))) {
      return exampleText(ex, lang);
    }
  }
  return undefined;
}

export const FHIR_EXAMPLES: Example[] = [
  { id: 'fhirPatient', text: EXAMPLE_FHIR_PATIENT },
  { id: 'fhirBundle', text: EXAMPLE_FHIR_BUNDLE },
  { id: 'fhirImagingStudy', text: EXAMPLE_FHIR_IMAGING_STUDY },
  { id: 'fhirImagingBundle', text: EXAMPLE_FHIR_IMAGING_BUNDLE },
  { id: 'fhirMedication', text: EXAMPLE_FHIR_MEDICATION },
  { id: 'fhirAllergy', text: EXAMPLE_FHIR_ALLERGY },
  { id: 'fhirXml', text: EXAMPLE_FHIR_XML },
  { id: 'fhirOutcome', text: EXAMPLE_FHIR_OUTCOME },
];

/** CDA and HL7 v3. */
export const V3_EXAMPLES: Example[] = [
  { id: 'cda', text: EXAMPLE_CDA },
  { id: 'cdaRadiology', text: EXAMPLE_CDA_RADIOLOGY },
  { id: 'v3', text: EXAMPLE_V3 },
  { id: 'v3Response', text: EXAMPLE_V3_RESPONSE },
  { id: 'v3Ack', text: EXAMPLE_V3_ACK },
];

export const DOC_EXAMPLES: Example[] = [...FHIR_EXAMPLES, ...V3_EXAMPLES];

export const exampleDicomFile = {
  name: 'voorbeeld-ct.dcm',
  async load() {
    const bytes = exampleDicom();
    const result = await parseDicom(bytes, await loadDicomDictionary());
    return { kind: 'dicom' as const, name: this.name, size: bytes.length, result };
  },
};

/** Is this an unchanged example, so with fictitious data only? */
export function isExample(input: string): boolean {
  return (
    translateExample(input, 'nl') !== undefined || DOC_EXAMPLES.some((ex) => ex.text === input)
  );
}
