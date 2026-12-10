# Changelog

Alle noemenswaardige wijzigingen. Versies volgen [Semantic Versioning](https://semver.org/lang/nl/).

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
