# Deployen naar Cloudflare Pages

De site is volledig statisch. Cloudflare Pages bouwt hem rechtstreeks uit GitHub; er zijn geen
API-tokens of secrets in deze repository nodig.

## Eenmalig instellen

1. Log in op het Cloudflare-dashboard (gratis account) → **Workers & Pages** → **Create** → **Pages** →
   **Connect to Git** en kies deze repository.
2. Build-instellingen:

   | Instelling | Waarde |
   |---|---|
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `pnpm install --frozen-lockfile && pnpm --filter @hl7-viewer/web build` |
   | Build output directory | `apps/web/dist` |
   | Root directory | `/` (leeg laten) |
   | Environment variables | `NODE_VERSION` = `22`, `PNPM_VERSION` = `10.28.0` |

3. Opslaan en deployen. De site komt op `https://<projectnaam>.pages.dev`. Elke pull request krijgt
   automatisch een preview-URL.
4. **Web Analytics niet inschakelen**: dat voegt een extern script toe, wat door de CSP wordt geblokkeerd
   en in strijd is met het privacyontwerp.

## Beveiligingsheaders

`apps/web/public/_headers` wordt meegekopieerd naar `dist/` en door Cloudflare Pages toegepast
(CSP, Trusted Types, Referrer-Policy, Permissions-Policy, HSTS, …). Controleer na de eerste deploy:

```sh
curl -sI https://<projectnaam>.pages.dev | grep -i -E "content-security|referrer|permissions"
```

De e2e-tests (`pnpm e2e`) draaien tegen een lokale server die exact dit bestand toepast.

## Een release uitbrengen

1. Werk `CHANGELOG.md` bij en verhoog `version` in `apps/web/package.json` (en de root `package.json`).
2. Pull request → CI groen → mergen naar `main`. Cloudflare Pages zet `main` automatisch live.
3. Tag de merge-commit en push de tag:

   ```sh
   git checkout main && git pull
   git tag v0.1.0 && git push origin v0.1.0
   ```

   De workflow *Release* draait alle tests opnieuw en maakt een GitHub Release met de notities uit
   `CHANGELOG.md` en een zip van de statische site (voor wie hem op een eigen intranet wil hosten).

Het versienummer staat onderaan de site, zodat je kunt zien welke versie live staat.

## Eigen domein (later)

Workers & Pages → project → **Custom domains**. Het `.pages.dev`-adres blijft daarnaast werken.
