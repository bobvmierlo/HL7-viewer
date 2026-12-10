# Nederlandse afwijkingen: bronnen

Waar de kennis in het NL-profiel (`packages/hl7v2-profiles/src/nl.ts`, `data/nl-tables.json`)
vandaan komt, en wat er wel en niet uit is overgenomen.

## Bronnen

| Bron | Wat erin staat | Beschikbaarheid |
|---|---|---|
| **Stichting HL7 Nederland – Implementatiegids HL7 v2.4** (hfdst. 2 Control, 3 Patient Administration, 9 Document Management (ZCO), Appendix A Tabellen, Bijlage DBC), incl. updates 2016 en nov. 2021 | BSN in PID-3 (`NLMINBIZA`/`NNNLD`), PID-31/32, FN- en SAD-gebruik, XPN-11 naamvolgorde NL0–NL4, AGB (Vektis) en UZI (CIBG/NPI) in XCN, postcode, MSH-17/18/19, NL-tabelwaarden, **ZCO** (toestemming) en de plaats ervan in ADT_A01/ADR_A19, ZDB/ZDH/ZOP en de financiële Z-segmenten | Alleen voor leden, via hl7.nl |
| **Implementatiegids HL7 v2.3** | Zelfde NL-afspraken voor 2.3; vermeldt dat ZPI en ZPV vanaf 2.3 niet meer nodig zijn | Alleen voor leden |
| **Implementatiegids HL7 v2.2** | ZPI- en ZPV-segment (aanvullende patiënt- en opnamegegevens) | Alleen voor leden |
| **Het Burgerservicenummer in HL7 v2.4-berichten** (HL7 NL, 2008) | BSN-plaatsing, verificatiedatum in CX-7, PID-32 `NNNLD`/`NNWID`, volgorde in PID-3 | Openbaar |
| **IHE ITI TF-2 (ITI-31, Patient Encounter Management)** | ZBE-segment (bewegingen) | Openbaar (ihe.net) |
| ZorgDomein-koppelspecificaties | UZOVI in IN1-3 met `VEKTIS`/`UZOVI` | Openbaar |

Niet gebruikt: de "Implementatiegids HL7 v2.6 US" (dat is de internationale standaard van
HL7 International, geen NL-aanvulling) en de Implementatiegids HL7 v3 (geen v2).

## Wat is overgenomen

Alleen **feitelijke, structurele gegevens** die nodig zijn om berichten te kunnen lezen en toetsen:
segment- en veldnamen, datatypes, optionaliteit, lengtes, tabelcodes met een korte omschrijving, de
plaats van een Z-segment in een berichtstructuur en de condities voor verplichte velden. Geen
toelichtende teksten, voorbeelden of tabellen in hun opmaak; de controlemeldingen zijn eigen tekst.

Het voorbeeldbericht "ADT^A04 met toestemmingen" volgt de opbouw van het voorbeeld uit de v2.4-gids,
met een fictieve testpatiënt en een BSN uit de testreeks.

## Licentie: open vraag

De implementatiegidsen zijn ledeninhoud van Stichting HL7 Nederland. Of het publiceren van de
afgeleide structuurgegevens (tabelcodes, Z-segmentdefinities) in een openbare repository is
toegestaan, is **nog niet bevestigd** door HL7 Nederland. Tot dat duidelijk is:

- staat de data in een apart bestand (`data/nl-tables.json`) en een apart profiel, zodat het eenvoudig
  te verwijderen of te vervangen is;
- vermeldt het profiel zijn bronnen (`sources`), zichtbaar in de export van het profiel.

## Bewuste keuzes

- **UZI-nummer**: geen lengtecontrole. De gids noemt 9 cijfers, maar het eigen voorbeeld gebruikt er 8.
- **BIG-nummer**: niet gecontroleerd; komt in de v2-gidsen niet als identifiertype voor.
- **ZPI/ZPV** worden geplaatst in ADT-berichten van v2.1 t/m v2.3.1 (in 2.3 nog toegestaan voor
  bestaande koppelingen).
- **Codes uit een eigen codesysteem** (bv. `ZH^…^LOCAL` in ZCO-2) worden niet tegen de HL7-tabel
  getoetst; alleen codes zonder codesysteem of met `HL7nnnn`.
- **"Geen BSN"** is een *info*-melding, geen fout: niet elke patiënt heeft een BSN.
