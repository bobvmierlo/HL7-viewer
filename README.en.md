# HL7 Viewer

[![CI](https://github.com/bobvmierlo/HL7-viewer/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bobvmierlo/HL7-viewer/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/bobvmierlo/HL7-viewer)](https://github.com/bobvmierlo/HL7-viewer/releases/latest)
[![License](https://img.shields.io/github/license/bobvmierlo/HL7-viewer)](LICENSE)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fhl7-viewer.imagingexperts.nl&label=site)](https://hl7-viewer.imagingexperts.nl/en/)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20in%20the%20browser-brightgreen)](#hl7-viewer)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)](https://react.dev)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/bobvmierlo)

[Nederlands](README.md) · English

**Online: <https://hl7-viewer.imagingexperts.nl/en/>** · [HL7 v2 reference](https://hl7-viewer.imagingexperts.nl/en/reference)

Parse and validate HL7 v2 and EDIFACT messages (Dutch healthcare messages such as MEDLAB, MEDRAD and
MEDSPE), **entirely in the browser**. No server ever receives your messages: the Content Security
Policy technically blocks every request to other websites, and after the first visit the tool works
offline.

Features: viewer down to sub-subcomponent level, validation against the standard (HL7 v2.1 to v2.9),
a reference of the standard per version, Dutch profiles (BSN, ZCO consents, custom profiles), EDIFACT
(3i messages, MEDSPE, MEDMUT, MEDREC) and tools (anonymise, compare, ACK, export). An offline version
as a single HTML file is attached to every [release](https://github.com/bobvmierlo/HL7-viewer/releases).
Changes: [CHANGELOG.md](CHANGELOG.md).

## Development

Requires Node 22+ and pnpm 10 (`corepack enable`).

```sh
pnpm install
pnpm dev          # development server
pnpm test         # unit tests (Vitest)
pnpm lint && pnpm typecheck
pnpm build        # production build in apps/web/dist
pnpm e2e          # Playwright tests against the build, with the real security headers
pnpm --filter @hl7-viewer/web build:offline   # single HTML file in apps/web/dist-offline
```

### Regenerating the definitions

```sh
pnpm defs   # writes packages/hl7v2-defs/data/*.json from hl7v2-dictionary
```

## Structure

| Path                       | Contents                                                  |
| -------------------------- | --------------------------------------------------------- |
| `apps/web`                 | React + Vite web app, PWA, `_headers` (CSP)               |
| `packages/core`            | Format detection, shared types                            |
| `packages/hl7v2-defs`      | Generated HL7 v2 definitions (JSON) + loader              |
| `packages/hl7v2-parser`    | Tolerant HL7 v2 parser with exact positions               |
| `packages/hl7v2-validator` | Validation: syntax, structure, fields and data types      |
| `packages/hl7v2-tools`     | Anonymise, ACK, JSON/XML export, compare, paths           |
| `packages/hl7v2-profiles`  | Profiles: Dutch base profile (BSN, ZCO, …), IHE PAM       |
| `packages/edifact`         | EDIFACT parser, validation, anonymisation, Dutch messages |
| `scripts/defs-gen`         | Generator for the HL7 v2 definitions (hl7v2-dictionary)   |

More, in Dutch: [architecture](docs/ARCHITECTUUR.md), [deployment and releases](docs/DEPLOY.md),
sources of the [Dutch profile](docs/NL-BRONNEN.md) and of [EDIFACT](docs/EDIFACT-BRONNEN.md).

## Sources

The HL7 v2 definitions are derived from the HL7 Version 2 standard (© Health Level Seven
International) via [hl7v2-dictionary](https://github.com/panates/node-hl7v2) (BSD-3-Clause). The
Dutch profile is based on the implementation guides of [Stichting HL7 Nederland](https://www.hl7.nl),
the EDIFACT definitions on specifications by [Nictiz](https://www.nictiz.nl) (CC BY 4.0). All sources
and licences: [THIRD_PARTY.md](THIRD_PARTY.md), and in the app under _Sources and licences_.

Found a security issue? See [SECURITY.md](SECURITY.md).

## Licence

Apache 2.0. HL7® and FHIR® are registered trademarks of Health Level Seven International. HL7 Viewer
is not affiliated with or endorsed by HL7 International.
