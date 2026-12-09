# Changelog

Alle noemenswaardige wijzigingen. Versies volgen [Semantic Versioning](https://semver.org/lang/nl/).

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

[0.1.0]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/v0.1.0
