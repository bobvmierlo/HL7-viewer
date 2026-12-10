# EDIFACT in de Nederlandse zorg: bronnen

Welke EDIFACT-berichten de viewer kent, waar de definities vandaan komen en welke bronnen bewust niet
zijn gebruikt. Code: `packages/edifact`.

## Ondersteunde berichten

Elk EDIFACT-bericht wordt ontleed en getoond (syntaxis volgens ISO 9735: `'` segment, `+` element, `:`
component, `?` release-teken, `UNA`, herhaling in syntaxisversie 4), met controle van de envelop
(UNB/UNH/UNT/UNZ, tellingen en referenties). Voor de berichten hieronder is er daarnaast een definitie
met structuur- en elementcontrole:

| Familie         | Berichten                                                     | Definitie            | Specificatie (Nictiz)                                                                                                                                                       |
| --------------- | ------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3i-berichten    | MEDLAB, MEDRAD, MEDEHB, MEDMUT, MEDOVZ, MEDREC, MEDSPE, MEDVRI, MEDSER (versie 1) | `defs/i3.ts`         | Specificatie berichten 3i-project, versie 3.BSN (2014)                                                                                                                      |
| UN-gebaseerd    | MEDSPE 3.1 en 3.3, MEDMUT 3.1                                 | `defs/itn911.ts`     | Specialistenbrief-bericht 3.1 BSN (2010); Huisartsenbrief en specialistenbrief bericht 3.3 BSN (2008); Patiëntmutatie-bericht 3.1 BSN (2008)                               |
| UN-gebaseerd    | MEDREC 3.2H                                                   | `defs/medrec32h.ts`  | Implementatiehandleiding Medisch Recept Afleverbericht 3.2H BSN (2013)                                                                                                      |
| Servicesegmenten | UNA, UNB, UNG, UNH, UNT, UNE, UNZ                            | `defs/service.ts`    | ISO 9735                                                                                                                                                                    |

Zonder definitie (bv. MEDRPT/MEDREQ 3.2, MEDVRY, de MEDEUR-familie) controleert de viewer alleen
syntaxis en envelop en geeft hij een info-melding.

De Nictiz-specificaties vallen onder de Nictiz-gebruikersvoorwaarden: Creative Commons Naamsvermelding
4.0 (CC BY 4.0). De bronvermelding staat in [THIRD_PARTY.md](../THIRD_PARTY.md) en in de app onder
*Bronnen en licenties*.

## Hoe de definities zijn gemaakt

- Alleen de elementen die de berichten gebruiken, met nummer, naam, formaat, status en gebruik;
  codebetekenissen en toelichtingen zijn korte eigen samenvattingen.
- Evidente drukfouten in de specificaties zijn verbeterd; elke correctie staat in de kop van het
  definitiebestand.
- 3i-berichten: de nestingsindexen volgen de regel _aantal groepen + 1 als het segment mag herhalen_,
  in overeenstemming met de diagrammen en de voorbeelden.
- Codelijsten die naar een externe tabel verwijzen (G-standaard, NHG, ICPC, COSIM) zijn _open_: andere
  waarden geven geen melding.
- Getoetst met praktijkberichten (geanonimiseerd): MEDLAB, MEDRAD en MEDSPE 3.1.

## Bewust niet gebruikt

| Bron                                      | Reden                                                                                                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UN/EDIFACT-directories (UNECE)            | De licentie (`LICENAGR.TXT`) staat het aanpassen en verspreiden van de directories niet toe zonder schriftelijke toestemming van de UN. Er zit dus geen omgezette UN-data in de repo of de app. |
| NHG-Labcodetabel / Nederlandse Labcodeset | Licentieplichtig. Codes worden getoond zoals ze in het bericht staan.                                                                                                                         |

## Links

- Nictiz-documenten: `https://www.nictiz.nl/document/<naam>pdf`, bv.
  https://www.nictiz.nl/document/medehb-medlab-medmut-medovz-medrad-medrec-medspe-medvri-juni-2008pdf
- Nictiz, Gebruikersvoorwaarden (2021):
  https://nictiz.nl/app/uploads/2024/01/20210908-Gebruikersvoorwaarden-Tools-NICTIZ.pdf
- E-Zorg, Medische Berichten Service – dienstbeschrijving (ondersteunde berichten):
  https://ezorg.nl/wp-content/uploads/2022/03/MBS-Dienstbeschrijving.pdf
- UNECE, UN/EDIFACT-directories: https://unece.org/trade/uncefact/unedifact/download
