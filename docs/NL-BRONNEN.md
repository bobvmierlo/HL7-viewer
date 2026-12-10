# Nederlands profiel: bronnen

Waar het NL-basisprofiel (`packages/hl7v2-profiles/src/nl.ts`, `data/nl-tables.json`) op gebaseerd is.

| Bron                                                                                                                                                                       | Gebruikt voor                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stichting HL7 Nederland, Implementatiegids HL7 v2.4 (hfdst. 2 Control, 3 Patient Administration, 9 Document Management, Appendix A Tabellen, Bijlage DBC), incl. updates | BSN in PID-3 (`NLMINBIZA`/`NNNLD`), PID-31/32, FN- en SAD-gebruik, naamvolgorde XPN-11 (NL0–NL4), AGB en UZI in XCN, postcode, MSH-17/18/19, NL-tabelwaarden, ZCO (toestemming) en de plaats ervan, ZDB/ZDH/ZOP en de financiële Z-segmenten |
| Stichting HL7 Nederland, Implementatiegids HL7 v2.3                                                                                                                       | Dezelfde afspraken voor v2.3                                                                                                                                                                                                        |
| Stichting HL7 Nederland, Implementatiegids HL7 v2.2                                                                                                                       | ZPI en ZPV (aanvullende patiënt- en opnamegegevens)                                                                                                                                                                                 |
| Stichting HL7 Nederland, Het Burgerservicenummer in HL7 v2.4-berichten (2008)                                                                                             | BSN-plaatsing, verificatiedatum in CX-7, PID-32                                                                                                                                                                                     |
| IHE ITI Technical Framework, deel 2, ITI-31                                                                                                                                | ZBE-segment (IHE PAM-profiel, `ihe.ts`)                                                                                                                                                                                             |
| ZorgDomein-koppelspecificaties                                                                                                                                             | UZOVI in IN1-3 (`VEKTIS`/`UZOVI`)                                                                                                                                                                                                   |

Overgenomen zijn alleen structuurgegevens: segment- en veldnamen, datatypes, optionaliteit, lengtes,
tabelcodes met een korte omschrijving, de plaats van Z-segmenten en de condities voor verplichte velden.
Toelichtende teksten en voorbeelden niet; de meldingen zijn eigen tekst. Het voorbeeldbericht "ADT^A04
met toestemmingen" gebruikt een fictieve testpatiënt.

## Keuzes

- **UZI-nummer**: geen lengtecontrole (de gids noemt 9 cijfers, het eigen voorbeeld gebruikt er 8).
- **BIG-nummer**: niet gecontroleerd; komt in de v2-gidsen niet als identifiertype voor.
- **ZPI/ZPV** worden geplaatst in ADT-berichten van v2.1 t/m v2.3.1.
- **Codes uit een eigen codesysteem** (bv. `ZH^…^LOCAL` in ZCO-2) worden niet tegen de HL7-tabel
  getoetst; alleen codes zonder codesysteem of met `HL7nnnn`.
- **Geen BSN** is een info-melding, geen fout: niet elke patiënt heeft een BSN.
