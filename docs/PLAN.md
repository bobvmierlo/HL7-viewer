# Plan: HL7 Viewer – client-side HL7 parser & validator

> Status: vastgesteld (v4) · Fase 0–4 en EDIFACT stap 1–3 en naslag gereed, release v0.6.1 (zie §13) · Datum: 9 december 2026 · Scope: HL7 v2.x (fase 1–4), FHIR (fase 5+)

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
4. **Nederlandse afwijkingen** voor zover gebaseerd op de standaard zelf (BSN, FN-namen, SAD-adressen, NL-regels) via een
   profielenlaag; Nederlandse Z-segmenten en leveranciersprofielen staan op de nice-to-have-lijst (§12).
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
- Licht/donker thema (nu: volgt systeem; schakelaar staat op de todo-lijst §12), toetsenbordbediening, interface in **Nederlands en Engels** (i18n vanaf dag één; meer talen later mogelijk).

### 3.3 Validatie (in lagen, met ernst *fout / waarschuwing / info*)
1. **Syntax**: MSH aanwezig, geldige scheidingstekens, geldige escape-sequenties, lege/onbekende segmenten.
2. **Structuur**: segmentvolgorde, groepen, verplicht/optioneel, herhaalbaarheid t.o.v. de berichtstructuur
   (MSH-9.3 of afgeleid uit event via de versiedefinities).
3. **Veldniveau**: verplichte velden, max. (conformance)lengte, herhaalbaarheid, datatypeformaat
   (DT/DTM/TS, NM, SI, ID/IS tegen tabel, CWE/CE-opbouw, XPN/XAD/XCN-componenten).
4. **Profielen** (conformance profiles): NL-basisprofiel en eigen (site-)profielen die gebruikers zelf importeren.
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
| Service worker precachet álle assets incl. definities; definities worden bij het opstarten geladen, niet pas bij plakken | Na eerste bezoek geen netwerkverkeer meer nodig; volledig offline (PWA) |
| Geen externe CDN's, fonts, analytics- of trackingscripts | Geen enkele third-party request (zie §4.1) |
| `spellcheck="false"`, `autocomplete="off"`, `autocorrect="off"` op invoervelden | Chrome/Edge "uitgebreide spellingcontrole" stuurt tekst naar Google/Microsoft |
| Waarschuwing bij gedetecteerde browserextensies die tekstvelden lezen (best effort) + uitleg in FAQ | Extensies (bv. Grammarly) vallen buiten onze controle |
| Standaard **niets** opslaan; opt-in lokale geschiedenis in IndexedDB met "alles wissen" | Gedeelde werkplekken in ziekenhuizen |
| Geen "deel via link" met berichtinhoud (of alleen na anonimiseren, in `#fragment`, met waarschuwing) | URL's belanden in historie, proxylogs, chatapps |
| PII-detectie: banner "Dit lijkt echte patiëntdata (geldig BSN gevonden)" + knop Anonimiseren | Bewustwording bij per ongeluk plakken |
| Trusted Types (`require-trusted-types-for 'script'`) met één beleid dat alleen `/sw.js` toestaat | DOM-XSS onmogelijk maken |
| `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictief, `X-Content-Type-Options: nosniff`, COOP/CORP | Standaard hardening |
| Lockfile, Dependabot, minimale dependencies, SRI/reproducible builds, SBOM | Supply-chain risico beperken |
| Zichtbare "0 netwerkverzoeken"-indicator + Playwright-test die dit afdwingt | Verifieerbaar voor gebruikers én in CI |

Aanvullend: downloadbare **single-file/offline variant** (één HTML of zip) en later een desktop-wrapper (Tauri)
voor organisaties die niets van internet willen laden; dit dekt de use-case van de SmartHL7-clientapplicatie.

**Hosting (besloten): Cloudflare Workers met statische assets** (de opvolger van Cloudflare Pages). Gratis voor statische sites, wereldwijd CDN, HTTP-headers via
`_headers` en preview-deploys per branch/PR. Vereist alleen een gratis Cloudflare-account voor de hosting zelf.
GitHub Pages valt af: geen eigen headers (CSP alleen via `<meta>`, zonder `frame-ancestors`).
Netlify is een gelijkwaardig alternatief als Cloudflare om organisatorische redenen niet kan.

### 4.1 Statistieken (besloten: geen)
Geen statistieken of tellers in de pagina: geen betaalde diensten, geen extra accounts, geen extra code die
netwerkverkeer kan veroorzaken. Daarmee kan de site eerlijk claimen dat er na het laden **nul** verzoeken zijn.
Wie inzicht wil in gebruik, kan dat via GitHub (stars, issues) of later heroverwegen.

## 5. Architectuur

```
monorepo (pnpm workspaces, TypeScript strict)
├── packages/
│   ├── core/            formaat-detectie, gemeenschappelijk AST/pad-model, meldingen-model
│   ├── hl7v2-parser/    tolerante parser + serializer (geen DOM-afhankelijkheden)
│   ├── hl7v2-defs/      gegenereerde JSON-definities per versie (segmenten, velden, datatypes,
│   │                    tabellen, berichtstructuren), lazy per versie geladen
│   ├── hl7v2-validator/ validatielagen + regelengine
│   ├── profiles/        profielformaat + meegeleverde profielen (nl-basis, later meer)
│   ├── tools/           anonimiseren, diff, ACK, JSON/XML-conversie
│   └── fhir-*/          (fase 5) parser, validator, v2→FHIR-mapping
├── apps/web/            UI (Vite + React), Web Worker, PWA
└── scripts/defs-gen/    generator die bronbestanden omzet naar hl7v2-defs
```

**Keuzes**
- **Besloten: React 19 + TypeScript (strict) + Vite.** Groot ecosysteem (TanStack Virtual voor grote lijsten,
  toegankelijke componenten via Radix UI), makkelijk om bijdragers te vinden. Styling met Tailwind CSS
  (geen runtime, CSP-vriendelijk). i18n via `i18next` met NL/EN.
- **Editor**: CodeMirror 6 (licht, goed uitbreidbaar met eigen highlighting en hover-tooltips).
- **Parsing/validatie in een Web Worker** zodat de UI vloeiend blijft bij grote bestanden.
- **Parser-model**: elk element houdt bronoffsets bij (start/eind) → klikken in boom ↔ selectie in editor, en
  verlustvrij terugschrijven (round-trip). Parser faalt nooit; problemen worden meldingen.
- **Pad-notatie** consistent overal: `SEG[segRep]-veld[rep].comp.sub` (bv. `OBX[3]-5[1].2`).
- **Packages zijn UI-onafhankelijk**, zodat ze later ook als npm-library, CLI of VS Code-extensie bruikbaar zijn.

### 5.1 Definities (de grootste klus)
Nodig per versie: segmenten (velden, datatype, optionaliteit, herhaling, lengte), datatypes (componenten),
tabellen (HL7- en gebruikerstabellen met waarden), berichtstructuren (trigger-event → structuur, groepen).

Zie **§5.2 Bronnen** voor de beoordeelde bronnen en de gekozen combinatie.

Aanpak: een **generator** (`scripts/defs-gen`) zet de bron om naar compacte JSON per versie en draait in CI;
de JSON wordt gecommit zodat builds reproduceerbaar zijn. Versies erven waar mogelijk (diff-gebaseerd) om de
bundle klein te houden. Onbekende versies vallen terug op de dichtstbijzijnde bekende versie (met melding).

### 5.2 Bronnen voor definities en NL-varianten

Beoordeling (licenties nog formeel na te lopen vóór publicatie; zie `THIRD_PARTY.md`):

| Bron | Inhoud | Licentie | Gebruik |
|---|---|---|---|
| **hl7v2-dictionary** (npm, Panates) | Segmenten (met namen), velden, datatypes met componenten en subcomponenten, optionaliteit, lengtes, berichtstructuren, trigger-events → structuur, tabellen met omschrijvingen, **v2.1 t/m 2.9** | BSD-3-Clause | **Primaire bron** (sinds fase 1): generator `scripts/defs-gen/generate.mjs` |
| **hl7apy** (Python, CRS4) | Structuren v2.1–2.8.2, tabelcodes zonder omschrijving; geen segmentnamen, lengtes of event-mapping | MIT | Was de bron in fase 0; vervangen door hl7v2-dictionary |
| **HL7 Terminology (THO)** – CodeSystems `v2-0001` … | Alle HL7-gedefinieerde v2-tabellen met waarden (geen NL-vertalingen; wel o.a. Duits) | CC0 | Reserve/kruiscontrole voor tabellen |
| **HL7 v2+ / v2.9.1 vocabulary IG** (`hl7.v2plus`, `hl7.v2.uv.terminology.v291`) | v2.9/2.9.1-inhoud als FHIR-resources | CC0 (vocabulary IG), v2+ zelf HL7-licentie | Bron voor **v2.9.x**; controleren of structuren machine-leesbaar zijn |
| **HL7 v2-to-FHIR IG** | Mappings segment/datatype → FHIR | CC0 (HL7 IG) | Fase 6 (v2→FHIR) |
| HL7 International standaarddocumenten / HL7 v2 database | De officiële bron | Gratis te gebruiken voor implementatie; **herpubliceren van de publicatie zelf niet zonder licentie** | Referentie/controle; geen teksten kopiëren. Veldnamen/structuren zijn feitelijke data, uitgebreide beschrijvingen schrijven we zelf |
| HAPI HL7v2 (Java) | Gegenereerde structuren 2.1–2.8.1 | MPL 1.1 / GPL | Alleen kruiscontrole in tests, geen code/data overnemen (MPL-verplichtingen vermijden) |
| `hl7-dictionary` (npm, ouder) | Definities 2.1–2.7.1 | MIT | Gebruikt in PACSAdminTool voor tabellen; niet nodig naast hl7v2-dictionary |
| **PACSAdminTool** (eigen repo) | HL7-inspector (drill-down tot subcomponent, detailpaneel, samenvatting, versie-terugval) op hl7apy + hl7-dictionary + handmatige segmentnamen | Apache 2.0 | **Referentie voor UX**: samenvattingsbalk, boom + detailpaneel en versie-terugval zijn overgenomen |
| **python-hl7** | Alleen parser (geen definities), MLLP-client | BSD | Inspiratie voor tolerante parsing; geen data |
| **Caristix HL7-Definition** | Zeer complete online naslag (v2 + FHIR) | Commercieel/eigendom Caristix, geen open licentie | **Niet scrapen of overnemen.** Alleen handmatig naslaan om eigen data te controleren |
| hl7.eu (Frank Oemig) | Online v2-standaarden, versievergelijkingen | Auteursrechtelijk beschermd | Alleen handmatige naslag |
| NIST HL7 v2-tools (IGAMT, testtools) | Conformance profiles (XML), testberichten | Overwegend public domain (US gov) | Formaat voor profiel-import; testcorpus |

**Nederlandse bronnen**
- **Nictiz / DECOR** – HL7v2 implementatiegidsen voor laboratoriumuitwisseling (Lab2Lab, Lab2PublicHealth),
  i.s.m. IHE NL, NVKC, NVMM en RIVM → eerste concrete NL-profielen (ORU/OML).
- **zibs / Nictiz** (Nl.zorg.Patient, BSN-regels conform Wbsn-z) → semantische regels en codes
  (naamgebruik, geslacht, adres), ook herbruikbaar voor FHIR (nl-core).
- **HL7 Nederland** – historische v2.x NL-afspraken (FN/SAD-gebruik, NL-tabellen); opvragen bij de vereniging.
- **Nederlandse Z-segmenten**: geen goede openbare bron gevonden → uitgesteld, zie §12 (nice to have).

**Gekozen bron** (fase 1): **hl7v2-dictionary** voor alles (v2.1–2.9). Volgens de makers is de data
gegenereerd uit de HL7 v2 XML-schema's; dezelfde juridische positie als hl7apy (afgeleid van de HL7-database).
Tabellen zijn in alle versies gelijk en staan in één gedeeld bestand. Totaal ± 505 kB gzip voor 14 versies.
Het NL-basisprofiel bouwen we zelf op basis van de standaard (FN/SAD), Nictiz-publicaties en de zibs.

### 5.3 Profielsysteem (basis voor NL-varianten)
Een profiel is een JSON/YAML-overlay op de basisversie:
- velden extra verplicht/verboden maken, lengtes/datatypes aanpassen, tabellen uitbreiden of vervangen;
- Z-segmenten definiëren (naam, velden, plaats in structuur);
- extra regels (bv. "PID-3 moet een identifier met `NLMINBIZA`/`NNNLD` bevatten");
- profielen stapelen: **standaard → NL-basis → eigen site** (later uitbreidbaar met IHE/leverancier, zie §12).

Gebruikers kunnen eigen profielen importeren/exporteren; die worden alleen lokaal bewaard (opt-in).
Later: import van HL7 conformance profiles (XML) en Caristix-/IGAMT-exporten.

## 6. Nederlandse afwijkingen (eerste inventarisatie)

Alleen onderwerpen die uit de standaard zelf of uit openbare NL-bronnen (Nictiz/zibs) volgen.
Nederlandse Z-segmenten zijn bewust buiten scope gelaten (§12).

| Onderwerp | NL-specifiek | Ondersteuning in tool |
|---|---|---|
| BSN | In PID-3 met assigning authority `NLMINBIZA`, identifier type `NNNLD` | Herkennen, 11-proef, label "BSN" |
| Namen | Datatype **FN** met subcomponenten *Own Surname Prefix / Own Surname / Partner Prefix / Partner Surname* (voorvoegsels, partnernaam); naamgebruik-codes | Uitsplitsen en als "de Vries-van den Berg" tonen |
| Adres | **SAD** (straat / straatnaam / huisnummer) + huisnummertoevoeging, postcode `1234 AB` | Uitsplitsen, postcodecontrole |
| Zorgverleners | AGB-code (Vektis), UZI-nummer, BIG-nummer in XCN/PRD | Identifiertype herkennen + formaatcontrole |
| Verzekering | UZOVI-code, polisnummer in IN1 | Herkennen, tabel UZOVI (indien licentie toestaat) |
| Z-segmenten (algemeen) | Onbekende Z-segmenten | Generiek tonen (velden/componenten genummerd), geen foutmelding; gebruiker kan zelf namen toekennen via eigen profiel |
| Codesystemen | NHG-labcodes, LOINC, SNOMED CT, G-standaard (Z-index) in CWE | Codesysteem herkennen en benoemen (geen online lookup) |
| Datums | Onvolledige geboortedatums (onbekende dag/maand) | Tolerante parsing met specifieke melding |
| Tekenset | Vaak 8859/1, regelmatig UTF-8/1252-mix (accenten in namen) | Detectie + waarschuwing |
| Telecom | +31-nummers, XTN-gebruik | Formattering |

Uitgewerkt in fase 3: `packages/hl7v2-profiles` (NL-basisprofiel), bronnen in `docs/NL-BRONNEN.md`.
In afwijking van het eerste plan zijn de Z-segmenten uit de HL7 NL-gidsen (ZCO e.a.) wél opgenomen.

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
| **3. NL & profielen** (3–4 wk) | Profielengine, NL-basisprofiel, BSN/AGB/postcode-regels, FN/SAD-weergave, eigen profielen importeren | Onderscheidend voor NL-markt |
| **4. Gereedschap** (3–4 wk) | Anonimiseren, PII-banner, diff, bewerken, ACK, JSON/XML-export, offline single-file build | Productierijp v1.0 |
| **5. FHIR** | FHIR JSON/XML parser en viewer, validatie tegen StructureDefinitions (lokaal), Nictiz nl-core/zib-packages, FHIRPath | FHIR-viewer |
| **6. Brug v2↔FHIR** | v2→FHIR-mapping (HL7 v2-to-FHIR IG) in de browser | Uniek totaalpakket |

### 8.1 FHIR-vooruitblik
- Formaatdetectie in `core` (begint met `MSH|` → v2, `UNA`/`UNB` → EDIFACT (§12), `{"resourceType"` → FHIR JSON, `<… xmlns="http://hl7.org/fhir">` → FHIR XML).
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

## 10. Beslissingen

| Onderwerp | Besluit |
|---|---|
| UI-framework | React + TypeScript + Vite (Tailwind, Radix UI, CodeMirror 6, i18next) |
| Hosting | Cloudflare Workers (static assets) |
| Statistieken | Geen (geen betaalde diensten of extra accounts) |
| Interface-taal | Nederlands en Engels |
| NL Z-segmenten | Uitgesteld → nice to have (§12) |
| Definitiebronnen | hl7v2-dictionary (v2.1–2.9, BSD-3); THO als reserve; Caristix/hl7.eu alleen handmatige naslag |

### Nog open
1. Domeinnaam: nog te bepalen (rekening houden met HL7®-merkrecht, zie §9). Tot die tijd draait de site op
   het gratis `*.pages.dev`-adres van Cloudflare.

## 11. Eerstvolgende stappen
1. Fase 0 opzetten: monorepo, CI, hosting met headers, PWA-skelet.
2. ~~Definitiegenerator bouwen~~ (gereed, zie §13).
3. Corpus van synthetische testberichten (incl. NL-basisvarianten) aanleggen.

## 12. Todo-lijst

### Gepland
- [x] **Vergelijken (compare)**: twee berichten naast elkaar, verschillen per veld, subveld en subsubveld
      gemarkeerd. Opties om MSH-7/MSH-10 en andere tijdstempels/ID's te negeren; ook twee batches
      vergelijken (bericht voor bericht). Hoort bij fase 4.
- [x] **Licht/donker thema met schakelaar**: nu volgt de site alleen de systeeminstelling; toevoegen:
      keuze licht / donker / systeem, lokaal onthouden (alleen de voorkeur, nooit berichtinhoud).
- [~] **EDIFACT-ondersteuning** (stap 1–3 gereed: viewer, 3i-berichten, MEDSPE/MEDMUT/MEDREC; nog
      MEDRPT/MEDREQ, MEDVRY en MEDEUR) voor Nederlandse zorgberichten, o.a. **MEDRAD** (radiologie),
      **MEDLAB** (laboratorium) en andere ziekenhuisgerelateerde EDIFACT-berichten (te inventariseren).
      Zelfde privacy-principes (alles lokaal). Aanpak:
  - formaatdetectie in `packages/core` uitbreiden (`UNA`/`UNB`/`UNH`);
  - nieuw pakket `edifact-parser` (segmenten `'`, elementen `+`, componenten `:`, release-teken `?`,
    service string advice via `UNA`), met dezelfde boom/detail-weergave als HL7 v2;
  - definities per berichttype (segmenten, elementen, codelijsten); bronnen, licenties en aanpak
    uitgezocht in `docs/EDIFACT-BRONNEN.md`.

### Nice to have
- [ ] **Nederlandse Z-segmenten**: definities en weergave van gangbare NL Z-segmenten (zodra er een goede bron is,
      bv. via HL7 Nederland of geanonimiseerde praktijkberichten).
- [ ] **IHE-profielen met NL-extensies** (PAM incl. ZBE, PIX/PDQ).
- [ ] **Leveranciersprofielen** (HiX, Epic, Cloverleaf-sites, labsystemen) als meegeleverde profielen.
- [ ] Import van HL7 conformance profiles (XML) uit IGAMT/Caristix-exports.
- [ ] Desktop-wrapper (Tauri) naast de offline single-file build.
- [ ] Extra interfacetalen naast NL/EN.

## 13. Voortgang

### Fase 0 – fundament (gereed)
- Monorepo (pnpm workspaces): `apps/web`, `packages/core`, `packages/hl7v2-defs`, `scripts/defs-gen`.
- Webapp: React 19 + Vite + Tailwind, NL/EN (i18next), PWA (offline), netwerkindicator, eerste
  berichtweergave (versie, type, structuur, segmenten) als voorproef.
- Beveiliging: `_headers` met strikte CSP, Trusted Types, Permissions-Policy, HSTS e.d.; ESLint-regel die
  `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` in app-code verbiedt.
- Definitiegenerator: hl7apy 1.3.5 + HL7 Terminology 7.5.0 (checksum gepind) → v2.5.1: 151 segmenten,
  213 berichtstructuren, 475 tabellen; 84 kB gzip.
- Tests: Vitest (formaatdetectie, definities, voorproef) en Playwright (geen enkel verzoek na laden/plakken,
  verzoek naar ander domein wordt geblokkeerd, CSP zonder overtredingen, offline werking, taalwissel).
- CI (GitHub Actions): format, lint, typecheck, unit, build, e2e + controle dat definitie-JSON reproduceerbaar is.
  Dependabot voor npm, Actions en pip. Deploy-instructies in `docs/DEPLOY.md`.

### Fase 1 – viewer (gereed, v0.1.0)
- Overgestapt op **hl7v2-dictionary** (v2.1–2.9): segmentnamen, lengtes, optionaliteit tot op subveld,
  trigger-event → structuur. De hiaten uit fase 0 (event-mapping, lengtes, segmentnamen) zijn daarmee opgelost.
- Nieuw pakket **`hl7v2-parser`**: tolerante parser tot op subsubveld met exacte posities, escape-decodering,
  batches, meerdere berichten, MLLP, eigen scheidingstekens.
- **Inspector**: samenvatting (type, gebeurtenis, structuur, control-ID, verzender/ontvanger, versie met
  terugval), boom segment → veld → herhaling → subveld → subsubveld met namen en tabelbetekenissen, en een
  detailpaneel met datatype, optionaliteit, herhaling, lengte, tabel (met alle tabelwaarden), ruwe en
  gedecodeerde waarde. OBX-5 krijgt het datatype uit OBX-2.
- **Editor** (CodeMirror 6, in een shadow root zodat de strikte CSP geen inline styles hoeft toe te staan):
  kleuren per scheidingsteken, hover-uitleg, zoeken; klik in editor ↔ selectie in boom.
- **Tabelweergave** per veld en **zoeken** op pad (`PID-5.1`, `OBX[2]`) of waarde/naam/betekenis.
- Prestatie: 1 MB (3200 berichten) plakken en tonen in ± 0,5 s; bij meer dan 20 berichten een keuzelijst.
- Release-workflow (tag `v*` → GitHub Release met notities en zip), versie zichtbaar in de footer.

### Fase 2 – validatie (gereed, v0.2.0)
- Nieuw pakket **`hl7v2-validator`**, lagen 1–3 voor v2.1–2.9: syntax (escapes, versie, dubbele
  control-ID's, batchtellingen), berichtstructuur-matching met groepen (greedy matcher; keuzes in de
  definities tellen als optioneel omdat ze vaak reeksen zijn), en veldniveau (verplicht, herhaling, lengte,
  vervallen velden, componenten, datatypes NM/SI/DT/TM/DTM, tabelwaarden ID/IS/CE/CWE).
- Meldingen met code (`HL7-STRUCT-001` e.d.), ernst, pad en positie; vertaald in NL/EN.
- Meldingenpaneel met filter, golflijnen in de editor, stippen in boom/tabel/zoeken, teller per bericht.
- Prestatie: 3200 berichten valideren in ± 0,2 s.

### Fase 4 – gereedschap (gereed, v0.2.0)
- Nieuw pakket **`hl7v2-tools`**: anonimiseren (incl. NL-achternaam met voorvoegsel en BSN met 11-proef),
  PII-detectie, ACK/NACK met ERR (≥ 2.5 en ouder formaat), JSON- en XML-export, vergelijken (LCS op
  segmenten), escaping, HAPI Terser- en Cloverleaf-paden.
- UI: PII-banner, gereedschapsbalk, uitvoerpaneel (kopiëren/downloaden/openen), vergelijkmodus, bewerken in
  het detailpaneel, voorbeeldberichten, thema-schakelaar.
- Offline single-file build (`pnpm --filter @hl7-viewer/web build:offline`): één HTML-bestand met CSP in
  een meta-tag (hashes van het inline script en de stylesheet, `connect-src 'none'`), als release-asset.

### Fase 3 – NL & profielen (gereed, v0.3.0)
- Nieuw pakket **`hl7v2-profiles`**: een profiel is een overlay die een nieuwe `Reference` oplevert
  (tabellen samenvoegen of vervangen, Z-segmenten definiëren en plaatsen na een ankersegment, ook binnen
  een groep en per versie, element-overrides `SEG-n`/`DT.n`), plus regels (`bsn`, `agb`, `uzovi`,
  `postcode`, `pattern`, `oneOf`, `present`, met `when`/`if`-condities). Viewer en validator werken
  ongewijzigd op de overlay.
- NL-basisprofiel en IHE PAM-profiel; import/export van eigen profielen (alleen `localStorage`).
- NL-weergave in de samenvatting: naam (FN + XPN-11), BSN, adres (SAD).
- Bronnen en licentievraag: `docs/NL-BRONNEN.md`.

### EDIFACT (stap 1–3, v0.4.0)
- Nieuw pakket **`edifact`**: parser met exacte posities (UNA, release-teken, niveau B, herhaling in
  syntaxisversie 4), envelopcontroles, structuurmatching per bericht (gretig, onverwachte segmenten
  worden gemeld en overgeslagen), controles op element- en componentniveau, PII-detectie en
  anonimiseren.
- Definities: 3i (alle berichten, versie 1), MEDSPE 3.1/3.3, MEDMUT 3.1, MEDREC 3.2H, uit de
  Nictiz-specificaties (CC BY 4.0). Zie `docs/EDIFACT-BRONNEN.md`.
- Web: eigen inspector (samenvatting uit UNB/UNH, boom met segmentgroepen, detailpaneel met codes en
  toelichting), kleuring in de editor, voorbeelden MEDLAB/MEDRAD/MEDSPE.

### Naslag (v0.5.0)
- Tabblad **Naslag**: berichtstructuren, segmenten, datatypes en tabellen per HL7-versie, recursief
  open te klappen tot subsubvelden en tabelwaarden, met kruisverwijzingen en "gebruikt in"-lijsten.
- Actieve profielen worden over de standaard gelegd (NL Z-segmenten en tabelwaarden, met label).

### Vindbaarheid (v0.6.0)
- Eigen adres per pagina (`/naslag/segment/PID`, Engels onder `/en/`), statische pagina's per adres
  tijdens de build, sitemap, robots.txt, canonical, `hreflang`, Open Graph en JSON-LD.

### Bekende hiaten
- Publicatie van de NL-tabel- en segmentdata wacht op bevestiging van HL7 Nederland
  (`docs/NL-BRONNEN.md`).
- DBC-berichten (ZDM^ZD1–ZD8) en ZIN (master files) zijn niet uitgewerkt.
- Anonimiseren laat vrije tekst (NTE-3, OBX-5 als tekst) ongemoeid en meldt die alleen.
- De offline build bevat alle definities (± 750 kB gzip) en heeft geen service worker nodig.
