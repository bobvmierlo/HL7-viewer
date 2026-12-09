# Plan: HL7 Viewer – client-side HL7 parser & validator

> Status: voorstel · Datum: 9 december 2026 · Scope: HL7 v2.x (fase 1–4), FHIR (fase 5+)

## 1. Doel en uitgangspunten

Een publiek gehoste website waar iedereen HL7-berichten kan plakken (of als bestand slepen) en direct een
overzichtelijke, ontlede en gevalideerde weergave krijgt, vergelijkbaar met hl7viewer.com, HL7 Soup en de
SmartHL7 Message Viewer, maar met een harde privacygarantie.

**Kernprincipes**

1. **Privacy by design – berichtdata verlaat nooit de browser.** Geen backend, geen API-calls met berichtinhoud,
   geen analytics- of foutrapportagescripts die pagina-inhoud kunnen meesturen. Dit is technisch afgedwongen
   (CSP, zie §4), niet alleen beloofd.
2. **Tolerant inlezen, streng rapporteren.** Elk bericht moet zo goed mogelijk getoond worden, ook als het kapot is.
   Validatiefouten zijn meldingen, geen blokkades.
3. **Alle v2-versies en varianten:** 2.1 t/m 2.9 (incl. 2.3.1, 2.5.1, 2.8.x), batches, Z-segmenten,
   afwijkende scheidingstekens, MLLP-framing, verschillende regeleinden en tekensets.
4. **Nederlandse afwijkingen als eersteklas burger** via een laag van profielen (HL7 NL / IHE NL / leverancier / eigen site).
5. **Open source en verifieerbaar** (Apache 2.0, al in de repo): iedereen kan controleren dat er niets wordt verstuurd.
6. **Uitbreidbaar naar FHIR** zonder herbouw: de kern is formaat-agnostisch opgezet.

## 2. Wat we leren van de bestaande tools

| Tool | Sterk | Zwak / kans voor ons |
|---|---|---|
| hl7viewer.com | Snel, eenvoudig, veldnamen bij hover | Weinig validatie, geen NL-kennis |
| HL7 Soup (web) | Rijke veldinfo, tabellen, bewerken | Deels server-side / commercieel ecosysteem |
| SmartHL7 Viewer (desktop) | Boom- en gridweergave, meerdere berichten, zoeken, vergelijken | Windows-installatie, niet in de browser |

Onze onderscheidende punten: aantoonbaar 100% lokaal, offline bruikbaar (PWA), Nederlandse profielen,
anonimiseren met één klik, vergelijken van berichten, en later FHIR + v2→FHIR-mapping in dezelfde tool.

## 3. Functionele scope

### 3.1 Invoer
- Plakken in een editor, bestand slepen/kiezen (`.hl7`, `.txt`, `.dat`, `.log`), lezen via `FileReader` (lokaal).
- Automatische herkenning van:
  - segmentscheiding `\r`, `\n`, `\r\n` (gemengd ook), regels die door e-mail/log zijn afgebroken;
  - MLLP-framing (`0x0B … 0x1C 0x0D`) en hex-/escaped varianten uit logbestanden;
  - meerdere berichten in één invoer (splitsen op `MSH`), batch- en filebatches (`FHS/BHS/BTS/FTS`);
  - BOM, voor-/achterliggende witruimte, logprefixen (tijdstempels vóór `MSH`) – optioneel strippen;
  - tekenset uit MSH-18 (o.a. `8859/1`, `UNICODE UTF-8`) met waarschuwing bij Windows-1252-artefacten (bv. `Ã©`).
- Grote bestanden (duizenden berichten) via een Web Worker en gevirtualiseerde lijsten.

### 3.2 Weergave
- **Berichtenlijst** (bij meerdere berichten): type, trigger, control-ID, datum, status validatie.
- **Editorweergave** met syntax highlighting per scheidingsteken; hover toont pad + naam (`PID-5.1.2 – Own Surname Prefix`).
- **Boomweergave** segment → veld → herhaling → component → subcomponent, inclusief groepen uit de
  berichtstructuur (bv. `ADT_A01 › INSURANCE › IN1`).
- **Tabel/grid-weergave** per segment met veldnaam, datatype, optionaliteit, lengte, waarde en tabelbeschrijving
  (bv. `PID-8 = F → Female (HL7 0001)`).
- **Detailpaneel** voor het geselecteerde element: definitie, datatype-uitleg, toegestane tabelwaarden.
- Escape-sequenties gedecodeerd tonen (`\F\ \S\ \T\ \R\ \E\ \X..\ \H\ \N\ \.br\` etc.), met wisselknop ruw/gedecodeerd.
- Datums leesbaar tonen (`20261209143000+0100` → `9 dec 2026 14:30:00 (+01:00)`).
- Ingebedde data (ED/RP, bv. base64-PDF in OBX-5) lokaal openen/downloaden via `blob:`-URL.
- Zoeken/filteren op pad (`PID-3`, `OBX-5`, `*-3.4`) of waarde; "kopieer pad"/"kopieer waarde".
- Licht/donker thema, toetsenbordbediening, NL/EN interface.

### 3.3 Validatie (in lagen, met ernst *fout / waarschuwing / info*)
1. **Syntax**: MSH aanwezig, geldige scheidingstekens, geldige escape-sequenties, lege/onbekende segmenten.
2. **Structuur**: segmentvolgorde, groepen, verplicht/optioneel, herhaalbaarheid t.o.v. de berichtstructuur
   (MSH-9.3 of afgeleid uit event via de versiedefinities).
3. **Veldniveau**: verplichte velden, max. (conformance)lengte, herhaalbaarheid, datatypeformaat
   (DT/DTM/TS, NM, SI, ID/IS tegen tabel, CWE/CE-opbouw, XPN/XAD/XCN-componenten).
4. **Profielen** (conformance profiles): NL-nationaal, IHE-profielen (bv. PAM/PIX/PDQ), leverancier en eigen site.
5. **Semantische regels**: BSN 11-proef, AGB-codeformaat, Nederlandse postcode, datum-in-toekomst, MSH-10 uniek
   binnen batch, consistentie tussen velden.

Elke melding heeft: exact pad (`PID-3[2].1`), positie in de tekst (klik → springt erheen), regel-ID en uitleg.

### 3.4 Gereedschap (na MVP)
- **Anonimiseren / de-identificeren** (lokaal): vervang naam, BSN, geboortedatum, adres, telefoon, patiënt-ID's
  door consistente nepwaarden (geldige 11-proef-BSN's uit testreeks), zodat echte data veilig testdata wordt.
- **Vergelijken** van twee berichten (veld-voor-veld diff, negeert MSH-7/MSH-10 optioneel).
- **Bewerken** in grid → bericht opnieuw genereren met correcte escaping.
- **ACK/NACK genereren** bij een bericht.
- **Converteren** naar JSON en HL7 v2 XML-encoding; kopiëren als Cloverleaf-/HAPI-pad.
- **Voorbeeldberichten** (synthetisch, NL-varianten) om de tool te leren kennen.

## 4. Privacy- en beveiligingsontwerp (cruciaal)

| Maatregel | Waarom |
|---|---|
| Volledig statische site, geen server-side code | Er is niets dat berichten kán ontvangen |
| CSP: `default-src 'self'; connect-src 'self'; script-src 'self'; object-src 'none'; img-src 'self' blob: data:; frame-src blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'` | Zelfs een bug of gecompromitteerde dependency kan niet naar derden sturen |
| Service worker precachet álle assets incl. definities | Na eerste bezoek geen netwerkverkeer meer nodig; volledig offline (PWA) |
| Geen externe CDN's, fonts of analytics-scripts | Geen third-party requests; evt. alleen server-side bezoekersstatistiek zonder script |
| `spellcheck="false"`, `autocomplete="off"`, `autocorrect="off"` op invoervelden | Chrome/Edge "uitgebreide spellingcontrole" stuurt tekst naar Google/Microsoft |
| Waarschuwing bij gedetecteerde browserextensies die tekstvelden lezen (best effort) + uitleg in FAQ | Extensies (bv. Grammarly) vallen buiten onze controle |
| Standaard **niets** opslaan; opt-in lokale geschiedenis in IndexedDB met "alles wissen" | Gedeelde werkplekken in ziekenhuizen |
| Geen "deel via link" met berichtinhoud (of alleen na anonimiseren, in `#fragment`, met waarschuwing) | URL's belanden in historie, proxylogs, chatapps |
| PII-detectie: banner "Dit lijkt echte patiëntdata (geldig BSN gevonden)" + knop Anonimiseren | Bewustwording bij per ongeluk plakken |
| `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictief, `X-Content-Type-Options: nosniff`, COOP/CORP | Standaard hardening |
| Lockfile, Dependabot, minimale dependencies, SRI/reproducible builds, SBOM | Supply-chain risico beperken |
| Zichtbare "0 netwerkverzoeken"-indicator + Playwright-test die dit afdwingt | Verifieerbaar voor gebruikers én in CI |

Aanvullend: downloadbare **single-file/offline variant** (één HTML of zip) en later een desktop-wrapper (Tauri)
voor organisaties die niets van internet willen laden; dit dekt de use-case van de SmartHL7-clientapplicatie.

**Hosting**: Cloudflare Pages of Netlify (kunnen HTTP-headers zetten via `_headers`). GitHub Pages kan geen
headers zetten (CSP alleen via `<meta>`, zonder `frame-ancestors`); daarom niet de voorkeur.

## 5. Architectuur

```
monorepo (pnpm workspaces, TypeScript strict)
├── packages/
│   ├── core/            formaat-detectie, gemeenschappelijk AST/pad-model, meldingen-model
│   ├── hl7v2-parser/    tolerante parser + serializer (geen DOM-afhankelijkheden)
│   ├── hl7v2-defs/      gegenereerde JSON-definities per versie (segmenten, velden, datatypes,
│   │                    tabellen, berichtstructuren), lazy per versie geladen
│   ├── hl7v2-validator/ validatielagen + regelengine
│   ├── profiles/        profielformaat + meegeleverde profielen (nl-nationaal, ihe-pam-nl, …)
│   ├── tools/           anonimiseren, diff, ACK, JSON/XML-conversie
│   └── fhir-*/          (fase 5) parser, validator, v2→FHIR-mapping
├── apps/web/            UI (Vite + React/Svelte), Web Worker, PWA
└── scripts/defs-gen/    generator die bronbestanden omzet naar hl7v2-defs
```

**Keuzes**
- **TypeScript + Vite**, UI-framework: Svelte of React (voorkeur React vanwege ecosysteem en hulp bij
  gevirtualiseerde tabellen; Svelte geeft kleinere bundle — beide prima).
- **Editor**: CodeMirror 6 (licht, goed uitbreidbaar met eigen highlighting en hover-tooltips).
- **Parsing/validatie in een Web Worker** zodat de UI vloeiend blijft bij grote bestanden.
- **Parser-model**: elk element houdt bronoffsets bij (start/eind) → klikken in boom ↔ selectie in editor, en
  verlustvrij terugschrijven (round-trip). Parser faalt nooit; problemen worden meldingen.
- **Pad-notatie** consistent overal: `SEG[segRep]-veld[rep].comp.sub` (bv. `OBX[3]-5[1].2`).
- **Packages zijn UI-onafhankelijk**, zodat ze later ook als npm-library, CLI of VS Code-extensie bruikbaar zijn.

### 5.1 Definities (de grootste klus)
Nodig per versie: segmenten (velden, datatype, optionaliteit, herhaling, lengte), datatypes (componenten),
tabellen (HL7- en gebruikerstabellen met waarden), berichtstructuren (trigger-event → structuur, groepen).

Bronopties (licentie per bron vóór gebruik controleren):
- HL7 International stelt de v2-standaarden sinds 2013 kosteloos beschikbaar; de **HL7 v2 database**
  (machine-leesbaar) en **HL7 v2+** (v2plus.hl7.org) zijn de primaire bron.
- Open-source afgeleiden (o.a. HAPI-structuren, bestaande npm-woordenboeken) als controle/referentie.

Aanpak: een **generator** (`scripts/defs-gen`) zet de bron om naar compacte JSON per versie en draait in CI;
de JSON wordt gecommit zodat builds reproduceerbaar zijn. Versies erven waar mogelijk (diff-gebaseerd) om de
bundle klein te houden. Onbekende versies vallen terug op de dichtstbijzijnde bekende versie (met melding).

### 5.2 Profielsysteem (basis voor NL-varianten)
Een profiel is een JSON/YAML-overlay op de basisversie:
- velden extra verplicht/verboden maken, lengtes/datatypes aanpassen, tabellen uitbreiden of vervangen;
- Z-segmenten definiëren (naam, velden, plaats in structuur);
- extra regels (bv. "PID-3 moet een identifier met `NLMINBIZA`/`NNNLD` bevatten");
- profielen stapelen: **standaard → nationaal (NL) → IHE → leverancier → eigen site**.

Gebruikers kunnen eigen profielen importeren/exporteren; die worden alleen lokaal bewaard (opt-in).
Later: import van HL7 conformance profiles (XML) en Caristix-/IGAMT-exporten.

## 6. Nederlandse afwijkingen (eerste inventarisatie)

Te valideren met HL7 Nederland-publicaties, IHE NL en praktijkberichten (geanonimiseerd!) uit
o.a. HiX-, Epic-, Cloverleaf- en labomgevingen.

| Onderwerp | NL-specifiek | Ondersteuning in tool |
|---|---|---|
| BSN | In PID-3 met assigning authority `NLMINBIZA`, identifier type `NNNLD` | Herkennen, 11-proef, label "BSN" |
| Namen | Datatype **FN** met subcomponenten *Own Surname Prefix / Own Surname / Partner Prefix / Partner Surname* (voorvoegsels, partnernaam); naamgebruik-codes | Uitsplitsen en als "de Vries-van den Berg" tonen |
| Adres | **SAD** (straat / straatnaam / huisnummer) + huisnummertoevoeging, postcode `1234 AB` | Uitsplitsen, postcodecontrole |
| Zorgverleners | AGB-code (Vektis), UZI-nummer, BIG-nummer in XCN/PRD | Identifiertype herkennen + formaatcontrole |
| Verzekering | UZOVI-code, polisnummer in IN1 | Herkennen, tabel UZOVI (indien licentie toestaat) |
| Z-/IHE-segmenten | o.a. ZBE (movement, IHE PAM), leveranciersspecifieke Z-segmenten | Definities via NL/IHE- en leveranciersprofielen |
| Codesystemen | NHG-labcodes, LOINC, SNOMED CT, G-standaard (Z-index) in CWE | Codesysteem herkennen en benoemen (geen online lookup) |
| Datums | Onvolledige geboortedatums (onbekende dag/maand) | Tolerante parsing met specifieke melding |
| Tekenset | Vaak 8859/1, regelmatig UTF-8/1252-mix (accenten in namen) | Detectie + waarschuwing |
| Telecom | +31-nummers, XTN-gebruik | Formattering |

Lijst wordt in fase 3 uitgewerkt in `packages/profiles/nl-*` met testberichten.

## 7. Kwaliteit en testen
- **Vitest** unit tests per package; fixtures met **uitsluitend synthetische** berichten (geen echte data in repo,
  pre-commit check op geldige BSN's).
- **Property-based tests** (fast-check): parse → serialize is identiek (round-trip), parser crasht nooit.
- **Corpus-tests**: honderden voorbeeldberichten over alle versies/types met verwachte meldingen (snapshot).
- **Playwright e2e**: kernflows + test die faalt als er na het plakken ook maar één netwerkverzoek is.
- Performance-budget: bericht van 1 MB < 300 ms parse; bundle initieel < 300 kB gz (definities lazy).
- Toegankelijkheid (WCAG 2.2 AA) en CI met lint/typecheck/test/build bij elke PR.

## 8. Roadmap

| Fase | Inhoud | Resultaat |
|---|---|---|
| **0. Fundament** (1–2 wk) | Monorepo, CI, CSP/headers, hosting, PWA-skelet, definitiegenerator-proef (v2.5.1) | Lege maar "privacy-dichte" site online |
| **1. MVP viewer** (3–4 wk) | Tolerante parser, editor met highlighting/hover, boom + grid, detailpaneel, meerdere berichten, v2.3–2.5.1 definities | Bruikbaar alternatief voor hl7viewer.com |
| **2. Validatie** (3–4 wk) | Lagen 1–3, alle versies 2.1–2.9, meldingenpaneel, berichtstructuur-matching | Volwaardige validator |
| **3. NL & profielen** (3–4 wk) | Profielengine, NL-nationaal profiel, IHE PAM NL, BSN/AGB/postcode-regels, FN/SAD-weergave, eigen profielen importeren | Onderscheidend voor NL-markt |
| **4. Gereedschap** (3–4 wk) | Anonimiseren, PII-banner, diff, bewerken, ACK, JSON/XML-export, offline single-file build | Productierijp v1.0 |
| **5. FHIR** | FHIR JSON/XML parser en viewer, validatie tegen StructureDefinitions (lokaal), Nictiz nl-core/zib-packages, FHIRPath | FHIR-viewer |
| **6. Brug v2↔FHIR** | v2→FHIR-mapping (HL7 v2-to-FHIR IG) in de browser | Uniek totaalpakket |

### 8.1 FHIR-vooruitblik
- Formaatdetectie in `core` (begint met `MSH|` → v2, `{"resourceType"` → FHIR JSON, `<… xmlns="http://hl7.org/fhir">` → FHIR XML).
- Validatie lokaal: StructureDefinitions/ValueSets uit FHIR-packages (R4 + R5; Nictiz-packages voor NL) worden bij
  de build gebundeld; geen terminologieserver-calls (eventueel opt-in, met expliciete waarschuwing).
- Volledige conformiteit van de officiële Java-validator is in de browser niet haalbaar; we richten ons op
  structuur, cardinaliteit, datatypes, fixed values, required bindings op lokale ValueSets en FHIRPath-invarianten.

## 9. Juridisch en organisatorisch
- **Privacyverklaring (AVG)**: duidelijk dat er geen persoonsgegevens worden verwerkt door de dienst; uitleg hoe
  dit technisch geborgd is.
- **Disclaimer**: ontwikkelaarstool, geen medisch hulpmiddel (MDR), geen garantie op volledigheid van validatie.
- **Merknaam**: "HL7" en "FHIR" zijn geregistreerde merken van HL7 International; naam/domein en
  vermelding daarop afstemmen ("for use with HL7®").
- **Licenties** van definitiebronnen en codetabellen (UZOVI, G-standaard, SNOMED, NHG) per bron vastleggen in
  `THIRD_PARTY.md`; sommige alleen naam/structuur, niet de inhoud, tonen.
- Community: issues-templates voor "variant niet ondersteund" (met verplichte anonimisering), bijdragen van profielen.

## 10. Open vragen / beslissingen
1. UI-framework: React of Svelte? (advies: React)
2. Domeinnaam en hosting (advies: Cloudflare Pages met `_headers`).
3. Welke definitiebron(nen) gebruiken we, en is de licentie geschikt voor publieke herpublicatie?
4. Welke NL-profielen/specificaties zijn beschikbaar (HL7 NL, IHE NL, leveranciersdocumentatie)?
5. Wil je bezoekersstatistieken, en zo ja alleen server-side (geen script)?
6. Interface-taal: NL én EN vanaf start?

## 11. Eerstvolgende stappen
1. Beslissingen uit §10 nemen.
2. Fase 0 opzetten: monorepo, CI, hosting met headers, PWA-skelet.
3. Definitiegenerator bouwen voor v2.5.1 als proef en de bundlegrootte meten.
4. Corpus van synthetische testberichten (incl. NL-varianten) aanleggen.
