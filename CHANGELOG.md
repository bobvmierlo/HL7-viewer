# Changelog

Alle noemenswaardige wijzigingen. Versies volgen [Semantic Versioning](https://semver.org/lang/nl/).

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

[0.2.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.2.0
[0.1.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.1.0
