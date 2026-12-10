# EDIFACT in de Nederlandse zorg: bronnen en aanpak

Onderzoek voor het todo-punt "EDIFACT-ondersteuning" (PLAN §12). Stand: december 2026.

## 1. Welke berichten zijn er

EDIFACT is in de Nederlandse zorg vooral nog in gebruik op de berichtennetwerken (ZorgMail, Medische
Berichten Service van E-Zorg/KPN) tussen huisarts, laboratorium, ziekenhuis en apotheek. Nictiz heeft
de opvolging naar HL7 v3 en later FHIR ingezet, maar de berichten hieronder worden volgens de
dienstbeschrijving van de Medische Berichten Service nog ondersteund.

| Familie | Berichten | Bouw | Specificatie |
|---|---|---|---|
| **3i-berichten** (1989–) | MEDLAB 1.0 (lab), MEDRAD 1.0 (radiologie), MEDEHB (EHBO), MEDMUT, MEDOVZ, MEDREC, MEDSPE, MEDVRI 1.0 | Alleen de EDIFACT-**syntax** (UNA/UNB/UNH/UNT/UNZ) met **eigen segmenten** (ART, BEP, GGA, IDE, KOP, SEC, VRS, …), geen UN-directory | Nictiz, *Specificatie berichten 3i-project*, versie 3.BSN (2014): structuurdiagrammen per bericht en een volledige segment-directory met formaat en verplichting per element |
| **MEDRPT / MEDREQ 3.2** (ITN/CEN) | Rapport en aanvraag voor laboratorium (LRP/LRQ), radiologie (RRP/RRQ), pathologie (PRP/PRQ) | UN-segmenten uit **D.93A** plus CEN/TC251-gezondheidssegmenten (PNA, PDI, CIN, INV, RSL, SPC, …) | Nictiz-documenten per bericht (2008): functionele beschrijving, mapping naar segmentgroep/segment en alle NL-codelijsten en qualifiers; **niet** de positie van elk element in een segment |
| **MEDEUR-familie** | MWNH 1.2 (waarneembericht huisartsen), MVWI 1.1, Shared Care 2.0A, MEDOVD 1.1 (overdracht), MDWA AFM/AMH 1.1 (dienstwaarneming apotheken) | MEDEUR 3.3-drager met UN-segmenten | Nictiz-implementatiehandleidingen: per segment **alle elementen met nummer** (C002, 1001, …), formaat, M/C, gebruik en voorbeeld |
| **Overige UN-gebaseerd** | MEDVRY 3.1 (vrij bericht), MEDSPE 3.1/3.3 (huisartsen- en specialistenbrief), MEDMUT 3.1, MEDREC 3.2H (recept aanvraag/aflever) | UN-segmenten (directory 91.1 e.a.) | Nictiz-documenten met elementnummers per segment |

Alle Nictiz-documenten hierboven zijn openbaar te downloaden via `https://www.nictiz.nl/document/<naam>pdf`.

## 2. De algemene standaard (UN/EDIFACT)

- **Syntax**: ISO 9735 (versie 1–4): `'` segment, `+` element, `:` component, `?` release-teken,
  `UNA` voor andere scheidingstekens. Genoeg om **elk** EDIFACT-bericht te ontleden en te tonen,
  ook zonder definities.
- **Directories (UNTDID)**: segmenten (EDSD), samengestelde elementen (EDCD), elementen (EDED),
  codelijsten (UNCL) en berichten (EDMD) per release (D.93A … D.2xB). UNECE stelt ze gratis
  beschikbaar via unece.org; de UN houdt het auteursrecht en verleent een licentie. Die
  licentietekst moet nog gelezen worden: unece.org weigert geautomatiseerde verzoeken vanuit deze
  omgeving, dus de directories en de licentie moeten **handmatig** worden gedownload.
- Gezondheidsberichten MEDRPT/MEDREQ/MEDPID e.a. staan in de UN-directories vanaf ± D.97B, maar de
  NL-subset 3.2 is gebaseerd op het CEN-concept uit 1993; posities kunnen afwijken.

## 3. Licenties

| Bron | Voorwaarden | Gevolg |
|---|---|---|
| Nictiz-specificaties | Nictiz-gebruikersvoorwaarden (2021): producten onder **CC BY 4.0** tenzij anders vermeld, met bronvermelding; de EDIFACT-documenten zelf vermelden geen andere voorwaarden | Afgeleide structuurdata (segmenten, elementen, codes) mogen we opnemen met bronvermelding. Nog bevestigen dat de EDIFACT-documenten onder die voorwaarden vallen |
| UN/EDIFACT-directories | `LICENAGR.TXT` (zelfde tekst in 91.1 t/m D.24A): gebruik binnen de eigen organisatie; het **originele** bestand mag ongewijzigd worden doorgegeven met de licentie erbij; **niet** toegestaan zonder schriftelijke toestemming van de UN: "Modify the Directory and distribute it" | Geen omgezette UN-data (JSON) in de repo of de app. Zie §4 voor de alternatieven |
| NHG-Labcodetabel / Nederlandse Labcodeset | **Licentieplichtig** (via NHG/Nictiz NTS) | Niet meeleveren; codes alleen tonen zoals ze in het bericht staan. Eventueel later via een eigen, lokaal geïmporteerde tabel (zoals eigen profielen) |

## 3a. Wat de UN-directories bevatten (gecontroleerd)

| Release | Inhoud voor de zorg | Formaat |
|---|---|---|
| 91.1 | Segmenten/elementen/codes voor MEDVRY, MEDSPE, MEDMUT, MEDREC | zip met PKZIP-"implode" (oud) |
| S.93A | Service-segmenten (UNA, UNB, UNH, UNT, UNZ), syntax 3 | implode |
| D.93A | Basis van MEDRPT/MEDREQ 3.2 (NAD, DTM, RFF, FTX, …); **geen** zorgsegmenten | implode |
| D.97B | MEDRPT, MEDREQ, MEDPID, MEDRUC en de segmenten PNA, PDI, CIN, RSL | deflate |
| D.24A | Nieuwste release | deflate |

Let op: de NL-berichten MEDRPT/MEDREQ 3.2 volgen het CEN-concept uit 1993. In D.97B betekent `INV`
"inventory" (niet "investigation") en `SPC` (specimen) bestaat er niet. Voor die twee berichten moet
de elementopbouw dus uit de Nictiz-mapping plus echte voorbeeldberichten komen.

## 4. Voorgestelde aanpak

1. **Generieke EDIFACT-viewer** (geen definities nodig): detectie van `UNA`/`UNB`/`UNH`, parser met
   exacte posities (inclusief release-teken en UNA), boom/tabel/editor zoals bij HL7 v2, meerdere
   berichten per interchange, controle van UNT-/UNZ-tellingen en referenties. Werkt direct voor
   álle bovenstaande berichten.
2. **3i-berichten** (MEDLAB, MEDRAD e.a.): definities volledig uit de 3i-specificatie; eigen
   segmentnamen en elementen, structuurcontrole per bericht.
3. **MEDEUR-familie, MEDVRY, MEDSPE, MEDREC, MEDMUT**: definities uit de Nictiz-handleidingen (die
   bevatten per gebruikt element nummer, naam, formaat en M/C), onder CC BY met bronvermelding.
3a. **UN-directory optioneel**, zonder omgezette UN-data te verspreiden:
   - *Importeren*: de gebruiker kiest een originele UNECE-zip; die wordt in de browser gelezen en
     alleen lokaal bewaard (zoals eigen profielen). Vraagt een "implode"-decoder voor de oude
     releases (91.1, S.93A, D.93A); D.97B en nieuwer zijn deflate en lukken met de browser zelf.
   - *Toestemming vragen*: UNECE schriftelijk om toestemming vragen om afgeleide data mee te leveren.
4. **MEDRPT/MEDREQ 3.2**: mapping en codelijsten uit Nictiz; elementposities uit de UN-directory
   (D.93A) en de CEN-segmenten. Controleren met echte (geanonimiseerde) voorbeeldberichten.
5. Zelfde privacy-principes als HL7: alles lokaal, PII-banner en anonimiseren voor PNA/NAD/ADR.

## 4a. Stand van de uitvoering (december 2026)

- **Stap 1, generieke viewer**: gereed (`packages/edifact`: `parseEdifact`, `validateEdifact`,
  `detectEdiPersonalData`, `anonymiseEdifact`). Zonder definitie worden alleen syntaxis en envelop
  gecontroleerd en geeft de viewer een info-melding.
- **Stap 2, 3i-berichten**: alle 3i-berichten van versie 1 (`defs/i3.ts`). Getoetst met praktijkberichten
  MEDLAB en MEDRAD. De nestingsindexen volgen de regel *aantal groepen + 1 als het segment mag
  herhalen*; dat klopt met de diagrammen en de voorbeelden.
- **Stap 3, UN-berichten**: MEDSPE 3.1 en 3.3, MEDMUT 3.1 (`defs/itn911.ts`) en MEDREC 3.2H
  (`defs/medrec32h.ts`). MEDSPE 3.1 getoetst met een praktijkbericht. Codelijsten die naar een externe
  tabel verwijzen (G-standaard, NHG, ICPC, COSIM) zijn *open*: andere waarden geven geen melding.
- Gecorrigeerde drukfouten in de handleidingen staan in de kop van de definitiebestanden.
- Bekende afwijkingen in praktijkberichten die de validator terecht meldt: MEDRAD zonder geslacht
  (`PID-2`), geboortedatum met één cijfer (`1990:1:1`), UNT-telling die niet klopt.

## 5. Open punten

- ~~UN/EDIFACT-directories downloaden~~: 91.1, S.93A, D.93A, D.97B en D.24A zijn binnen; licentie gelezen.
- Besluit over de UN-directory: importeren in de browser en/of toestemming vragen aan UNECE.
- Bevestigen dat de Nictiz-voorwaarden (CC BY 4.0) ook voor de EDIFACT-specificaties gelden.
- **Voorbeeldberichten**: MEDLAB, MEDRAD en MEDSPE 3.1 zijn getoetst. Voor MEDSPE 3.3, MEDMUT 3.1 en
  MEDREC 3.2H zijn nog geanonimiseerde praktijkberichten nodig.
- MEDRPT/MEDREQ 3.2, MEDVRY en de MEDEUR-familie zijn nog niet gedefinieerd (de viewer toont ze wel).
- Prioriteit: welke berichten komen in de praktijk het meest voor (MEDLAB, MEDRPT, MEDVRY,
  MEDSPE, MEDEUR-waarneembericht)?

## Bronnen

- Nictiz, Specificatie berichten 3i-project, versie 3.BSN (2014):
  https://www.nictiz.nl/document/medehb-medlab-medmut-medovz-medrad-medrec-medspe-medvri-juni-2008pdf
- Nictiz, MEDRPT 3.2 lab/radiologie/pathologie (2008), MEDREQ 3.2 lab/radiologie/pathologie (2008),
  MEDVRY 3.1, MEDSPE 3.1 en 3.3, MEDMUT 3.1, MEDREC 3.2H, MWNH 1.2, MVWI 1.1, Shared Care 2.0A,
  MEDOVD 1.1, MDWA AFM/AMH 1.1: via https://www.nictiz.nl/document/…
- E-Zorg, Medische Berichten Service – dienstbeschrijving (lijst ondersteunde berichten):
  https://ezorg.nl/wp-content/uploads/2022/03/MBS-Dienstbeschrijving.pdf
- Nictiz, Gebruikersvoorwaarden (2021):
  https://nictiz.nl/app/uploads/2024/01/20210908-Gebruikersvoorwaarden-Tools-NICTIZ.pdf
- UNECE, UN/EDIFACT Directories: https://unece.org/trade/uncefact/unedifact/download
