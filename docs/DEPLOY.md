# Deployen naar Cloudflare (Workers & Pages)

De site is volledig statisch en draait als Cloudflare Worker **met alleen statische assets** (geen
Worker-script). Cloudflare bouwt hem rechtstreeks uit GitHub; er zijn geen API-tokens of secrets in
deze repository nodig. De configuratie staat in [`wrangler.jsonc`](../wrangler.jsonc) in de root.

## Eenmalig instellen

1. Cloudflare-dashboard (gratis account) → **Workers & Pages** → **Create** → **Import a repository**
   en kies deze repository.
2. Build-instellingen:

   | Instelling | Waarde |
   |---|---|
   | Project name | `hl7-viewer` (moet gelijk zijn aan `name` in `wrangler.jsonc`) |
   | Production branch | `main` |
   | Build command | `pnpm install --frozen-lockfile && pnpm --filter @hl7-viewer/web build` |
   | Deploy command | `npx wrangler deploy` |
   | Non-production branch deploy command | `npx wrangler preview` (standaard; vereist het `previews`-blok in `wrangler.jsonc`) |
   | Root directory | `/` |
   | Build variables | geen nodig (Node 22 en pnpm 10.28.0 worden uit `.nvmrc` en `package.json` gehaald) |

3. Opslaan en deployen. De site komt op `https://hl7-viewer.<account>.workers.dev`.
4. **Web Analytics / Observability-scripts niet inschakelen**: een extern script wordt door de CSP
   geblokkeerd en is in strijd met het privacyontwerp.

`wrangler deploy` uploadt `apps/web/dist`. Onbekende paden krijgen `index.html`
(`not_found_handling: single-page-application`). Source maps worden niet gepubliceerd
(`apps/web/public/.assetsignore`).

## Beveiligingsheaders

`apps/web/public/_headers` wordt meegekopieerd naar `dist/` en door Cloudflare toegepast op de statische
assets (CSP, Trusted Types, Referrer-Policy, Permissions-Policy, HSTS, …). Controleer na de eerste
deploy:

```sh
curl -sI https://hl7-viewer.<account>.workers.dev | grep -i -E "content-security|referrer|permissions"
```

Lokaal precies zoals Cloudflare het serveert: `pnpm --filter @hl7-viewer/web build && npx wrangler dev`.
De e2e-tests (`pnpm e2e`) draaien tegen een lokale server die hetzelfde `_headers`-bestand toepast.

## Een release uitbrengen

1. Werk `CHANGELOG.md` bij en verhoog `version` in `apps/web/package.json` (en de root `package.json`).
2. Pull request → CI groen → mergen naar `main`. Cloudflare zet `main` automatisch live.
3. Tag de merge-commit en push de tag:

   ```sh
   git checkout main && git pull
   git tag v0.1.0 && git push origin v0.1.0
   ```

   Of via de GitHub-website: **Releases** → **Draft a new release** → bij *Choose a tag* de nieuwe
   tag typen (bv. `v0.2.0`) en *Create new tag on publish* kiezen, *Target* `main` laten staan →
   **Publish release** (niet *Save draft*: een concept maakt nog geen tag aan). Titel en beschrijving
   mogen leeg blijven.

   De workflow *Release* draait alle tests opnieuw en maakt de GitHub Release (of vult de release die
   je op de website hebt gemaakt aan) met de notities uit `CHANGELOG.md`, een zip van de statische site
   (voor wie hem op een eigen intranet wil hosten) en het offline HTML-bestand. De tag moet gelijk zijn
   aan `version` in `apps/web/package.json`, anders stopt de workflow.

Het versienummer staat onderaan de site, zodat je kunt zien welke versie live staat.

## Eigen domein (later)

Workers & Pages → project → **Settings** → **Domains & Routes** → **Add** → *Custom domain*. Het
`workers.dev`-adres blijft daarnaast werken (uit te zetten onder dezelfde instelling).
