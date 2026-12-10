# HL7 Viewer

**Online: <https://hl7-viewer.imagingexperts.nl>** · [HL7 v2-naslag](https://hl7-viewer.imagingexperts.nl/naslag) · [English](https://hl7-viewer.imagingexperts.nl/en/)

HL7 v2- en EDIFACT-berichten (Nederlandse zorgberichten zoals MEDLAB, MEDRAD en MEDSPE) ontleden en
valideren, **volledig in de browser**. Er is geen server die berichten
ontvangt: de Content-Security-Policy blokkeert technisch elk verzoek naar andere websites, en na het eerste
bezoek werkt de tool offline. FHIR volgt later.

> Status: v0.6.1: viewer, naslag van de standaard per versie (met een eigen adres per definitie, ook in het Engels), validatie, gereedschap (anonimiseren, vergelijken, ACK, export), Nederlandse profielen (BSN, ZCO-toestemmingen, eigen profielen) en EDIFACT (3i-berichten, MEDSPE, MEDMUT, MEDREC) gereed. Bronnen: [docs/NL-BRONNEN.md](docs/NL-BRONNEN.md) en [docs/EDIFACT-BRONNEN.md](docs/EDIFACT-BRONNEN.md). Zie [CHANGELOG.md](CHANGELOG.md).

![Inspector](docs/inspector.png) Zie [docs/PLAN.md](docs/PLAN.md) voor het volledige plan en de roadmap.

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
| `scripts/defs-gen`         | Generator (hl7apy + HL7 Terminology)                   |

Deployen: zie [docs/DEPLOY.md](docs/DEPLOY.md). Bronnen en licenties: zie [THIRD_PARTY.md](THIRD_PARTY.md).

## Licentie

Apache 2.0. HL7® en FHIR® zijn geregistreerde handelsmerken van Health Level Seven International.
