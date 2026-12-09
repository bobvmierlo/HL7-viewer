# HL7 Viewer

HL7 v2-berichten ontleden en valideren, **volledig in de browser**. Er is geen server die berichten
ontvangt: de Content-Security-Policy blokkeert technisch elk verzoek naar andere websites, en na het eerste
bezoek werkt de tool offline. FHIR volgt later.

> Status: fase 0 (fundament). Zie [docs/PLAN.md](docs/PLAN.md) voor het volledige plan en de roadmap.

## Ontwikkelen

Vereist Node 22+ en pnpm 10 (`corepack enable`).

```sh
pnpm install
pnpm dev          # ontwikkelserver
pnpm test         # unit tests (Vitest)
pnpm lint && pnpm typecheck
pnpm build        # productiebuild in apps/web/dist
pnpm e2e          # Playwright-tests tegen de build, met de echte beveiligingsheaders
```

### Definities opnieuw genereren

```sh
cd scripts/defs-gen
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python generate.py --versions 2.5.1 --out ../../packages/hl7v2-defs/data
```

## Structuur

| Pad                   | Inhoud                                         |
| --------------------- | ---------------------------------------------- |
| `apps/web`            | React + Vite webapp, PWA, `_headers` (CSP)     |
| `packages/core`       | Formaatdetectie, gedeelde typen                |
| `packages/hl7v2-defs` | Gegenereerde HL7 v2-definities (JSON) + loader |
| `scripts/defs-gen`    | Generator (hl7apy + HL7 Terminology)           |

Deployen: zie [docs/DEPLOY.md](docs/DEPLOY.md). Bronnen en licenties: zie [THIRD_PARTY.md](THIRD_PARTY.md).

## Licentie

Apache 2.0. HL7® en FHIR® zijn geregistreerde handelsmerken van Health Level Seven International.
