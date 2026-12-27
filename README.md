# Interop Viewer

[![CI](https://github.com/bobvmierlo/HL7-viewer/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bobvmierlo/HL7-viewer/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/bobvmierlo/HL7-viewer)](https://github.com/bobvmierlo/HL7-viewer/releases/latest)
[![Licentie](https://img.shields.io/github/license/bobvmierlo/HL7-viewer?label=licentie)](LICENSE)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Finteropviewer.nl&label=site)](https://interopviewer.nl)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20in%20de%20browser-brightgreen)](#interop-viewer)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)](https://react.dev)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/bobvmierlo)

Nederlands · [English](README.en.md)

**Online: <https://interopviewer.nl>** · [naslag van HL7 v2, FHIR en DICOM](https://interopviewer.nl/naslag)

HL7 v2, FHIR R4, CDA/HL7 v3, EDIFACT (Nederlandse zorgberichten zoals MEDLAB, MEDRAD en MEDSPE) en
DICOM-headers bekijken en controleren, **volledig in de browser**. Er is geen server die berichten
ontvangt, de Content-Security-Policy houdt achtergrondverzoeken naar andere websites tegen, en na het eerste
bezoek werkt de tool offline.

Mogelijkheden: viewer tot op subsubveld, validatie tegen de standaard (HL7 v2.1 t/m v2.9), naslag van
HL7 v2 per versie, FHIR R4 en DICOM, Nederlandse profielen (BSN, ZCO-toestemmingen, eigen profielen), EDIFACT
(3i-berichten, MEDSPE, MEDMUT, MEDREC), FHIR R4 (controle tegen de basisstandaard en deels tegen de Nederlandse nl-core-profielen),
CDA/HL7 v3 en DICOM-headers (bekijken) en gereedschap (anonimiseren, vergelijken, ACK, export). Een
offline versie als één HTML-bestand staat bij elke [release](https://github.com/bobvmierlo/HL7-viewer/releases),
net als een zip om [zelf te hosten](docs/EIGEN-HOSTING.md).
Wijzigingen: [CHANGELOG.md](CHANGELOG.md).

## Ontwikkelen

Vereist Node 22+ en pnpm 10 (`corepack enable`).

```sh
pnpm install
pnpm dev          # ontwikkelserver
pnpm test         # unit tests (Vitest)
pnpm lint && pnpm typecheck
pnpm build        # productiebuild in apps/web/dist
pnpm e2e          # Playwright-tests tegen de build, met de echte beveiligingsheaders
pnpm --filter @hl7-viewer/web build:offline   # één HTML-bestand in apps/web/dist-offline
```

### Definities opnieuw genereren

```sh
pnpm defs   # schrijft packages/hl7v2-defs/data/*.json uit hl7v2-dictionary
pnpm defs:fhir   # packages/fhir/data uit de FHIR R4-definities en nl-core-profielen
pnpm defs:dicom  # packages/dicom/data uit DICOM PS3.6
```

## Structuur

| Pad                        | Inhoud                                                 |
| -------------------------- | ------------------------------------------------------ |
| `apps/web`                 | React + Vite webapp, PWA, `_headers` (CSP)             |
| `packages/core`            | Formaatdetectie, gedeelde typen                        |
| `packages/hl7v2-defs`      | Gegenereerde HL7 v2-definities (JSON) + loader         |
| `packages/hl7v2-parser`    | Tolerante HL7 v2-parser met exacte posities            |
| `packages/hl7v2-validator` | Validatie: syntax, structuur, velden en datatypes      |
| `packages/hl7v2-tools`     | Anonimiseren, ACK, JSON/XML-export, vergelijken, paden |
| `packages/hl7v2-profiles`  | Profielen: NL-basisprofiel (BSN, ZCO, …), IHE PAM      |
| `packages/edifact`         | EDIFACT-parser, validatie, anonimiseren, NL-berichten  |
| `packages/markup`          | JSON- en XML-parser met exacte posities                |
| `packages/fhir`            | FHIR R4: lezen, controleren, anonimiseren              |
| `packages/hl7v3`           | CDA en HL7 v3: lezen, samenvatten, anonimiseren        |
| `packages/dicom`           | DICOM-headers lezen                                    |
| `scripts/defs-gen`         | Generators van de definities (HL7 v2, FHIR, DICOM)     |

Meer: [architectuur](docs/ARCHITECTUUR.md), [deployen en releases](docs/DEPLOY.md), bronnen van het
[Nederlandse profiel](docs/NL-BRONNEN.md) en van [EDIFACT](docs/EDIFACT-BRONNEN.md).

## Bronnen

De HL7 v2-definities zijn afgeleid van de HL7 Version 2-standaard (© Health Level Seven International)
via [hl7v2-dictionary](https://github.com/panates/node-hl7v2) (BSD-3-Clause). Het Nederlandse profiel is
gebaseerd op de implementatiegidsen van [Stichting HL7 Nederland](https://www.hl7.nl), de
EDIFACT-definities op specificaties van [Nictiz](https://www.nictiz.nl) (CC BY 4.0), FHIR op
[FHIR R4](https://hl7.org/fhir/R4/) en de nl-core-profielen van Nictiz (CC0) en DICOM op [PS3.6](https://www.dicomstandard.org) (© NEMA). Alle bronnen en
licenties: [THIRD_PARTY.md](THIRD_PARTY.md), en in de app onder _Bronnen en licenties_.

Beveiligingsprobleem gevonden? Zie [SECURITY.md](SECURITY.md).

## Licentie

Apache 2.0. HL7® en FHIR® zijn geregistreerde handelsmerken van Health Level Seven International. HL7
Viewer is niet verbonden aan of goedgekeurd door HL7 International.
