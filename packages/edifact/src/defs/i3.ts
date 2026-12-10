/**
 * 3i messages (MEDLAB, MEDRAD, MEDMUT, MEDREC, MEDSPE, MEDOVZ, MEDVRI, MEDEHB, MEDSER),
 * version 1. Source: Nictiz, "Specificatie berichten 3i-project", versie 3.BSN (februari 2014),
 * CC BY 4.0. 3i uses the EDIFACT syntax with its own segments; element names are Dutch and
 * have no numbers. "CV" (conditionally mandatory) is written as C with usage D.
 */
import { segment, structure, variant } from './dsl.js';
import { UNH as UN_UNH, UNT } from './service.js';
import type { EdiMessageDef, EdiSegmentDef } from './types.js';

export const SOURCE_3I = 'Nictiz, Specificatie berichten 3i-project 3.BSN (2014), CC BY 4.0';

const ADRES = `Adres C
 Straatnaam AN..30 C D
 Huisnummer AN..8 C D # onbekend: 0
 Postbus N..8 C D
 Woonplaats A..20 M
 Postcode AN..9 C # 4 cijfers en 2 letters
 Provincie A..20 C
 Land A..20 C`;
const ADRES_V = ADRES.replace('Adres C', 'Adres M');

const DATUM = `Datum M
 Jaar N2 M
 Maand N2 M
 Dag N2 M
Tijd C
 Uur N2 M
 Minuut N2 M`;

const SOORT_ARTS =
  'A=Apotheker;D=Diëtist;F=Fysiotherapeut;H=Huisarts;L=Logopedist;O=Oefentherapeut;P=Psycholoog;S=Medisch specialist;T=Tandarts-specialist MKA;V=Verloskundige;Z=Ziekenhuis';

const S = (tag: string, name: string, text: string) => segment(tag, name, text);

const TEKST = 'Tekst AN..70 M';

export const SEGMENTS_3I: Record<string, EdiSegmentDef> = {
  ADD: S('ADD', 'Addendum', TEKST),
  AFD: S('AFD', 'Gegevens afdeling', 'Afdeling AN..70 M\nTelefoon AN..20 C'),
  AFZ: S(
    'AFZ',
    'Gegevens afzender EHBO-bericht',
    'Naam persoon A..40 M\nSpecialisme A..30 M\nTelefoon AN..20 C',
  ),
  ANO: S(
    'ANO',
    'Adresgegevens patiënt na ontslag',
    `${ADRES.replace('Adres C', 'Adres C D')}\nNaam instelling A..70 C D`,
  ),
  APO: S(
    'APO',
    'Apotheekgegevens',
    `Naam instelling (apotheek) A..70 M\n${ADRES}\nTelefoon AN..20 C`,
  ),
  ARA: S('ARA', 'Artsen afdeling', 'Naam persoon A..40 M\nTelefoon AN..20 C'),
  ART: S(
    'ART',
    'Artsgegevens',
    `Soort arts A1 M {${SOORT_ARTS}}
Artscode N6 M # code van de arts (Vektis/AGB)
Artsnaam M
 Achternaam A..30 M
 Voorvoegsels A..8 C
 Voorletters A..8 C
 Titels A..10 C
${ADRES}
Telefoon AN..20 C`,
  ),
  BEP: S(
    'BEP',
    'Gegevens laboratoriumbepaling',
    `Soort bepaling N1 M {0=Bepaling;1=Groepsnaam;2=Deelbepaling}
Bepaling AN..30 M
Uitslag AN..9 C
Indicatie gewijzigde uitslag N1 C {1=Gewijzigde uitslag}
Bepalingseenheid AN..9 C
Normaalwaarde-indicatie AN1 C
Ondergrens AN..9 C
Bovengrens AN..9 C
Code bepaling AN..10 C # bij voorkeur de NHG-labcode`,
  ),
  BLG: S('BLG', 'Bloedgroep patiënt', 'Bloedgroep AN..20 M'),
  COM: S('COM', 'Algemeen commentaar laboratorium', TEKST),
  CON: S('CON', 'Algemene conclusie', TEKST),
  DET: S('DET', 'Datum/tijdstip', DATUM),
  GGA: S(
    'GGA',
    'Gegevens afzender',
    `Naam persoon A..40 M\nAfdeling AN..70 C\nNaam instelling A..70 C\n${ADRES}\nTelefoon AN..20 C`,
  ),
  GGO: S(
    'GGO',
    'Gegevens ontvanger',
    `Naam persoon A..40 M\nAfdeling AN..70 C\nNaam instelling A..70 C\n${ADRES}\nTelefoon AN..20 C`,
  ),
  IDE: S(
    'IDE',
    'Identificatie materiaal/aanvraag',
    `Code compleet A1 M {J=Compleet;N=Niet compleet}
Identificatienummer AN..9 M
Materiaalsoort AN..12 C
Materiaalvolume AN..8 C`,
  ),
  KOP: S(
    'KOP',
    'Kopie rapport van/naar arts',
    `Kopie rapport A3..4 M {VAN=Kopie van rapport;NAAR=Kopie gestuurd naar}
Naam persoon A..40 M
Naam persoon A..40 C
Naam persoon A..40 C
Naam persoon A..40 C
Naam persoon A..40 C`,
  ),
  KTX: S('KTX', 'Korte vrije tekst', 'Korte tekst AN..40 M'),
  LOC: S(
    'LOC',
    'Locatiegegevens patiënt',
    'Afdeling AN..70 M\nKamernummer AN..8 C\nLocatie AN..20 C',
  ),
  MED: S(
    'MED',
    'Overige medicijngegevens',
    `Medicijn hoeveelheid N..8 M
Gebruiksvoorschrift 1 C D
 Aantal dagen N..3 M
 Aantal keren per dag N..2 M
 Aantal eenheden per keer N..3 M
Gebruiksvoorschrift 2 C D
 Korte tekst AN..40 M
 Korte tekst AN..40 C
Iteraties N..4 C
Korte tekst AN..40 C`,
  ),
  MID: S('MID', 'Medicijnidentificatie 3 (magistraal)', 'Korte tekst AN..40 M'),
  MIE: S(
    'MIE',
    'Medicijnidentificatie 1',
    `Naam medicijn AN..50 M
Farmaceutische vorm AN..15 M
Sterkte M
 Sterkte aantal N..9 M
 Sterkte eenheid AN..15 M`,
  ),
  MIT: S(
    'MIT',
    'Medicijnidentificatie 2 (handelsproduct)',
    'Handelsproductcode N6 M # KNMP\nNaam medicijn AN..50 C',
  ),
  MIV: S(
    'MIV',
    'Medicijnidentificatie 4 (generiek product)',
    'Generieke productcode N6 M # KNMP\nNaam medicijn AN..50 C',
  ),
  MUT: S(
    'MUT',
    'Mutatiegegevens',
    'Soort mutatie A6..13 M {OPNAME=Opname;ONTSLAG=Ontslag;OVERPLAATSING=Overplaatsing}',
  ),
  NUB: S('NUB', 'Nog uit te voeren laboratoriumbepaling', 'Bepaling AN..30 M'),
  OND: S(
    'OND',
    'Uitgevoerde onderzoeken',
    'Tekst AN..70 M\nCode onderzoek N4..7 C # prestatiecode',
  ),
  ONT: S('ONT', 'Aanvullende ontslaggegevens', 'Ontslagwijze AN..30 M'),
  OPB: S('OPB', 'Opmerking bepaling', TEKST),
  OPM: S('OPM', 'Opmerking materiaal/aanvraag', TEKST),
  OPN: S(
    'OPN',
    'Aanvullende opnamegegevens',
    'Opname-indicatie AN..30 C D\nOpnamewijze AN..30 C D',
  ),
  OPU: S('OPU', 'Opmerking uit te voeren laboratoriumbepaling', TEKST),
  PAD: S('PAD', 'Adresgegevens patiënt', `${ADRES_V}\nTelefoon AN..20 C`),
  PID: S(
    'PID',
    'Persoonsgegevens patiënt',
    `Geboortedatum M # onbekend: 0000:00:00
 Eeuwjaar N4 M
 Maand N2 M
 Dag N2 M
Geslacht A1 M {M=Man;V=Vrouw;O=Onbekend}
Patiëntnaam M
 Mansnaam A..30 C D # verplicht bij mannen
 Voorvoegsels A..8 C
 Meisjesnaam A..30 C D # verplicht bij vrouwen
 Voorvoegsels A..8 C
 Voornaam A..12 C
 Voorletters A..8 C
Patiënt referentienummer verzender AN..12 C
Patiënt referentienummer ontvanger AN..12 C # BSN, voorafgegaan door "BSN"`,
  ),
  REC: S(
    'REC',
    'Algemene receptgegevens',
    `Datum M
 Jaar N2 M
 Maand N2 M
 Dag N2 M
Volgnummer N..3 M
Transport via patiënt A1 M {J=Ja;N=Nee}
Bezorgen A1 C {J=Bezorgen;N=Niet bezorgen}`,
  ),
  REF: S('REF', 'Referentie/kenmerk', 'Referentie AN..12 M'),
  SEC: S('SEC', 'Sectiegegevens', 'Sectienaam AN..30 M'),
  SPE: S(
    'SPE',
    'Specialist-/specialismegegevens',
    'Specialisme A..30 M\nNaam persoon A..40 C\nArtscode N6 C',
  ),
  TXT: S('TXT', 'Vrije tekst', TEKST),
  VPA: S(
    'VPA',
    'Verzekeringsgegevens patiënt',
    'Verzekeringsnummer AN..12 M\nVerzekeraarscode N6 M',
  ),
  VRG: S('VRG', 'Vraagstelling aanvrager', TEKST),
  VRS: S('VRS', 'Verslag radiologie', TEKST),
  ZKH: S(
    'ZKH',
    'Ziekenhuisgegevens',
    `Naam instelling A..70 M\n${ADRES}\nTelefoon AN..20 C\nZiekenhuiscode N3 C`,
  ),
  // Servicebericht (MEDSER).
  IRE: S(
    'IRE',
    'Interchange response',
    `Interchange controlereferentie (originele interchange) AN..14 M
Datum aanmaak (originele interchange) N6 M
Tijdstip aanmaak (originele interchange) N4 M
Actie code A1 M {V=Verwerpen}
Foutcode N..2 C`,
  ),
  MRE: S(
    'MRE',
    'Message response',
    `Bericht referentienummer AN..14 M
Berichtidentificatie M
 Berichttype AN..6 M
 Berichtversie N..3 M
Foutcode N..2 C`,
  ),
  SER: S('SER', 'Segment error indication', 'Volgnummer segment N..6 M\nFoutcode N..2 C'),
  DER: S('DER', 'Data element error indication', 'Volgnummer data-element N..3 M\nFoutcode N..2 C'),
};

/** 3i writes only message type and version in UNH; later elements may follow the syntax standard. */
const UNH_3I = variant(UN_UNH, {
  '1': { name: 'Bericht referentienummer' },
  '2': { name: 'Berichtidentificatie' },
  '2.1': { name: 'Berichttype' },
  '2.2': { name: 'Berichtversie', codes: { '1': 'Versie 1' } },
  '2.3': { req: 'C' },
  '2.4': { req: 'C' },
});

interface MessageSpec {
  type: string;
  nl: string;
  en: string;
  structure: string;
  /** Message-specific names for segments, e.g. DET in a lab report. */
  names?: Record<string, string>;
}

const MESSAGES: MessageSpec[] = [
  {
    type: 'MEDLAB',
    nl: 'Laboratoriumbericht',
    en: 'Laboratory report',
    names: {
      AFD: 'Laboratoriumgegevens',
      ARA: 'Artsen laboratorium',
      DET: 'Datum/tijdstip afname materiaal/aanvraag',
      ART: 'Gegevens geadresseerde arts',
    },
    structure: `
UNH M1
ZKH M1
PID M1
PAD C1
BLG C1
ART C1
AFD M1
ARA C999
KOP C1
#1 M999
 DET M1
 IDE M1
 OPM C999
 #2 C999
  SEC C1
  #3 M999
   BEP M1
   OPB C999
 #4 C999
  NUB M1
  OPU C999
 COM C999
UNT M1`,
  },
  {
    type: 'MEDRAD',
    nl: 'Radiologiebericht',
    en: 'Radiology report',
    names: {
      AFD: 'Röntgenafdeling',
      ARA: 'Radiolooggegevens',
      DET: 'Datum/tijdstip bezoek radiologie',
      ART: 'Gegevens geadresseerde arts',
      CON: 'Algemene conclusie radiologie',
    },
    structure: `
UNH M1
ZKH M1
PID M1
PAD C1
ART C1
AFD M1
ARA M999
DET M1
KOP C1
VRG C999
OND M999
VRS M999
CON C999
ADD C999
UNT M1`,
  },
  {
    type: 'MEDMUT',
    nl: 'Mutatiebericht (opname, ontslag, overplaatsing)',
    en: 'Admission/discharge/transfer message',
    names: { ART: 'Gegevens geadresseerde arts' },
    structure: `
UNH M1
ZKH M1
ART C1
#1 M999
 PID M1
 PAD C1
 LOC M1
 DET M1
 SPE M1
 MUT M1
 OPN C1
 ONT C1
 ANO C1
UNT M1`,
  },
  {
    type: 'MEDREC',
    nl: 'Receptbericht',
    en: 'Prescription message',
    names: { ART: 'Gegevens uitschrijvende arts', APO: 'Gegevens ontvangende apotheek' },
    structure: `
UNH M1
ART M1
APO C1
PID M1
PAD M1
VPA C1
REC M1
#1 M999
 MIE C1
 MIT C1
 MID C999
 MIV C1
 MED M1
KTX C999
UNT M1`,
  },
  {
    type: 'MEDSPE',
    nl: 'Specialistenbrief',
    en: "Specialist's letter",
    structure: `
UNH M1
ART M2
SPE M1
ZKH C1
AFD C1
PID C1
PAD C1
DET C1
KOP C1
REF C1
TXT M999
CON C999
UNT M1`,
  },
  {
    type: 'MEDOVZ',
    nl: 'Overzichtsbericht (patiënten in het ziekenhuis)',
    en: 'Inpatient overview',
    names: { DET: 'Datum/tijdstip opmaak overzichtsbericht', ART: 'Gegevens geadresseerde arts' },
    structure: `
UNH M1
ZKH M1
DET M1
ART C1
#1 M999
 PID M1
 PAD C1
 LOC M1
 SPE M1
UNT M1`,
  },
  {
    type: 'MEDVRI',
    nl: 'Vrij bericht',
    en: 'Free text message',
    names: { DET: 'Datum/tijdstip opmaak vrij bericht' },
    structure: `
UNH M1
GGA M1
DET M1
PID C1
PAD C1
TXT M999
GGO C1
UNT M1`,
  },
  {
    type: 'MEDEHB',
    nl: 'EHBO-bericht',
    en: 'Emergency department message',
    names: { DET: 'Datum/tijdstip bezoek EHBO', ART: 'Gegevens geadresseerde arts' },
    structure: `
UNH M1
ZKH M1
AFZ M1
DET M1
PID M1
PAD C1
ART C1
TXT C999
UNT M1`,
  },
  {
    type: 'MEDSER',
    nl: 'Servicebericht (foutmelding interchange)',
    en: 'Service message (interchange error)',
    structure: `
UNH M1
IRE M1
#1 C999
 MRE M1
 #2 C999
  SER M1
  DER C999
TXT C999
UNT M1`,
  },
];

export const MESSAGES_3I: EdiMessageDef[] = MESSAGES.map((m) => {
  const segments: Record<string, EdiSegmentDef> = { UNH: UNH_3I, UNT };
  const struct = structure(m.structure);
  const tags = new Set<string>();
  const collect = (nodes: typeof struct) => {
    for (const n of nodes) {
      if (n.kind === 'segment') tags.add(n.tag);
      else collect(n.children);
    }
  };
  collect(struct);
  for (const tag of tags) {
    const def = SEGMENTS_3I[tag];
    if (!def) continue;
    const name = m.names?.[tag];
    segments[tag] = name ? { ...def, name } : def;
  }
  return {
    id: `${m.type}-1`,
    type: m.type,
    version: '1 (3i)',
    title: { nl: m.nl, en: m.en },
    family: '3i',
    source: SOURCE_3I,
    segments,
    structure: struct,
  };
});
