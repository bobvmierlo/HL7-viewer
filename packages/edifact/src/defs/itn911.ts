/**
 * Dutch care messages on the EDIFACT 91.1 directory (controlling agency IT): MEDSPE 3.1,
 * MEDSPE 3.3 and MEDMUT 3.1. Sources (Nictiz, CC BY 4.0):
 * - Specialistenbrief-bericht 3.1 BSN (juli 2010)
 * - Huisartsenbrief en specialistenbrief bericht 3.3 BSN (april 2008)
 * - Patiëntmutatie-bericht 3.1 BSN (februari 2008)
 * Only the segments and elements these messages use, with the codes the guides list.
 * Notes (#) are short Dutch summaries of the guides' implementation rules.
 * Two evident misprints in the 3.3 guide are corrected: the PID composite C082 (printed as 3148)
 * and the length of name components H011 (printed as an..3; an..35 as in 3.1 and 91.1).
 */
import { segment, structure, variant } from './dsl.js';
import { UNH as UN_UNH, UNT } from './service.js';
import type { EdiMessageDef, EdiSegmentDef } from './types.js';

const SOURCE_SPE31 = 'Nictiz, Specialistenbrief-bericht 3.1 BSN (2010), CC BY 4.0';
const SOURCE_SPE33 =
  'Nictiz, Huisartsenbrief en specialistenbrief bericht 3.3 BSN (2008), CC BY 4.0';
const SOURCE_MUT31 = 'Nictiz, Patiëntmutatie-bericht 3.1 BSN (2008), CC BY 4.0';

const BGM = segment(
  'BGM',
  'Beginning of message',
  `
C002 Document/message name C R
 1001 Document/message name, coded an..3 C R
 1131 Code list qualifier an..3 C D {MF=Message functions}
 3055 Code list responsible agency, coded an..3 C D
 1000 Document/message name an..35 C N
1004 Document/message number an..35 C A # identificatie van het bericht
1225 Message function, coded an..3 C O
4343 Response type, coded an..3 C O {~AB=Ontvangstbevestiging gewenst;NA=Geen ontvangstbevestiging}
`,
);

const DTM = segment(
  'DTM',
  'Date/time/period',
  `
C507 Date/time/period M R
 2005 Date/time/period qualifier an..3 M R {137=Datum/tijd aanmaak bericht}
 2380 Date/time/period an..35 C R
 2379 Date/time/period format qualifier an..3 C R {102=EEJJMMDD;203=EEJJMMDDUUMM}
`,
);

const RFF = segment(
  'RFF',
  'Reference',
  `
C506 Reference M R
 1153 Reference qualifier an..3 M R {MRE=Referentie eerder bericht}
 1154 Reference number an..35 C R
 1156 Line number an..6 C O
`,
);

const NAD = segment(
  'NAD',
  'Name and address',
  `
3035 Party qualifier an..3 M R
C082 Party identification details C A
 3039 Party identification an..17 M R # identificatiecode partij
 1131 Code list qualifier an..3 C D {~CGP=Codelijst huisartsen;CHO=Codelijst ziekenhuizen;CMS=Codelijst medisch specialisten;HOS=Codelijst ziekenhuizen}
 3055 Code list responsible agency, coded an..3 C D {~LOC=Lokaal afgesproken;SIG=SIG Zorginformatie;VEK=Vektis;WCC=WCC}
C058 Name and address C N
 3124 Name and address line an..35 M N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
C080 Party name C D
 3036 Party name an..35 M R # achternaam (significant deel) of naam organisatie
 3036 Party name an..35 C O # voorletters * voorvoegsel, of vervolg naam organisatie
 3036 Party name an..35 C O # eerste voornaam
C059 Street C R
 3042 Street and number/p.o. box an..35 M R # straatnaam, Postbus of Antwoordnummer
 3042 Street and number/p.o. box an..35 C D # huisnummer * toevoeging, of postbusnummer
 3042 Street and number/p.o. box an..35 C D # locatieomschrijving
3164 City name an..35 C R # woonplaats
3229 Country sub-entity identification an..9 C N
3251 Postcode identification an..9 C R # postcode
3207 Country, coded an..3 C O # landcode (ISO 3166 alpha-2)
`,
);

/** NAD of the patient: BSN in 3039, address in C059 and onwards, no name. */
const NAD_PAT = variant(NAD, {
  '1': { codes: { PAT: 'Patiënt' } },
  '2': { usage: 'A' },
  '2.1': { note: 'burgerservicenummer (BSN)' },
  '2.2': { usage: 'N', codes: {} },
  '2.3': { usage: 'N', codes: {} },
  '4': { usage: 'N' },
  '4.1': { usage: 'N', note: '' },
  '4.2': { usage: 'N', note: '' },
  '4.3': { usage: 'N', note: '' },
});

const CTA = segment(
  'CTA',
  'Contact information',
  `
3139 Contact function, coded an..3 C R {~AFD=Afdeling;ICO=Informatiecontact}
C056 Department or employee details C A
 3413 Department or employee identification an..17 C D
 3412 Department or employee an..35 C D # naam afdeling of contactpersoon
`,
);

const COM = segment(
  'COM',
  'Communication contact',
  `
C076 Communication contact M R
 3148 Communication number an..25 M R
 3155 Communication channel qualifier an..3 M R {~EM=E-mail;FX=Fax;TE=Telefoon}
`,
);

const PID = segment(
  'PID',
  'Person identification',
  `
3035 Party qualifier an..3 M R {PAT=Patiënt}
C082 Party identification details C A
 3039 Party identification an..17 M R # lokaal patiëntnummer
 1131 Code list qualifier an..3 C D {PCL=Patiëntcodelijst}
 3055 Code list responsible agency, coded an..3 C A {LOC=Lokaal afgesproken}
HC05 Person name C R
 H009 Name format qualifier an..3 M R {100=Achternaam, voorletters, voorvoegsels, voornaam}
 H011 Name component an..35 C R # achternaam (significant deel)
 H011 Name component an..35 C D # voorletters
 H011 Name component an..35 C D # voorvoegsels
 H011 Name component an..35 C O # eerste voornaam
 H011 Name component an..35 C D # achternaam echtgenoot
 H011 Name component an..35 C D # voorvoegsels echtgenoot
 H011 Name component an..35 C N
HC06 Sex details C R
 H013 Sex, coded an..3 C R {0=Onbekend;1=Man;2=Vrouw;9=Niet gespecificeerd}
 1131 Code list qualifier an..3 C N
 3055 Code list responsible agency, coded an..3 C N
 H014 Sex an..35 C N
HC07 Titled details C O
 H015 Titled, coded an..3 C O # burgerlijke staat
 1131 Code list qualifier an..3 C N
 3055 Code list responsible agency, coded an..3 C N
 H016 Titled an..35 C N
`,
);

const FTX = segment(
  'FTX',
  'Free text',
  `
4451 Text subject qualifier an..3 M R
4453 Text function, coded an..3 C D {1=Tekst voor later gebruik;2=Tekst in plaats van ontbrekende code;3=Tekst voor direct gebruik}
C107 Text reference C N
 4441 Free text, coded an..3 M N
 1131 Code list qualifier an..3 C N
 3055 Code list responsible agency, coded an..3 C N
C108 Text literal C R
 4440 Free text an..70 M R
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
3453 Language, coded an..3 C N
`,
);

const DIA = segment(
  'DIA',
  'Diagnosis',
  `
H001 Diagnosis qualifier an..3 C R
HC01 Diagnosis details C A
 H002 Diagnosis identifier an..17 C D # diagnosecode
 1131 Code list qualifier an..3 C D {~IC1=ICD-10 (WCC);ICD=ICD-9 (WCC);ICP=ICPC (NHG)}
 3055 Code list responsible agency, coded an..3 C D {~CSI=CSIZ;NHG=NHG;WCC=WCC}
 H003 Diagnosis an..35 C A # diagnose in tekst
 H003 Diagnosis an..35 C A # diagnose in tekst
`,
);

const AUT = segment(
  'AUT',
  'Authentication result',
  `
9280 Validation result an..35 M R # equivalent van de elektronische handtekening
9282 Validation key identification an..35 C N
`,
);

const LOC = segment(
  'LOC',
  'Place/location identification',
  `
3227 Place/location qualifier an..3 M R {HOS=Ziekenhuis;DST=Bestemming}
C517 Location identification C D # alleen bij overplaatsing naar een andere instelling
 3225 Place/location identification an..25 C D
 1131 Code list qualifier an..3 C D {~HOS=Codelijst ziekenhuizen}
 3055 Code list responsible agency, coded an..3 C D
 3224 Place/location an..17 C N
C519 Related location one identification C R # actuele locatie
 3223 Related place/location one identification an..25 C N
 1131 Code list qualifier an..3 C N
 3055 Code list responsible agency, coded an..3 C N
 3222 Related place/location one an..70 C R # afdeling/bed
C553 Related location two identification C O # oude locatie bij overplaatsing
 3233 Related place/location two identification an..25 C N
 1131 Code list qualifier an..3 C N
 3055 Code list responsible agency, coded an..3 C N
 3232 Related place/location two an..70 C O # afdeling/bed
5479 Relation, coded an..3 C N
`,
);

const dtm = (
  codes: Record<string, string>,
  formats: Record<string, string> = { '102': 'EEJJMMDD', '203': 'EEJJMMDDUUMM' },
) => variant(DTM, { '1.1': { codes }, '1.3': { codes: formats } });

export const UNH_IT = (version: string, release: string, assoc: string, agency = 'IT') =>
  variant(UN_UNH, {
    '2.2': { codes: { [version]: version === 'D' ? 'Draft' : `Versie ${version}` } },
    '2.3': { codes: { [release]: release === '911' ? 'Directory 91.1' : `Release ${release}` } },
    '2.4': { codes: { [agency]: 'Nederlandse zorgberichten' } },
    '2.5': { codes: { [assoc]: '' } },
  });

// ---------------------------------------------------------------- MEDSPE 3.1

const SPE31: EdiMessageDef = {
  id: 'MEDSPE-3.1',
  type: 'MEDSPE',
  version: '3.1',
  title: { nl: 'Specialistenbrief', en: "Specialist's letter" },
  family: 'un',
  source: SOURCE_SPE31,
  unh: { version: '3', release: '911', agency: 'IT', assoc: 'SPE31' },
  segments: {
    UNH: UNH_IT('3', '911', 'SPE31'),
    UNT,
    BGM: variant(BGM, {
      '1.1': { codes: { SPE: 'Specialistenbrief' } },
      '1.3': { codes: { ITN: 'ITN' } },
      '3': { codes: { '2': 'Aanvulling op eerder bericht', '31': 'Kopie van eerder bericht' } },
    }),
    DTM: dtm({ '137': 'Datum/tijd verzending' }),
    RFF,
    NAD: variant(NAD, {
      '1': {
        codes: { SEN: 'Verzender (medisch specialist)', REC: 'Ontvanger', CC: 'Kopiehouder' },
      },
    }),
    CTA,
    COM,
    PID,
    'DTM:g2': dtm({ BTH: 'Geboortedatum' }, { '102': 'EEJJMMDD' }),
    'RFF:g2': variant(RFF, {
      '1.1': { codes: { PRE: 'Patiëntreferentie', REO: 'Referentie naar andere persoon/patiënt' } },
    }),
    'NAD:g2': NAD_PAT,
    FTX: variant(FTX, { '1': { codes: { GRM: 'Algemene opmerkingen' } } }),
    'DTM:g3': dtm({ DTT: 'Datum/tijd behandeling', DTR: 'Datum/tijd rapportage' }),
    DIA: variant(DIA, {
      '1': { codes: { CLI: 'Klinische diagnose', PRE: 'Voorlopige diagnose' } },
    }),
    'DTM:g4': dtm({ DTD: 'Datum diagnose' }, { '102': 'EEJJMMDD' }),
    AUT,
    'DTM:g5': dtm({ '187': 'Datum/tijd authenticatie' }),
  },
  structure: structure(`
UNH M1
BGM M1
DTM M9
RFF C9
#1 M9
 NAD M1
 CTA C1
 COM C9
#2 M1
 PID M1
 DTM:g2 M1
 RFF:g2 C9
 NAD:g2 C1
#3 M999
 FTX M1
 DTM:g3 C1
#4 C9
 DIA M1
 DTM:g4 C1
#5 C1
 AUT M1
 DTM:g5 C1
UNT M1`),
};

// ---------------------------------------------------------------- MEDSPE 3.3

const PARTIES_33 = {
  SPE: 'Specialist/behandelaar',
  OPR: 'Operateur',
  SPR: 'Specialistengroep',
  ZKH: 'Ziekenhuis',
  HAR: 'Zelfstandige huisarts',
  HPR: 'Huisartsengroepspraktijk',
  SHA: 'Huisarts in groepspraktijk (verwijzer)',
  SAS: 'Huisarts-assistent (verwijzer)',
  SWA: 'Waarnemend huisarts (verwijzer)',
  CHA: 'Huisarts als kopie-ontvanger',
  CAS: 'Huisarts-assistent als kopie-ontvanger',
  CWA: 'Waarnemer als kopie-ontvanger',
};

const SPE33: EdiMessageDef = {
  id: 'MEDSPE-3.3',
  type: 'MEDSPE',
  version: '3.3',
  title: { nl: 'Huisartsen- en specialistenbrief', en: "GP and specialist's letter" },
  family: 'un',
  source: SOURCE_SPE33,
  unh: { version: 'D', release: '911', agency: 'IT', assoc: 'SPE33' },
  segments: {
    UNH: UNH_IT('D', '911', 'SPE33'),
    UNT,
    BGM: variant(BGM, {
      '1.1': { codes: { HUI: 'Huisartsenbrief', SPE: 'Specialistenbrief' } },
      '1.3': { codes: { CSI: 'CSIZ' } },
      '3': { codes: { '9': 'Origineel' } },
    }),
    DTM: dtm({ '137': 'Datum/tijd aanmaak bericht' }, { '203': 'EEJJMMDDUUMM' }),
    RFF,
    NAD: variant(NAD, { '1': { codes: PARTIES_33 } }),
    CTA,
    COM,
    PID: variant(PID, {
      '4.1': {
        codes: {
          '01': 'Gehuwd',
          '02': 'Gescheiden',
          '03': 'Ongehuwd',
          '04': 'Samenwonend',
          '06': 'Weduwe/weduwnaar',
          '90': 'Onbekend',
          '99': 'Anders',
        },
      },
    }),
    'DTM:g2': dtm({ BTH: 'Geboortedatum' }, { '102': 'EEJJMMDD' }),
    'RFF:g2': variant(RFF, {
      '1.1': {
        codes: {
          SPE: 'Specialistenbrief algemeen',
          EER: 'Polikliniek eerste brief',
          VVG: 'Polikliniek vervolgbrief',
          AFR: 'Polikliniek afrondingsbrief',
          EHB: 'Eerste-hulpbrief',
          OPN: 'Kliniek opnamebrief',
          OPE: 'Operatiebrief',
          OVP: 'Kliniek overplaatsingsbrief',
          ONT: 'Kliniek ontslagbrief',
          DAG: 'Dagopnamebrief',
          OVL: 'Overlijdensbrief',
          KRT: 'Huisartsenbrief kort',
          UIT: 'Huisartsenbrief uitgebreid',
          ZVN: 'Verzekering: naam verzekeraar',
          ZVP: 'Verzekering: polisnummer',
          ZVS: 'Verzekering: soort verzekering',
        },
      },
      '1.2': { usage: 'D' },
      '1.3': { usage: 'N' },
    }),
    'NAD:g2': NAD_PAT,
    FTX: variant(FTX, { '1': { note: 'tekstrubriek (COSIM/NHG-lijst)' } }),
    'DTM:g3': dtm({ '7': 'Datum/tijd bij de tekstrubriek' }, { '203': 'EEJJMMDDUUMM' }),
    DIA: variant(DIA, {
      '1': {
        codes: {
          HAR: 'Zelfstandige huisarts',
          SHA: 'Huisarts uit groepspraktijk',
          SAS: 'Huisarts-assistent',
          SWA: 'Waarnemend huisarts',
          SPE: 'Specialist/behandelaar',
          OPR: 'Operateur',
        },
      },
      '2.1': { id: 'H005', name: 'Diagnosis identifier, coded' },
    }),
    'DTM:g4': dtm({ DTD: 'Datum/tijd diagnose' }),
    AUT,
    'DTM:g5': dtm({ '187': 'Datum/tijd authenticatie' }),
  },
  structure: SPE31.structure,
};

// ---------------------------------------------------------------- MEDMUT 3.1

const MUT31: EdiMessageDef = {
  id: 'MEDMUT-3.1',
  type: 'MEDMUT',
  version: '3.1',
  title: { nl: 'Patiëntmutatiebericht', en: 'Patient admission/discharge/transfer message' },
  family: 'un',
  source: SOURCE_MUT31,
  unh: { version: '3', release: '911', agency: 'IT', assoc: 'MUT31' },
  segments: {
    UNH: UNH_IT('3', '911', 'MUT31'),
    UNT,
    BGM: variant(BGM, {
      '1.1': { codes: { ADM: 'Opname', TRA: 'Overplaatsing', OVV: 'Overzicht', DIS: 'Ontslag' } },
      '1.3': { codes: { ITN: 'ITN' } },
      '3': { codes: { '2': 'Aanvulling op eerder bericht', '31': 'Kopie van eerder bericht' } },
    }),
    DTM: dtm({ '137': 'Datum/tijd verzending' }),
    RFF,
    NAD: variant(NAD, {
      '1': { codes: { SEN: 'Verzender', REC: 'Ontvanger', CC: 'Kopiehouder' } },
    }),
    CTA,
    COM,
    PID,
    'DTM:g2': dtm({ BTH: 'Geboortedatum', MDT: 'Mutatiedatum' }),
    'RFF:g2': variant(RFF, { '1.1': { codes: { PRE: 'Patiëntreferentie' } } }),
    LOC,
    'NAD:g2': NAD_PAT,
    'CTA:g2': CTA,
    'COM:g2': COM,
    'FTX:g2': variant(FTX, {
      '1': { codes: { ADM: 'Opname', TRA: 'Overplaatsing', GRM: 'Algemene opmerkingen' } },
    }),
    AUT,
    'DTM:g3': dtm({ '187': 'Datum/tijd authenticatie' }),
  },
  structure: structure(`
UNH M1
BGM M1
DTM M9
RFF C9
#1 M9
 NAD M1
 CTA C1
 COM C9
#2 M999
 PID M1
 DTM:g2 M2
 RFF:g2 C9
 LOC C2
 NAD:g2 C1
 CTA:g2 C1
 COM:g2 C9
 FTX:g2 C9
#3 C1
 AUT M1
 DTM:g3 C1
UNT M1`),
};

export const MESSAGES_ITN911: EdiMessageDef[] = [SPE31, SPE33, MUT31];
export const SEGMENTS_ITN911: Record<string, EdiSegmentDef> = {
  BGM,
  DTM,
  RFF,
  NAD,
  CTA,
  COM,
  PID,
  FTX,
  DIA,
  AUT,
  LOC,
};
