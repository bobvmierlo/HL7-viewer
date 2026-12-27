# Architectuur

Interop Viewer ontleedt en controleert zorgberichten (HL7 v2, FHIR R4, CDA/HL7 v3, EDIFACT) en
DICOM-headers volledig in de browser. Dit document
beschrijft de opbouw en de keuzes daarachter.

## Uitgangspunten

1. **Berichtdata verlaat de browser nooit.** Er is geen backend voor berichten, geen analytics van derden en geen
   foutrapportage; alleen een anonieme [bezoektelling](#bezoektelling)
   en [feedback](#feedback) die de gebruiker zelf verstuurt.
   Dit is technisch afgedwongen (zie [Privacy en beveiliging](#privacy-en-beveiliging)), niet alleen
   beloofd.
2. **Tolerant inlezen, streng rapporteren.** De parser faalt nooit; problemen zijn meldingen met een
   ernst (fout, waarschuwing, info), geen blokkades.
3. **Alle varianten.** HL7 v2.1 t/m v2.9, batches, Z-segmenten, eigen scheidingstekens, MLLP-framing,
   gemengde regeleinden.
4. **Profielen als laag over de standaard**, zodat Nederlandse afspraken en eigen sitespecificaties de
   kern niet raken.
5. **Pakketten zonder UI-afhankelijkheden**, zodat ze ook buiten de webapp bruikbaar zijn.

## Opbouw

pnpm-monorepo, TypeScript strict.

```
apps/web/                  React-webapp (Vite), PWA, statische pagina's, offline build
  worker/                  Cloudflare Worker: bezoektelling, feedback en 404 voor ontbrekende assets
packages/
  core/                    formaatdetectie, gedeeld meldingenmodel
  hl7v2-parser/            tolerante parser met exacte posities, escapes, paden
  hl7v2-defs/              gegenereerde definities per versie (JSON) + loader en opzoekfuncties
  hl7v2-validator/         validatie: syntax, berichtstructuur, velden en datatypes
  hl7v2-profiles/          profielengine, NL-basisprofiel, IHE PAM, import/export
  hl7v2-tools/             anonimiseren, PII-detectie, ACK, JSON/XML-export, vergelijken, bewerken
  edifact/                 EDIFACT-parser, validatie, anonimiseren, Nederlandse berichtdefinities
  markup/                  tolerante JSON- en XML-parser met exacte posities
  fhir/                    FHIR R4: definities, lezen, controleren, samenvatten, anonimiseren
  hl7v3/                   CDA en HL7 v3: lezen, samenvatten, anonimiseren
  dicom/                   DICOM: gegevenswoordenboek en lezer voor de header
scripts/defs-gen/          generators van de definities (HL7 v2, FHIR R4, DICOM)
```

Afhankelijkheden lopen één kant op: `core` ← `hl7v2-parser` ← `hl7v2-defs`/`hl7v2-validator` ←
`hl7v2-tools`/`hl7v2-profiles`; `edifact` staat los (gebruikt alleen `core` en de anonimiseerhulp uit
`hl7v2-tools`). `fhir` en `hl7v3` bouwen op `markup`; `dicom` gebruikt alleen `core` en de BSN-controle.

### Parser

- Houdt per element de bronoffsets bij (start/eind): klikken in de boom selecteert de tekst in de editor
  en andersom, en terugschrijven na bewerken is verliesvrij.
- Herkent scheidingstekens uit MSH, MLLP-framing, meerdere berichten in één invoer, batches
  (`FHS/BHS/BTS/FTS`) en gemengde regeleinden.
- Paden overal in dezelfde notatie: `SEG[segRep]-veld[rep].comp.sub`, bv. `OBX[3]-5[1].2`. Daarnaast
  HAPI Terser- en Cloverleaf-paden in `hl7v2-tools`.

### Definities

- `scripts/defs-gen` zet [hl7v2-dictionary](https://github.com/panates/node-hl7v2) om naar compacte JSON
  per versie: segmenten, velden, datatypes (met componenten), berichtstructuren met groepen,
  trigger-event → structuur. Tabellen zijn in alle versies gelijk en staan in één gedeeld bestand.
- De JSON is gecommit en deterministisch; CI controleert dat hij overeenkomt met de generator
  (`pnpm defs`).
- Elke versie is een aparte chunk. De app laadt bij het opstarten alle definities, zodat werken met een
  bericht nooit meer netwerk nodig heeft.
- Onbekende versies vallen terug op de dichtstbijzijnde bekende versie, met een melding.

### Validatie

In lagen, elk met eigen meldingscodes (`HL7-STRUCT-001` e.d.), pad en positie:

1. **Syntax**: MSH, scheidingstekens, escapes, versie, dubbele control-ID's, batchtellingen.
2. **Structuur**: segmentvolgorde, groepen, verplicht/optioneel en herhaling t.o.v. de berichtstructuur
   (gretige matcher; keuzes in de definities tellen als optioneel).
3. **Velden**: verplicht, herhaling, lengte, vervallen velden, componenten, datatypes (NM, SI, DT, TM,
   DTM) en tabelwaarden (ID, IS, CE, CWE).
4. **Profielregels**: zie hieronder.

### Profielen

Een profiel is een overlay die een nieuwe `Reference` oplevert; viewer en validator werken ongewijzigd op
het resultaat.

- Tabellen samenvoegen of vervangen, Z-segmenten definiëren en plaatsen (na een ankersegment, ook binnen
  een groep en per versie), element-overrides (`SEG-n`, `DT.n`).
- Regels: `bsn` (11-proef), `agb`, `uzovi`, `postcode`, `pattern`, `oneOf`, `present`, met
  `when`/`if`-condities.
- Profielen stapelen: standaard → NL-basis → eigen profiel. Eigen profielen worden geïmporteerd als JSON
  en alleen in `localStorage` bewaard.
- Meegeleverd: NL-basisprofiel (HL7 NL-gidsen) en IHE PAM (ZBE). Bronnen: [NL-BRONNEN.md](NL-BRONNEN.md).

### EDIFACT

- Parser met exacte posities: UNA, release-teken, herhaling (syntaxisversie 4), envelopcontroles.
- Structuurmatching per bericht en controles op element- en componentniveau, op basis van eigen
  definities per berichttype (`packages/edifact/src/defs`, een kleine DSL).
- Alleen Nederlandse zorgberichten; de UN/EDIFACT-directories zelf zitten er niet in. Bronnen:
  [EDIFACT-BRONNEN.md](EDIFACT-BRONNEN.md).

### Anonimiseren

Bekende velden met persoonsgegevens worden vervangen, en een geldig BSN overal in de invoer. Wat kan
identificeren maar niet wordt aangepast (vrije tekst, documenten, onbekende segmenten en Z-segmenten), wordt met
zijn pad gemeld. In HL7 v2 geldt dat voor elk segment dat niet in de lijst van bekende segmenten staat
(`packages/hl7v2-tools/src/anonymise.ts`). Het resultaat is niet gegarandeerd anoniem; de app zegt dat ook.

### FHIR, CDA/HL7 v3 en DICOM

- `markup` leest JSON en XML zelf in plaats van met de browser, omdat posities in de tekst nodig zijn en
  een fout niet mag betekenen dat er niets te zien is. DOCTYPE en externe entiteiten worden nooit
  opgehaald.
- FHIR JSON en XML worden hetzelfde model; controle gebeurt op elementen, datatypes, aantallen, verplichte
  codelijsten en verwijzingen binnen de invoer. Invarianten niet.
- Noemt een resource in `meta.profile` een nl-core-profiel van Nictiz (zibs 2020), dan controleert
  `packages/fhir/src/profiles.ts` ook aantallen, datatypes, vaste waarden en slices daarvan. De generator
  bewaart alleen wat afwijkt van FHIR R4. Codelijsten zitten er niet in (SNOMED CT heeft een eigen
  licentie), en slices die alleen aan een codelijst of verwezen profiel te herkennen zijn ook niet. Een
  onbekend profiel geeft een melding. De app toont per bericht wat wel en niet is gecontroleerd.
- CDA/HL7 v3 is alleen weergave: goed gevormde XML en geldige BSN's, geen schemacontrole.
- DICOM leest een `ArrayBuffer`: impliciete en expliciete VR, beide bytevolgordes, deflate, geneste
  sequences, tekensets en bestanden zonder header. Pixeldata wordt overgeslagen.
- `apps/web/src/docModel.ts` brengt deze formaten in één vorm voor boom, details en samenvatting.
  Leesbare tekst uit een bericht wordt opgebouwd uit een vaste lijst elementen
  (`components/Narrative.tsx`), nooit als HTML ingevoegd.
- De FHIR- en DICOM-definities zijn gegenereerd uit de officiële publicaties (vastgelegd met een
  sha256) en worden net als die van HL7 v2 bij het opstarten geladen. Een bestand openen of slepen
  (`src/openFile.ts`) leest het in het geheugen van de browser; er is geen upload.

### Webapp

- React 19, Vite, Tailwind CSS, i18next (Nederlands en Engels), CodeMirror 6 als editor (in een shadow
  root, zodat de CSP geen inline styles hoeft toe te staan).
- Weergaven: samenvatting, boom tot op subsubveld, tabel per veld, detailpaneel, meldingenpaneel,
  zoeken op pad of waarde, vergelijken, uitvoer (ACK, JSON, XML), naslag van de standaard.
- Alleen voorkeuren (taal, thema, actieve en eigen profielen) staan in `localStorage`; berichtinhoud
  wordt nooit opgeslagen.

### Adressen en statische pagina's

- De naslag heeft per definitie een eigen adres: `/naslag/{bericht|segment|datatype|tabel}/ID`, Engels
  onder `/en/reference/{message|segment|datatype|table}/ID`; een andere versie dan de standaard als
  `?v=2.4`. FHIR en DICOM staan onder `/naslag/fhir/{resource|datatype|codelijst}/ID` en
  `/naslag/dicom/{tag|uid}/ID` (`src/docReference.ts`). De app houdt de adresbalk bij met `history.pushState`.
- Tijdens de build schrijft `src/prerender.ts` een statische HTML-pagina per adres (titel,
  beschrijving, canonical, `hreflang`, JSON-LD) plus `sitemap.xml`, voor zoekmachines en bezoekers
  zonder JavaScript. Daarna neemt de app het over. Definities die alleen het Nederlandse profiel
  toevoegt, krijgen wel een pagina maar `noindex` en staan niet in de sitemap. DICOM-tags en -UID's
  hebben alleen een lijstpagina; hun eigen adres opent in de app.
- Cloudflare serveert `naslag/segment/PID.html` op `/naslag/segment/PID` (`auto-trailing-slash`);
  onbekende adressen vallen terug op de app, behalve onder `/assets/`: daar geeft de Worker een 404 die
  niet wordt gecachet.

### Bezoektelling

- De browser bewaart de datum van de laatste telling in `localStorage` (`src/visit.ts`) en stuurt
  hooguit één keer per dag een lege `POST` naar `/api/visit/day`, of `/api/visit/month` als het ook het
  eerste bezoek van de maand is. Zo telt de server unieke browsers zonder iemand te herkennen.
- Achter dat adres kunnen woorden uit een vaste lijst staan (`src/visitPaths.ts`): eens per maand
  nieuw/terugkerend, computer/mobiel en taal, en welke functies zijn gebruikt. Gebruikte functies
  onthoudt de browser zelf (`trackUse`) en gaan pas mee met de telling op een andere dag, zodat werken
  met een bericht nooit verkeer geeft. Een adres met iets anders weigert de Worker.
- De Worker (`worker/index.ts`) verhoogt losse totalen in een Durable Object (SQLite): per dag, per
  maand, en per maand voor elk woord en land (van Cloudflare), zonder onderling verband. De
  inhoud van een telverzoek wordt niet gelezen, bots worden overgeslagen en Worker-logs staan uit.
  `/bezoekers` toont de totalen, alleen met het wachtwoord van de beheerder (`worker/pages.ts`, zonder
  scripts). De login is een ondertekende cookie die alleen voor `/bezoekers` geldt (`worker/session.ts`) en
  die bij uitloggen ook op de server vervalt;
  bezoekers van de site krijgen geen cookie. Al het andere blijft statisch.
- Inloggen, feedback en tellen zijn per IP-adres per minuut begrensd (`ratelimits` in `wrangler.jsonc`).
  Cloudflare houdt die teller bij; de Worker bewaart het adres niet.
- Alleen het publieke adres (`SITE_URL`) telt; de offline versie, intranetkopieën en previews niet.
- De netwerkindicator slaat alleen deze adressen over; de footer benoemt dat.

### Feedback

- Het formulier (`src/components/FeedbackButton.tsx`) staat alleen op het publieke adres en stuurt bij
  *Versturen* een `POST` met de tekst en een optioneel e-mailadres naar `/api/feedback`; verder niets.
- `src/feedback.ts` zoekt eerst in de browser naar patiëntgegevens: stukken HL7, EDIFACT, FHIR, CDA of DICOM, BSN
  (11-proef), oude of als geboortedatum benoemde datums, adressen, telefoonnummers, e-mailadressen en
  namen na een aanspreekvorm of "patiënt". Ook persoonsgegevens uit het geopende bericht
  (`originals` van het anonimiseren) tellen mee. Bij een treffer gaat er niets naar buiten. Een
  losse naam die niet in het geopende bericht staat, is niet te herkennen; het formulier zegt dat.
- De Worker herhaalt de controle (zonder het geopende bericht, dat kent hij niet), weigert
  verzoeken van andere sites en bewaart dag, tekst en e-mailadres in hetzelfde Durable Object, met een
  maximum per dag en in totaal. De beheerder leest en verwijdert ze op `/bezoekers`.
- De netwerkindicator slaat alleen dit ene adres over.

### Builds

- **Web** (`pnpm build`): app, statische pagina's, sitemap, service worker (Workbox, precachet alle
  assets en definities; daarna werkt de app offline) en `licenses.txt`.
- **Offline** (`build:offline`): één HTML-bestand met alles inline en de CSP in een meta-tag (hashes
  van script en stylesheet, `connect-src 'none'`), voor gebruik zonder internet of op een intranet.
- Beide bevatten de bronvermeldingen en de licentieteksten van alle meegebundelde pakketten
  (`scripts/notices.ts`, getoond via *Bronnen en licenties* in de footer).

## Privacy en beveiliging

| Maatregel                                                                                                                         | Waarom                                                         |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Statische site; de enige server-side code telt bezoeken en bewaart feedback                                                                              | Er is niets dat berichten verwerkt of bewaart                     |
| CSP (`apps/web/public/_headers`): `default-src 'self'`, `connect-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`, enz. | Houdt achtergrondverzoeken naar andere sites tegen, ook bij een bug. Tegen kwaadaardige code in de pagina zelf is het geen volledige bescherming: een CSP beperkt navigatie en WebRTC niet |
| Dezelfde CSP als meta-tag in elke pagina | Beschermt ook een kopie op een server die `_headers` niet kent ([EIGEN-HOSTING.md](EIGEN-HOSTING.md)) |
| WebRTC uitgezet bij het starten (`src/harden.ts`) | Extra drempel, omdat de CSP dit niet dekt |
| Profielen volledig gecontroleerd bij het importeren; foutpagina in plaats van een leeg scherm | Een verkeerd profiel kan de app niet blijvend onbruikbaar maken |
| Grenzen aan uitgepakte omvang en aantal elementen (DICOM) en diepte (JSON, XML) | Een bewerkt bestand laat de browser niet vastlopen |
| Trusted Types met één beleid dat alleen `/sw.js` toestaat                                                                         | DOM-XSS onmogelijk maken                                       |
| Geen externe CDN's, fonts, analytics of tellers van derden                                                                                   | Nul verzoeken naar derden                                      |
| ESLint verbiedt `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` en `sendBeacon` in app-code (uitzonderingen: `visit.ts` en `feedback.ts`)                               | Netwerkcode valt op in review                                  |
| `spellcheck`/`autocomplete`/`autocorrect` uit op invoervelden                                                                     | Uitgebreide spellingcontrole stuurt tekst naar de browsermaker |
| PII-banner bij persoonsgegevens (naam, geboortedatum, adres, telefoon, geldig BSN), met knop *Anonimiseren*                                                                    | Bewustwording bij per ongeluk plakken                          |
| Netwerkindicator: telt verzoeken die de browser verlaten na het laden                                                             | Voor gebruikers zichtbaar en controleerbaar                    |
| `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP/CORP, HSTS, `nosniff`                                                  | Standaard hardening                                            |

## Kwaliteit

- **Vitest**: unit tests per pakket, uitsluitend met synthetische berichten.
- **Playwright** (tegen de productiebuild, met de echte headers via `scripts/serve.mjs`): kernflows,
  geen enkel verzoek na laden en plakken, een lege bezoektelling, tegenhouden van feedback met patiëntgegevens, geen CSP-overtredingen, offline werking, adressen en
  statische pagina's.
- **CI** (GitHub Actions): format, lint, typecheck, unit tests, beide builds, e2e, en controle dat de
  definitie-JSON reproduceerbaar is. Dependabot voor npm en Actions.
- **Bronnen** staan op een vaste versie (`scripts/defs-gen/versions.mjs`). De workflow _Sources_ kijkt elke
  maand of er een nieuwere is van nl-core, DICOM of het HASP-paramedicus-pakket van Nictiz en opent dan een
  issue; bijwerken blijft handwerk.
- Deployen en releases: [DEPLOY.md](DEPLOY.md).
