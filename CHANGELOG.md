# Changelog

Alle noemenswaardige wijzigingen. Versies volgen [Semantic Versioning](https://semver.org/lang/nl/).

## [0.16.2] - 2026-12-29

### Hersteld

- Een bestand met een extreem lange verwijzing, adresregel of waarde kon de pagina bij FHIR, CDA en DICOM
  seconden laten vastlopen. Gevonden door de codecontrole van GitHub (CodeQL).

## [0.16.1] - 2026-12-27

### Hersteld

- De beheerpagina was niet te openen achter een login van Cloudflare Access: na het inloggen verscheen de
  gewone site.
- Bouwgereedschap (`glob`, `minimatch`) bijgewerkt vanwege bekende kwetsbaarheden. De site zelf gebruikt
  dit niet.

## [0.16.0] - 2026-12-27

Verbeteringen naar aanleiding van een eigen beveiligingstest.

### Toegevoegd

- **Anonimiseren meldt wat het niet aanpast**: Z-segmenten en andere onbekende segmenten, documenten en
  gecodeerde waarden in OBX-5, klinische informatie, diagnoses, en in FHIR en CDA bijlagen, titels en
  uitslagen in tekst.
- Een foutpagina met een knop om zonder eigen profielen verder te gaan, in plaats van een leeg scherm.
- [Uitleg voor zelf hosten](docs/EIGEN-HOSTING.md), ook in de zip, met de beveiligingsheaders voor nginx, IIS
  en Apache.
- `security.txt`, en bij elke release een controleerbare herkomstverklaring.

### Gewijzigd

- **Anonimiseren** vervangt meer: een geldig BSN overal in het bericht, titels en achtervoegsels van
  namen, geboorteplaats, werkgever en meer velden van NK1, GT1, IN1 en IN2; in FHIR het polisnummer en
  verwijzingen naar een patiënt buiten het bericht; in CDA contactpersonen en informanten.
- De banner over persoonsgegevens ziet ook een BSN in een Z-segment of vrije tekst.
- Eigen profielen worden bij het importeren volledig gecontroleerd. Een profiel met fouten, of met een patroon
  als `(a+)+` dat de pagina kan laten vastlopen, wordt geweigerd.
- De CSP staat ook in de pagina's zelf, zodat een kopie op een eigen server beschermd is.
- De uitleg over privacy zegt preciezer wat de browser tegenhoudt. WebRTC staat uit.
- Beheerpagina: uitloggen beëindigt de login ook op de server, een login geldt 7 dagen, en inloggen,
  feedback en de bezoektelling zijn begrensd per minuut.
- Het feedbackformulier herkent een BSN in meer schrijfwijzen, ook in het e-mailveld.

### Hersteld

- Een bewerkt DICOM-bestand of een JSON-bestand met heel veel sleutels liet de pagina vastlopen.
- _ACK genereren_ gaf een leeg scherm bij een letter als scheidingsteken.
- De export naar XML nam ongeldige namen uit het bericht over als XML-element.

## [0.15.0] - 2026-12-26

### Toegevoegd

- **HL7-versie kiezen**: controleer een HL7 v2-bericht tegen een andere versie dan die in MSH-12, met de
  keuzelijst in de samenvatting. Het bericht zelf verandert niet.
- **Berichtstructuur (MSH-9.3)**: een melding als die ontbreekt, met de structuur waartegen dan is
  gecontroleerd, en een waarschuwing als die niet bij het berichttype past, zoals `ADT^A01^ORU_R01`.
- **Scheidingstekens (MSH-2)**: ontbrekende, dubbele of ongeldige scheidingstekens geven één duidelijke
  fout in plaats van losse vervolgmeldingen of geen melding.
- **Meer voorbeelden**: FHIR ImagingStudy (CT thorax), een radiologieaanvraag met onderzoek en verslag,
  een recept, een allergie en een foutantwoord; een radiologieverslag in CDA; en in HL7 v3 het antwoord
  op een zoekvraag en een ontvangstbevestiging.

### Gewijzigd

- **Twee kolommen**: meldingen en details staan op een breed scherm rechts naast het bericht en blijven
  in beeld bij het scrollen. De pagina gebruikt meer van de schermbreedte. Op een smal scherm staat
  alles nog onder elkaar.
- **Vergelijken** koppelt herhaalde segmenten op inhoud, zoals de code in OBX-3. Eén ontbrekende uitslag
  is nu één verschil en verschuift de rest niet meer. Volgnummers die alleen daardoor opschuiven, tellen
  niet als verschil.
- Het voorbeeld van een radiologie-order noemt de berichtstructuur in MSH-9.3.

## [0.14.2] - 2026-12-25

### Gewijzigd

- De HL7 v2-definities komen nu uit `hl7v2-dictionary` 2.4.4 (was 2.3.6). De inhoud is gelijk gebleven.
- Gebruikte pakketten bijgewerkt, waaronder CodeMirror en i18next.

## [0.14.1] - 2026-12-25

### Gewijzigd

- **DICOM** volgt nu editie 2026e van PS3.6 (was 2026d): de tag _Total Number of Frames in Concatenation_
  (0020,9168) is nieuw, en (0010,0047), (0014,4106) en (0014,6025) mogen nog maar één waarde hebben.

## [0.14.0] - 2026-12-25

### Toegevoegd

- **Nederlandse FHIR-profielen**: noemt een FHIR-bericht in `meta.profile` een nl-core-profiel van Nictiz
  (zibs 2020, FHIR R4), dan wordt het ook daartegen gecontroleerd: verplichte onderdelen, aantallen,
  datatypes en vaste waarden. Bij elke melding staat het profiel. Codelijsten van de profielen, zoals
  SNOMED CT, en regels tussen velden worden niet gecontroleerd. Een onbekend profiel wordt gemeld.
- **Wat is gecontroleerd**: bij een FHIR-bericht staat nu wat er is gecontroleerd (basis van FHIR R4 en
  Nederlandse profielen) en dat uitwisselbaarheid niet aan één bericht is te beoordelen.

### Gewijzigd

- De FHIR-voorbeelden met een patiënt voldoen aan nl-core-Patient.

### Hersteld

- Lange paden in de lijst met meldingen lopen niet meer over de tekst heen.

## [0.13.0] - 2026-12-24

### Toegevoegd

- **Naslag van FHIR R4**: alle resources, datatypes en codelijsten, met per element het aantal, het
  datatype en de omschrijving, en waar een datatype of codelijst wordt gebruikt.
- **Naslag van DICOM**: alle tags (VR, VM, naam, wel of niet vervallen) en geregistreerde UID's, met zoeken
  op tag, UID of naam.
- Vanuit een element van een FHIR-bericht of DICOM-bestand open je de definitie in de naslag. Elke
  definitie heeft een eigen adres, zoals `/naslag/fhir/resource/Patient`.

### Hersteld

- De release-workflow bouwt de offline versie vóór de tests die haar openen; daardoor mislukte hij bij
  v0.12.0.

## [0.12.0] - 2026-12-23

### Toegevoegd

- **FHIR R4** (JSON en XML): boom met uitleg per element, samenvatting, lijst van resources in een
  Bundle en doorklikken op verwijzingen. Gecontroleerd worden elementen, datatypes, verplichte velden en
  vaste codelijsten; niet de FHIR-profielen, zoals de zibs. Waarden bewerken en anonimiseren kan ook.
- **CDA en HL7 v3**: boom, samenvatting en de leesbare tekst van een document, ook binnen een
  SOAP-envelop. Alleen om te bekijken: de XML en BSN's worden gecontroleerd, de standaard zelf niet.
- **DICOM**: open een bestand en zie elke tag met naam, waarde en betekenis, met zoeken op tag, naam of
  waarde. Alleen de header, geen beelden.
- **Bestand openen** met de knop _Bestand openen…_ of door het op de pagina te slepen, voor alle
  formaten. Het bestand wordt in je browser gelezen en nergens naartoe gestuurd.
- Voorbeelden van deze formaten. Het feedbackformulier herkent er ook patiëntgegevens uit.

### Gewijzigd

- De themakeuze bovenaan heet nu _Thema: automatisch_, _licht_ of _donker_, zodat duidelijk is wat je
  kiest. Automatisch volgt de instelling van je browser of computer.

### Hersteld

- Wie zijn computer op donker heeft staan, ziet bij het openen niet eerst een witte pagina. Ook
  zonder JavaScript volgen de pagina's nu die instelling.
- Na het bewerken van een waarde blijft die geselecteerd in de boom.
- **Offline versie**: het HTML-bestand bij de releases v0.9.0 tot en met v0.11.2 startte niet, omdat de
  browser het eigen script weigerde. Download deze versie als je dat bestand gebruikt.

## [0.11.2] - 2026-12-23

### Gewijzigd

- De tekst "Over Interop Viewer" is herschreven en staat weer in de eigen, rustige stijl van de site:
  wat je ermee kunt, wat er met je bericht gebeurt en voor wie het is. De privacyuitleg onder het
  invoerveld is weer gewone tekst.

## [0.11.1] - 2026-12-23

### Gewijzigd

- **HL7 Viewer heet nu Interop Viewer** en staat op <https://interopviewer.nl>. De ondertitel noemt waar
  hij voor is: HL7 v2- en EDIFACT-berichten. Het oude adres stuurt door naar dezelfde pagina.
- Voorkeuren en eigen profielen staan per adres in de browser en gaan niet mee; importeer eigen
  profielen op het nieuwe adres opnieuw.
- De bestanden bij een release heten `interop-viewer-…`.

## [0.11.0] - 2026-12-23

### Toegevoegd

- **Feedbackformulier.** Met de knop _Feedback_ bovenaan stuur je een bericht naar de beheerder, met
  een e-mailadres als je antwoord wilt. De browser controleert de tekst eerst op patiëntgegevens en
  berichtinhoud, ook op namen en nummers uit het geopende bericht. Vindt hij iets, dan wordt er niets
  verstuurd en zie je wat eruit moet. De beheerder leest en verwijdert feedback op de
  bezoekerspagina.

### Gewijzigd

- De tekst "Over HL7 Viewer" is korter en overzichtelijker, en de privacyuitleg onder het
  invoerveld valt meer op.
- De melding bovenaan laat zelf verstuurde feedback buiten beschouwing; de uitleg bij de melding
  benoemt dat.

## [0.10.1] - 2026-12-23

### Hersteld

- De voorbeeldberichten zijn ingevuld volgens de Nederlandse HL7-gids: de volledige achternaam en het
  huisnummer staan ook in het eerste deel van naam en adres. De samenvatting toont ze daardoor
  volledig, zoals "Jan de Vries" en "Dorpsstraat 12 A".

## [0.10.0] - 2026-12-23

### Toegevoegd

- **Meer inzicht voor de beheerder.** De bezoekerspagina toont per maand ook nieuwe en terugkerende
  browsers, land, computer of mobiel, taal en welke functies zijn gebruikt. Het zijn losse totalen,
  zonder onderling verband.

### Gewijzigd

- De anonieme bezoektelling meldt daarvoor hooguit één keer per dag iets meer, alleen met woorden uit
  een vaste lijst. Gebruikte functies onthoudt de browser zelf en meldt hij pas bij een bezoek op een
  andere dag: werken met een bericht geeft nog steeds geen netwerkverkeer. De
  tekst in de footer is korter en algemener.

## [0.9.0] - 2026-12-22

### Gewijzigd

- **Bezoekerspagina voor de beheerder vernieuwd.** Een eigen inlogscherm in de stijl van de site
  vervangt het inlogvenster van de browser; je blijft 30 dagen ingelogd en kunt uitloggen. De pagina
  toont vandaag, deze maand en het gemiddelde per dag, met grafieken per dag en per maand en alle
  cijfers in een tabel. Werkt ook op mobiel en in donkere modus.

## [0.8.1] - 2026-12-22

### Hersteld

- **Lege app na een update.** Wie de site opende terwijl een nieuwe versie werd uitgerold, kon alleen
  de statische tekst te zien krijgen, ook na herladen: de browser bewaarde een gewone pagina onder de
  naam van een programmabestand. Een ontbrekend programmabestand geeft nu een foutcode die niet wordt
  bewaard, zodat herladen genoeg is.

## [0.8.0] - 2026-12-22

### Toegevoegd

- **Anonieme bezoektelling.** De site telt hoeveel browsers hem per dag en per maand openen. De
  browser onthoudt zelf of hij al is geteld en stuurt hooguit één leeg verzoek per dag, zonder
  cookies, kenmerken of berichtinhoud; alleen totalen worden bewaard. De aantallen zijn
  alleen voor de beheerder te zien. De offline versie en kopieën op een ander adres tellen niet.

### Gewijzigd

- De melding bovenaan laat de bezoektelling buiten beschouwing; de footer en de uitleg bij de melding
  benoemen dat.

## [0.7.3] - 2026-12-14

### Hersteld

- **Geen links meer naar niet-bestaande naslagpagina's.** In de structuur van een bericht linkten
  de plaatshouders `anyHL7Segment` en `anyZSegment` naar een segmentpagina die niet bestaat; Google
  kwam daar op de startpagina uit en meldde ze als alternatieve pagina. Ze staan er nu als gewone
  tekst, zoals al in de app. Een test bewaakt dat elke interne link naar een bestaande pagina gaat.

## [0.7.2] - 2026-12-13

### Gewijzigd

- **Voorbeeldberichten volgen de taal.** In het Engels laden de HL7 v2-voorbeelden met Engelse
  teksten (omschrijvingen, verslagen, opmerkingen); codes en structuur blijven gelijk. Wissel je van
  taal terwijl een voorbeeld onveranderd geladen is, dan wisselt de inhoud mee; een aangepast bericht
  blijft zoals het is.
- **EDIFACT-voorbeelden alleen in het Nederlands.** Deze berichten (3i en de Nederlandse varianten
  van MEDSPE, MEDMUT en MEDREC) worden alleen in Nederland gebruikt; in andere talen staan ze niet
  meer in het voorbeeldenmenu. EDIFACT ontleden en controleren werkt in elke taal.

## [0.7.1] - 2026-12-13

### Hersteld

- **Structuurcontrole bij berichten met meer dan één order.** Een tweede ORC/OBR in een OML^O21 werd
  ten onrechte gelezen als begin van een eerder resultaat (PRIOR_RESULT.ORDER_PRIOR, dat OBX vereist)
  en gaf dan HL7-STRUCT-002 (ontbrekende groep OBSERVATION_PRIOR). Een optionele groep die niet
  compleet te maken is, wordt nu teruggedraaid als een volgende groep of herhaling het segment kan
  opnemen; de ORC begint dan gewoon een nieuwe ORDER.

### Gewijzigd

- Het OML^O21-voorbeeld bevat nu twee orders (bloedbeeld en ferritine).

## [0.7.0] - 2026-12-13

Meer en realistischere voorbeeldberichten.

### Toegevoegd

- **Tien nieuwe voorbeelden** in het menu _Meer voorbeelden_, met Nederlandse en Engelse namen.
  HL7 v2: ADT^A01 (klinische opname), ADT^A03 (ontslag), ADT^A08 (wijziging patiëntgegevens),
  OML^O21 (laboratoriumaanvraag), ORU^R01 (radiologieverslag), MDM^T02 (operatieverslag) en SIU^S15
  (geannuleerde afspraak). EDIFACT: MEDEHB (SEH-bericht), MEDVRI (vrij bericht) en MEDMUT 3.1
  (opnamebericht). Alle voorbeelden zijn foutloos volgens de validatie.

### Gewijzigd

- **MEDLAB-voorbeeld** bevat nu veelvoorkomende labbepalingen (bloedbeeld, nierfunctie, elektrolyten,
  glucose, HbA1c, lipiden, ALAT, TSH) in de secties hematologie en klinische chemie, met eenheden,
  referentiewaarden en markering buiten het referentiegebied, plus een nog uit te voeren bepaling.
  De segmenttelling klopt nu, dus het voorbeeld geeft geen meldingen meer.
- **MEDSPE-voorbeeld** is een gangbare polibrief chirurgie (liesbreuk) met anamnese, onderzoek,
  conclusie en beleid.
- De naam van het ORM^O01-voorbeeld noemt de juiste versie (v2.4).

## [0.6.1] - 2026-12-10

### Hersteld

- **Netwerkindicator telt alleen nog verzoeken die echt de browser verlaten.** Niet meer meegeteld:
  bestanden uit de cache of de service worker, de eigen programmacode van de tool, downloads en
  bestanden van browserextensies. Software die zich in de pagina nestelt (zoals NordVPN Threat
  Protection, die scripts op willekeurige adressen van de site zelf laadt) werd ten onrechte
  aangeduid als "bestand van deze site zelf"; zo'n verzoek heet nu "naar deze site, maar niet van
  deze tool", met hoe het gestart is.

## [0.6.0] - 2026-12-10

Vindbaarheid in zoekmachines.

### Toegevoegd

- **Eigen adres per pagina**: de naslag heeft per bericht, segment, datatype en tabel een vaste URL
  (`/naslag/segment/PID`, `/en/reference/table/0001`); de adresbalk, terug/vooruit en links in een
  nieuw tabblad werken. Een andere HL7-versie staat in het adres als `?v=2.4`.
- **Engelse adressen** onder `/en/`; de taal volgt het adres en wisselen van taal houdt de pagina.
- **Statische pagina's** voor zoekmachines en bezoekers zonder JavaScript, gemaakt tijdens de build:
  home, naslagoverzicht en ± 1.270 definities per taal, met titel, beschrijving, canonical-link,
  `hreflang`, Open Graph-afbeelding en JSON-LD; plus `sitemap.xml` en `robots.txt`.
- **Over HL7 Viewer**: korte uitleg onder de viewer (functies, privacy, voor wie).

## [0.5.0] - 2026-12-10

Naslag van de HL7 v2-standaard.

### Toegevoegd

- **Naslag** (nieuw tabblad): de HL7 v2-standaard per versie (2.1 t/m 2.9) doorbladeren, zoals in
  Caristix. Berichtstructuren met groepen en kardinaliteit, segmenten, datatypes en tabellen, met
  zoeken op code of omschrijving. Elk segment klapt recursief open naar velden, subvelden,
  subsubvelden en de waarden van de bijbehorende tabel. Kruisverwijzingen (datatype, tabel, segment),
  "gebruikt in"-lijsten, trigger-events per structuur en een terugknop. Het detailpaneel van de
  inspector linkt naar de naslag; de naslag opent bij de structuur van het geladen bericht.
  Actieve profielen worden over de standaard gelegd: de Nederlandse Z-segmenten (ZCO, ZDB, ZPI, …) staan
  in de berichtstructuren en de segmentenlijst, NL-tabelwaarden in de tabellen. Wat een profiel toevoegt
  of aanpast krijgt een label met de naam van het profiel; met één vinkje zie je alleen de standaard.

## [0.4.0] - 2026-12-10

EDIFACT voor Nederlandse zorgberichten.

### Toegevoegd

- **EDIFACT-viewer**: invoer die begint met `UNA`, `UNB` of `UNH` wordt herkend als UN/EDIFACT
  (ISO 9735). De parser bewaart exacte posities en kent `UNA`, het release-teken `?`, syntaxisniveau B
  en herhalingen (syntaxisversie 4); regeleinden in plaats van `'` worden geaccepteerd (met een
  waarschuwing). Boom, detailpaneel, kleuring in de editor, tooltip, zoeken en bewerken werken zoals bij
  HL7 v2 (paden als `NAD[2]-3.1`).
- **Envelopcontroles**: UNT-telling (inclusief UNH en UNT) en -referentie, UNZ-telling en -referentie,
  ontbrekende UNT/UNZ en segmenten buiten een bericht.
- **Berichtdefinities** (pakket `@hl7-viewer/edifact`), met structuur, segmentgroepen, formaat,
  verplichting, gebruik volgens de handleiding (R/D/A/O/N/X), codes en korte Nederlandse toelichtingen:
  - **3i-berichten** (versie 1): MEDLAB, MEDRAD, MEDMUT, MEDREC, MEDSPE, MEDOVZ, MEDVRI, MEDEHB en het
    servicebericht MEDSER, inclusief controle van de nestingsindexen (`BEP:1:1:3`);
  - **MEDSPE 3.1** en **3.3** (huisartsen- en specialistenbrief), **MEDMUT 3.1** (patiëntmutatie) en
    **MEDREC 3.2H** (medisch recept afleverbericht).
    Bron: Nictiz-specificaties (CC BY 4.0), samengevat; zie `docs/EDIFACT-BRONNEN.md`.
- **Persoonsgegevens in EDIFACT**: de waarschuwing en _Anonimiseren_ werken ook voor 3i (PID, PAD) en de
  UN-berichten (PID, NAD+PAT, PNA, DTM geboortedatum, ADR woonadres, GIR). Vrije tekst (TXT, VRS, OPB,
  FTX, …) wordt gemeld maar niet gewijzigd.
- Voorbeeldberichten **MEDLAB**, **MEDRAD** en **MEDSPE 3.1** (fictieve gegevens).

### Gewijzigd

- Het invoerveld heet nu _Bericht_ en de beschrijving noemt EDIFACT.

## [0.3.0] - 2026-12-10

Nederlandse afwijkingen en profielen (fase 3).

### Toegevoegd

- **Profielen**: een profiel legt afspraken over de HL7-standaard heen zonder die te wijzigen: extra
  tabelwaarden, Z-segmenten en hun plaats in een berichtstructuur, aangepaste velddefinities en eigen
  controles. Profielen zijn stapelbaar (standaard → NL → eigen) en te kiezen via de knop _Profielen_.
- **NL-basisprofiel** (standaard aan), naar de HL7 NL-implementatiegidsen (zie `docs/NL-BRONNEN.md`):
  - BSN in PID-3 (`NNNLD`) met 11-proef, toewijzende instantie `NLMINBIZA`, melding als een BSN
    ontbreekt (info), PID-32 verplicht bij PID-31 = Y;
  - AGB-code (8 cijfers) bij zorgverleners met Vektis, UZOVI (4 cijfers) in IN1-3, postcode in adressen
    in Nederland, naamcode (XPN-7) L of S in de eerste naam;
  - NL-tabelwaarden (o.a. 0203, 0363, 0444 NL0–NL4, 0445, 0496–0498);
  - Z-segmenten **ZCO** (toestemmingen, in ADT_A01 en ADR_A19 na ROL op patiënt- en bezoekniveau, met
    de conditionele velden ZCO-13 en ZCO-20), ZDB, ZDH, ZOP, ZFT, ZJP, ZJR, ZRO, en ZPI/ZPV voor
    v2.1–2.3.1.
- **IHE PAM-profiel** (optioneel): ZBE-segment voor bewegingen (v2.5+), ZBE-6 verplicht bij
  UPDATE/CANCEL.
- **Patiënt in de samenvatting** (met NL-profiel): naam volgens de FN-subcomponenten en naamvolgorde
  ("Jeanet van Testpatiënt-van het Hek"), BSN met 11-proef en verificatiedatum, adres volgens SAD
  ("Dorpsweg 16, 9737 AA Groningen").
- **Eigen profielen** importeren (JSON) en exporteren; ze worden alleen in deze browser bewaard. Meldingen
  uit een profiel tonen de bron (bv. `nl-base`).
- Voorbeeldbericht **ADT^A04 met toestemmingen (ZCO)**.

### Gewijzigd

- Z-segmenten die in een (profiel)structuur staan, worden nu op hun plaats getoetst.
- Gecodeerde waarden met een eigen codesysteem (bv. `^LOCAL`) worden niet meer tegen de HL7-tabel
  getoetst.
- De voorbeeldberichten hebben een BSN uit de testreeks; ORM^O01 is nu v2.4.
- Klikken in de boom, tabel of meldingen laat de pagina staan: alleen het tekstveld scrolt naar de
  selectie (ook horizontaal in lange regels), en omgekeerd scrolt alleen de boom zelf.
- De netwerkteller ("100% lokaal · n netwerkverzoeken") is klikbaar en toont welke bestanden er na het
  laden zijn opgehaald: een bestand van de site zelf, van een browserextensie of van een andere site.
  Lokale `blob:`- en `data:`-URL's (downloads, exports) tellen niet meer mee.
- GitHub Actions bijgewerkt: `actions/checkout` v7, `actions/setup-node` v7, `pnpm/action-setup` v6.

## [0.2.0] - 2026-12-10

Validatie (fase 2) en gereedschap (fase 4).

### Toegevoegd

- **Validatie** in drie lagen, voor alle versies v2.1 t/m v2.9, volledig in de browser:
  - _syntax_: onbekende of niet-afgesloten escape-sequenties, ontbrekende versie (met terugval),
    dubbele control-ID's, batchtellingen (BTS-1/FTS-1);
  - _structuur_: segmentvolgorde en groepen getoetst aan de berichtstructuur (bv. `ADT_A01`), met
    ontbrekende verplichte segmenten en groepen, segmenten op een onverwachte plek en onbekende segmenten
    (Z-segmenten worden overgeslagen);
  - _veldniveau_: verplichte velden en componenten, herhalingen, lengte, niet-gedefinieerde of vervallen
    velden, te veel componenten, en datatypes (NM, SI, DT, TM, DTM/TS) en tabelwaarden (ID, IS, CE/CWE).
- **Meldingenpaneel** met filter op ernst (fout, waarschuwing, info); klik springt naar het veld in
  editor en boom. Golflijnen in de editor, stippen in boom, tabel en zoekresultaten, en een teller per
  bericht.
- **Anonimiseren**: naam, BSN (geldige 11-proef uit de testreeks), geboortedatum (jaar blijft),
  adres, telefoon en ID's in PID, PD1, NK1, GT1, IN1, IN2, MRG en PV1 worden consistent vervangen door
  nepwaarden; vrije tekst (NTE, OBX) wordt gemeld.
- **PII-banner** die waarschuwt als een bericht persoonsgegevens lijkt te bevatten.
- **Vergelijken**: twee berichten of batches naast elkaar, verschillen per veld, subveld en
  subsubveld; MSH-7/MSH-10 of alle datum-/tijdvelden optioneel negeren.
- **Bewerken** van een veld in het detailpaneel, met automatische escaping.
- **ACK/NACK genereren** (AA/AE/AR/CA/CE/CR), met ERR-segmenten uit de meldingen in het formaat van de
  berichtversie.
- **Exporteren** naar JSON en HL7 v2 XML-encoding (`urn:hl7-org:v2xml`, met groepen).
- **Pad kopiëren** als HL7-pad, HAPI Terser-pad of Cloverleaf-pad.
- **Voorbeeldberichten** (fictief): ADT^A04, ORU^R01, ORM^O01 (v2.3.1), SIU^S12, ADT^A40, een batch
  en een bericht vol fouten.
- **Thema-schakelaar**: systeem, licht of donker (alleen de voorkeur wordt lokaal onthouden).
- **Offline single-file build**: één HTML-bestand (`hl7-viewer-offline-vX.Y.Z.html` bij elke release)
  dat vanaf schijf of een netwerkschijf werkt, met een eigen CSP die elk netwerkverzoek blokkeert.

## [0.1.0] - 2026-12-09

Eerste publieke release: HL7 v2-viewer die volledig in de browser werkt.

### Toegevoegd

- **Privacy by design**: statische site zonder server-side code; strikte Content-Security-Policy en
  Trusted Types blokkeren elk verzoek naar andere websites; teller van netwerkverzoeken in beeld;
  spellingcontrole en autocomplete uit in de editor; werkt offline na het eerste bezoek (PWA).
- **Editor** met kleuren per scheidingsteken (veld, herhaling, subveld, subsubveld, escapes),
  regelnummers, zoeken (Ctrl+F) en hover-uitleg met naam en tabelbetekenis.
- **Tolerante parser**: CR/LF/CRLF, MLLP-framing, BOM, eigen scheidingstekens, escape-sequenties,
  meerdere berichten en batches (FHS/BHS/BTS/FTS); fouten worden meldingen, nooit crashes.
- **Inspector**: samenvatting (type, gebeurtenis, structuur, control-ID, verzender, ontvanger, versie),
  boom van segment → veld → herhaling → subveld → subsubveld met namen en tabelbetekenissen,
  tabelweergave, zoeken op pad (`PID-5.1`) of waarde, en een detailpaneel met datatype,
  optionaliteit, herhaling, lengte, tabel met alle waarden, ruwe en gedecodeerde waarde.
- Klikken in de editor selecteert het element in de boom en andersom.
- **Definities voor HL7 v2.1 t/m v2.9** (hl7v2-dictionary, BSD-3), met terugval naar de dichtstbijzijnde
  versie; OBX-5 krijgt het datatype uit OBX-2.
- Interface in het Nederlands en Engels; donkere modus volgt de systeeminstelling.

[0.16.2]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.16.2
[0.16.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.16.1
[0.16.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.16.0
[0.15.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.15.0
[0.14.2]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.14.2
[0.14.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.14.1
[0.14.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.14.0
[0.13.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.13.0
[0.12.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.12.0
[0.11.2]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.11.2
[0.11.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.11.1
[0.11.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.11.0
[0.10.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.10.1
[0.10.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.10.0
[0.9.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.9.0
[0.8.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.8.1
[0.8.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.8.0
[0.7.3]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.7.3
[0.7.2]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.7.2
[0.7.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.7.1
[0.7.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.7.0
[0.6.1]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.6.1
[0.6.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.6.0
[0.5.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.5.0
[0.4.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.4.0
[0.3.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.3.0
[0.2.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.2.0
[0.1.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.1.0
