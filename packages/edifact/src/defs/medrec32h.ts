/**
 * MEDREC 3.2H, the Medisch Recept Afleverbericht (directory D.93A, controlling agency OZ).
 * Source (Nictiz, CC BY 4.0): Implementatiehandleiding Medisch Recept Afleverbericht 3.2H BSN
 * (december 2013). Segment layouts and usage letters as in the guide; code meanings are short
 * Dutch summaries. Code lists that refer to an external table (G-standaard, NHG, ICPC) are open:
 * the codes shown are examples and other values are not reported.
 * Corrected: the length of the authentication date (printed as an..3), and the second related
 * location composite of LOC (printed as C519; C553 in the directory).
 */
import { segment, structure } from './dsl.js';
import { UNH_IT } from './itn911.js';
import { UNT } from './service.js';
import type { EdiMessageDef, EdiSegmentDef } from './types.js';

const SOURCE_REC32H = 'Nictiz, Medisch Recept Afleverbericht 3.2H BSN (2013), CC BY 4.0';

/** The trigger segments S01–S08 share one layout; only S02 uses the processing indicator. */
function trigger(group: number): EdiSegmentDef {
  const used = group === 2 ? 'R' : 'N';
  return segment(
    `S0${group}`,
    `Segment group ${group} trigger`,
    `
C286 Sequence information C R
 1050 Sequence number an..6 M R # volgnummer binnen de groep, begint bij 1
 1159 Sequence number source, coded an..3 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
C529 Processing indicator C ${used}
 7365 Processing indicator, coded an..3 M ${used}${group === 2 ? ' {J=Ja;N=Nee}' : ''}
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 7187 Process type identification an..17 C N
C851 Segment group usage details C N
 9811 Segment group usage, coded an..3 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 9810 Segment group usage an..70 C N
`,
  );
}

const SEGMENTS: Record<string, EdiSegmentDef> = {
  UNH: UNH_IT('3', '2', 'REC32H', 'OZ'),

  BGM: segment(
    'BGM',
    'Beginning of message',
    `
C002 Document/message name C R
 1001 Document/message name, coded an..3 C R {DPM=Medisch recept afleverbericht}
 1131 Code list qualifier an..8 C D {MF=Message functions}
 3055 Code list responsible agency, coded an..3 C D
 1000 Document/message name an..35 C N
1004 Document/message number an..35 C R
1225 Message function, coded an..3 C D {1=Annulering;2=Aanvulling;4=Wijziging;9=Origineel}
4343 Response type, coded an..3 C O {AB=Ontvangstbevestiging gewenst;NA=Geen ontvangstbevestiging}
`,
  ),
  DTM: segment(
    'DTM',
    'Date/time/period',
    `
C507 Date/time/period M R
 2005 Date/time/period qualifier an..3 M R {137=Datum/tijd aanmaak bericht}
 2380 Date/time/period an..35 C R
 2379 Date/time/period format qualifier an..3 C R
`,
  ),
  RFF: segment(
    'RFF',
    'Reference',
    `
C506 Reference M R
 1153 Reference qualifier an..3 M R {AGO=Referentie verzender naar origineel bericht}
 1154 Reference number an..35 C R
 1156 Line number an..6 C N
 4000 Reference version number an..35 C N
`,
  ),
  S01: trigger(1),
  NAD: segment(
    'NAD',
    'Name and address',
    `
3035 Party qualifier an..3 M R {MS=Zender;MR=Ontvanger;BV=Contactpersoon}
C082 Party identification details C A
 3039 Party id identification an..17 M R # AGB-code van zender en ontvanger
 1131 Code list qualifier an..8 C D {CGP=Huisartsen;CMS=Medisch specialisten;PHA=Openbare apotheken;ZVI=Zorgverlenerinstantie}
 3055 Code list responsible agency, coded an..3 C D {VEK=Vektis}
C058 Name and address C N
 3124 Name and address line an..35 M N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
 3124 Name and address line an..35 C N
C080 Party name C D
 3036 Party name an..35 M R
 3036 Party name an..35 C O
 3036 Party name an..35 C O
 3036 Party name an..35 C O
 3036 Party name an..35 C N
 3045 Party name format, coded an..3 C O
C059 Street C N
 3042 Street and number/p.o. box an..35 M N
 3042 Street and number/p.o. box an..35 C N
 3042 Street and number/p.o. box an..35 C N
3164 City name an..35 C N
3229 Country sub-entity identification an..9 C N
3251 Postcode identification an..9 C N
3207 Country, coded an..3 C N
`,
  ),
  'ADR:g1': segment(
    'ADR',
    'Address',
    `
C817 Address usage C R
 3787 Address function, coded an..3 C R {WO=Werkadres}
 3785 Address type, coded an..3 C N
 3789 Address status, coded an..3 C N
C090 Address details C A
 3843 Address format, coded an..3 M R {1=Straat in component 1, huisnummer in component 2}
 3794 Address component an..35 M R
 3794 Address component an..35 C D
 3794 Address component an..35 C O
 3794 Address component an..35 C N
 3794 Address component an..35 C N
3164 City name an..35 C O
3251 Postcode identification an..9 C O
3207 Country, coded an..3 C O
C819 Country sub-entity details C N
 3229 Country sub-entity identification an..9 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3228 Country sub-entity an..35 C N
C517 Location identification C N
 3225 Place/location identification an..25 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3224 Place/location an..17 C N
`,
  ),
  CTA: segment(
    'CTA',
    'Contact information',
    `
3139 Contact function, coded an..3 C R {PRS=Contactpersoon}
C056 Department or employee details C R
 3413 Department or employee identification an..17 C N
 3412 Department or employee an..35 C R
`,
  ),
  COM: segment(
    'COM',
    'Communication contact',
    `
C076 Communication contact M R
 3148 Communication number an..25 M R
 3155 Communication channel qualifier an..3 M R {TE=Telefoon;FX=Fax;TEG=Telefoon bij geen gehoor;THE=Telefoon buiten werktijd}
`,
  ),
  'FTX:g1': segment(
    'FTX',
    'Free text',
    `
4451 Text subject qualifier an..3 M R {MA=E-mailadres;XF=X.400-adres}
4453 Text function, coded an..3 C N
C107 Text reference C N
 4441 Free text identification an..17 M N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
C108 Text literal C R
 4440 Free text an..70 C N
 4440 Free text an..70 C N
 4440 Free text an..70 C N
 4440 Free text an..70 C N
 4440 Free text an..70 C N
3453 Language, coded an..3 C N
`,
  ),
  S02: trigger(2),
  'RFF:g2': segment(
    'RFF',
    'Reference',
    `
C506 Reference M R
 1153 Reference qualifier an..3 M R {ACW=Referentie eerder recept;ROI=Receptnummer voorschrijver;SRI=Referentie receptaflevering}
 1154 Reference number an..35 C R
 1156 Line number an..6 C N
 4000 Reference version number an..35 C N
`,
  ),
  LOC: segment(
    'LOC',
    'Place/location identification',
    `
3227 Place/location qualifier an..3 M R {7=Plaats van aflevering}
C517 Location identification C R
 3225 Place/location identification an..25 C R {D=Uitdeelpost;H=Thuis;N=Verpleeghuis}
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3224 Place/location an..17 C O
C519 Related location one identification C N
 3223 Related place/location one identification an..25 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3222 Related place/location one an..70 C N
C553 Related location two identification C N
 3233 Related place/location two identification an..25 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3232 Related place/location two an..70 C N
5479 Relation, coded an..3 C N
`,
  ),
  'ADR:g2': segment(
    'ADR',
    'Address',
    `
C817 Address usage C R
 3787 Address function, coded an..3 C R {CO=Contactadres;NU=Verpleegadres;SLO=Adres monsterafname}
 3785 Address type, coded an..3 C N
 3789 Address status, coded an..3 C N
C090 Address details C A
 3843 Address format, coded an..3 M R {1=Straat in component 1, huisnummer in component 2}
 3794 Address component an..35 M R
 3794 Address component an..35 C D
 3794 Address component an..35 C O
 3794 Address component an..35 C N
 3794 Address component an..35 C N
3164 City name an..35 C D
3251 Postcode identification an..9 C R
3207 Country, coded an..3 C O
C819 Country sub-entity C N
 3229 Country sub-entity identification an..9 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3228 Country sub-entity an..35 C N
C517 Location identification C N
 3225 Place/location identification an..25 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3224 Place/location an..17 C N
`,
  ),
  S03: trigger(3),
  'RFF:g3': segment(
    'RFF',
    'Reference',
    `
C506 Reference M R
 1153 Reference qualifier an..3 M R {G1=Referentie naar segmentgroep 1}
 1154 Reference number an..35 M R
 1156 Line number an..6 C N
 4000 Reference version number an..35 C N
`,
  ),
  PNA: segment(
    'PNA',
    'Person name',
    `
3035 Party qualifier an..3 M R {PAT=Patiënt}
C206 Identification number C R
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D {PCL=Patiëntcodelijst}
 3055 Code list responsible agency, coded an..3 C D {LOC=Lokaal afgesproken}
 4405 Status, coded an..3 C N
3797 Name type, coded an..3 C N
3799 Name status, coded an..3 C N
C816 Name component details C R
 3835 Name component qualifier an..3 M R {NAN=Achternaam;NVV=Voorletters*voorvoegsels;NVN=Eerste voornaam;NEA=Achternaam echtgenoot;NEV=Voorvoegsels echtgenoot;NAG=Naamgebruik}
 3836 Name component an..70 C R
 3839 Name component status, coded an..3 C N
 3841 Name component original representation, coded an..3 C N
C816 Name component details C O
 3835 Name component qualifier an..3 M R {NAN=Achternaam;NVV=Voorletters*voorvoegsels;NVN=Eerste voornaam;NEA=Achternaam echtgenoot;NEV=Voorvoegsels echtgenoot;NAG=Naamgebruik}
 3836 Name component an..70 C R
 3839 Name component status, coded an..3 C N
 3841 Name component original representation, coded an..3 C N
C816 Name component details C O
 3835 Name component qualifier an..3 M R {NAN=Achternaam;NVV=Voorletters*voorvoegsels;NVN=Eerste voornaam;NEA=Achternaam echtgenoot;NEV=Voorvoegsels echtgenoot;NAG=Naamgebruik}
 3836 Name component an..70 C R
 3839 Name component status, coded an..3 C N
 3841 Name component original representation, coded an..3 C N
C816 Name component details C O
 3835 Name component qualifier an..3 M R {NAN=Achternaam;NVV=Voorletters*voorvoegsels;NVN=Eerste voornaam;NEA=Achternaam echtgenoot;NEV=Voorvoegsels echtgenoot;NAG=Naamgebruik}
 3836 Name component an..70 C R
 3839 Name component status, coded an..3 C N
 3841 Name component original representation, coded an..3 C N
C816 Name component details C O
 3835 Name component qualifier an..3 M R {NAN=Achternaam;NVV=Voorletters*voorvoegsels;NVN=Eerste voornaam;NEA=Achternaam echtgenoot;NEV=Voorvoegsels echtgenoot;NAG=Naamgebruik}
 3836 Name component an..70 C R
 3839 Name component status, coded an..3 C N
 3841 Name component original representation, coded an..3 C N
`,
  ),
  'ADR:g3': segment(
    'ADR',
    'Address',
    `
C817 Address usage C R
 3787 Address function, coded an..3 C R {HO=Woonadres}
 3785 Address type, coded an..3 C N
 3789 Address status, coded an..3 C N
C090 Address details C A
 3843 Address format, coded an..3 M R {1=Straat in component 1, huisnummer in component 2}
 3794 Address component an..35 M R
 3794 Address component an..35 C D
 3794 Address component an..35 C O
 3794 Address component an..35 C N
 3794 Address component an..35 C N
3164 City name an..35 C D
3251 Postcode identification an..9 C R
3207 Country, coded an..3 C O
C819 Country sub-entity C N
 3229 Country sub-entity identification an..9 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3228 Country sub-entity an..35 C N
C517 Location identification C N
 3225 Place/location identification an..25 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3224 Place/location an..17 C N
`,
  ),
  'DTM:g3': segment(
    'DTM',
    'Date/time/period',
    `
C507 Date/time/period M R
 2005 Date/time/period qualifier an..3 M R {329=Geboortedatum}
 2380 Date/time/period an..35 C R
 2379 Date/time/period format qualifier an..3 C R
`,
  ),
  PDI: segment(
    'PDI',
    'Person demographic information',
    `
3917 Sex, coded an..3 C R {0=Onbekend;1=Man;2=Vrouw;9=Niet gespecificeerd}
C085 Marital status details C R
 3913 Marital status, coded an..3 C R
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3912 Marital status an..35 C N
C101 Religion details C N
 3923 Religion, coded an..3 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 3922 Religion an..35 C N
`,
  ),
  GIR: segment(
    'GIR',
    'Related identification numbers',
    `
7297 Set identification qualifier an..3 M R {PAT=Patiëntidentificatie;REO=Referentie naar andere persoon/patiënt}
C206 Identification number M R
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D {PCL=Patiëntcodelijst}
 3055 Code list responsible agency, coded an..3 C D
 4405 Status, coded an..3 C N
C206 Identification number C O
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D
 3055 Code list responsible agency, coded an..3 C D
 4405 Status, coded an..3 C N
C206 Identification number C O
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D
 3055 Code list responsible agency, coded an..3 C D
 4405 Status, coded an..3 C N
C206 Identification number C O
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D
 3055 Code list responsible agency, coded an..3 C D
 4405 Status, coded an..3 C N
C206 Identification number C O
 7402 Identity number an..35 M R
 7405 Identity number qualifier an..3 C N
 3039 Party id identification an..17 C N
 1131 Code list qualifier an..8 C D
 3055 Code list responsible agency, coded an..3 C D
 4405 Status, coded an..3 C N
`,
  ),
  FCA: segment(
    'FCA',
    'Financial charges allocation',
    `
4471 Settlement, coded an..3 M R {00=Niet verzekerd;10=Particulier;40=AWBZ;60=Ziekenfonds;92=Basisverzekering;93=Aanvullende verzekering;94=Basis- en aanvullende verzekering;99=Onbekend}
C878 Charge/allowance account C R
 3434 Institution branch number an..17 M R
 1131 Code list qualifier an..8 C D {CI=Codelijst verzekeraars}
 3055 Code list responsible agency, coded an..3 C D {VEK=Vektis}
 3194 Account holder number an..17 C R
 6345 Currency, coded an..3 C N
`,
  ),
  S04: trigger(4),
  'CIN:g4': segment(
    'CIN',
    'Clinical information',
    `
6810 Clinical information qualifier an..3 M R {GRA=Groepsallergie;STA=Stofallergie;MAR=Marker (ruiter);CI=Contra-indicatie}
C836 Clinical information details C R
 6813 Clinical information identification an..17 M R
 1131 Code list qualifier an..8 C D {~KNMP=KNMP-nummer;HPK=Handelsproductcode;GPK=Generieke productcode;ICPC=ICPC;THE040=Thesaurus contra-indicaties;THE122=Thesaurus ongewenste groepen;REC750=Bestand 750 generieke namen;WCIA16=WCIA-tabel 16 (ruiters)}
 3055 Code list responsible agency, coded an..3 C D {ZI=Z-Index}
 6812 Clinical information an..70 C O
C837 Certainty details C N
 4803 Certainty, coded an..3 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 4802 Certainty an..35 C N
`,
  ),
  S05: trigger(5),
  LIN: segment(
    'LIN',
    'Line item',
    `
1082 Line item number n..6 M R
1229 Action request/notification, coded an..3 M R {AAN=Voorgeschreven medicament;AFL=Afgeleverd medicament;STP=Gestopt medicament}
C212 Item number identification C O
 7140 Item number an..35 C O
 7143 Item number type, coded an..3 C N
 1131 Code list qualifier an..8 C O
 3055 Code list responsible agency, coded an..3 C O
5495 Sub-line indicator, coded an..3 C N
1222 Configuration level n..2 C N
7083 Configuration, coded an..3 C N
`,
  ),
  'RFF:g5': segment(
    'RFF',
    'Reference',
    `
C506 Reference M R
 1153 Reference qualifier an..3 M R {G1=Referentie naar segmentgroep 1}
 1154 Reference number an..35 M R
 1156 Line number an..6 C N
 4000 Reference version number an..35 C N
`,
  ),
  'CIN:g5': segment(
    'CIN',
    'Clinical information',
    `
6810 Clinical information qualifier an..3 M R {~RRO=Reden van voorschrijven;DI=Ziektebeeld;CI=Contra-indicatie;LF=Leverfunctie;NF=Nierfunctie}
C836 Clinical information details C R
 6813 Clinical information identification an..17 M R
 1131 Code list qualifier an..8 C R {~ICPC=ICPC}
 3055 Code list responsible agency, coded an..3 C R
 6812 Clinical information an..70 C O
C837 Certainty details C N
 4803 Certainty, coded an..3 C N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
 4802 Certainty an..35 C N
`,
  ),
  'CLI:g5': segment(
    'CLI',
    'Clinical intervention',
    `
9919 Clinical intervention qualifier an..3 M R {MED=Medicatie;MAG=Magistrale receptuur;00=Enkelvoudig geneesmiddel (KNMP-nummer);01=Magistrale receptuur;99=Vrije tekst}
C827 Clinical intervention details C R
 9923 Clinical intervention identification an..17 C R
 1131 Code list qualifier an..8 C D {~KNMP=KNMP-nummer;GPK=Generieke productcode;PRK=Prescriptiecode;HPK=Handelsproductcode;KNMPROD=Productgroep KNMP}
 3055 Code list responsible agency, coded an..3 C D {ZI=Z-Index}
 9922 Clinical intervention an..70 C O
`,
  ),
  'QTY:g5': segment(
    'QTY',
    'Quantity',
    `
C186 Quantity details M R
 6063 Quantity qualifier an..3 M R {46=Aantal geleverde eenheden;143=Aantal nog toegestane herhalingen;AED=Totaal aantal afgeleverde eenheden}
 6060 Quantity n..15 M R
C848 Measurement unit details C R
 6411 Measure unit identification an..8 C R
 1131 Code list qualifier an..8 C D {~THE002=Thesaurus basiseenheden}
 3055 Code list responsible agency, coded an..3 C D {ZI=Z-Index}
 6410 Measurement unit an..35 C O
`,
  ),
  'FTX:g5': segment(
    'FTX',
    'Free text',
    `
4451 Text subject qualifier an..3 M R {CHR=Chronisch gebruik;AAN=Vrije tekst}
4453 Text function, coded an..3 C N
C107 Text reference C N
 4441 Free text identification an..17 M N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
C108 Text literal C O
 4440 Free text an..70 M R
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
3453 Language, coded an..3 C N
`,
  ),
  'DTM:g5': segment(
    'DTM',
    'Date/time/period',
    `
C507 Date/time/period M R
 2005 Date/time/period qualifier an..3 M R {7=Startdatum inname;36=Berekende einddatum;206=Stopdatum inname}
 2380 Date/time/period an..35 C R
 2379 Date/time/period format qualifier an..3 C R
`,
  ),
  S06: trigger(6),
  'CLI:g6': segment(
    'CLI',
    'Clinical intervention',
    `
9919 Clinical intervention qualifier an..3 M R {SUB=Magistraal subcomponent}
C827 Clinical intervention details C R
 9923 Clinical intervention identification an..17 C R
 1131 Code list qualifier an..8 C D {~KNMP=KNMP-nummer;GPK=Generieke productcode;PRK=Prescriptiecode;HPK=Handelsproductcode;KNMPROD=Productgroep KNMP}
 3055 Code list responsible agency, coded an..3 C D {ZI=Z-Index}
 9922 Clinical intervention an..70 C O
`,
  ),
  'QTY:g6': segment(
    'QTY',
    'Quantity',
    `
C186 Quantity details M R
 6063 Quantity qualifier an..3 M R {46=Aantal geleverde eenheden;AED=Totaal aantal afgeleverde eenheden}
 6060 Quantity n..15 M R
C848 Measurement unit details C R
 6411 Measure unit identification an..8 C R
 1131 Code list qualifier an..8 C D {~THE002=Thesaurus basiseenheden}
 3055 Code list responsible agency, coded an..3 C D {ZI=Z-Index}
 6410 Measurement unit an..35 C O
`,
  ),
  SPE: segment(
    'SPE',
    'Specimen description',
    `
C831 Specimen type details C R
 7859 Specimen type, coded an..3 C R
 1131 Code list qualifier an..8 C D {~GFV=Farmaceutische vorm (G-standaard);WCC=WCC-codelijst farmaceutische vorm}
 3055 Code list responsible agency, coded an..3 C D {CSI=CSIZ;ZI=Z-Index}
 7858 Specimen type an..35 C O
7861 Specimen collection indicator, coded an..3 C N
`,
  ),
  'FTX:g6': segment(
    'FTX',
    'Free text',
    `
4451 Text subject qualifier an..3 M R {MAG=Magistrale tekst;MD=Nadere specificatie geneesmiddel;MR=Nadere specificatie magistrale receptuur}
4453 Text function, coded an..3 C N
C107 Text reference C N
 4441 Free text identification an..17 M N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
C108 Text literal C O
 4440 Free text an..70 M R
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
3453 Language, coded an..3 C N
`,
  ),
  S07: trigger(7),
  DSG: segment(
    'DSG',
    'Dose administration',
    `
7876 Dosage qualifier an..3 M R {A=Doseereenheid;B=Aanvullende informatie;T=Tijdseenheid;X=Frequentie (keer per tijdseenheid);Y=Aantal eenheden per keer}
C838 Dosage details C R
 7879 Dosage identification an..8 C R
 1131 Code list qualifier an..8 C D
 3055 Code list responsible agency, coded an..3 C D {~NHG=NHG}
 7878 Dosage an..70 C O
`,
  ),
  'FTX:g7': segment(
    'FTX',
    'Free text',
    `
4451 Text subject qualifier an..3 M R {DOS=Dosering en toediening}
4453 Text function, coded an..3 C N
C107 Text reference C N
 4441 Free text identification an..17 M N
 1131 Code list qualifier an..8 C N
 3055 Code list responsible agency, coded an..3 C N
C108 Text literal C O
 4440 Free text an..70 M R
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
 4440 Free text an..70 C O
3453 Language, coded an..3 C N
`,
  ),
  S08: trigger(8),
  AUT: segment(
    'AUT',
    'Authentication result',
    `
9280 Validation result an..35 M R
9282 Validation key identification an..35 C N
`,
  ),
  'DTM:g8': segment(
    'DTM',
    'Date/time/period',
    `
C507 Date/time/period M R
 2005 Date/time/period qualifier an..3 M R {187=Datum/tijd authenticatie}
 2380 Date/time/period an..35 C R
 2379 Date/time/period format qualifier an..3 C R
`,
  ),
  UNT,
};

export const REC32H: EdiMessageDef = {
  id: 'MEDREC-3.2H',
  type: 'MEDREC',
  version: '3.2H',
  title: { nl: 'Medisch recept afleverbericht', en: 'Medication dispense message' },
  family: 'un',
  source: SOURCE_REC32H,
  unh: { version: '3', release: '2', agency: 'OZ', assoc: 'REC32H' },
  segments: SEGMENTS,
  structure: structure(`
UNH M1
BGM M1
DTM M1
RFF C9
#1 M9
 S01 M1
 NAD M1
 ADR:g1 C1
 CTA C1
 COM C4
 FTX:g1 C2
#2 M999
 S02 M1
 RFF:g2 M9
 LOC C1
 ADR:g2 C1
 #3 M1
  S03 M1
  RFF:g3 C1
  PNA M1
  ADR:g3 C1
  DTM:g3 M1
  PDI C1
  GIR C9
  FCA C1
 #4 C1
  S04 M1
  CIN:g4 C99
 #5 M99
  S05 M1
  LIN M1
  RFF:g5 C1
  CIN:g5 C1
  CLI:g5 C9
  QTY:g5 C2
  FTX:g5 C2
  DTM:g5 C3
  #6 C99
   S06 M1
   CLI:g6 C9
   QTY:g6 C1
   SPE C1
   FTX:g6 C1
  #7 M3
   S07 M1
   DSG C13
   FTX:g7 C1
 #8 C1
  S08 M1
  AUT M1
  DTM:g8 C1
UNT M1`),
};
