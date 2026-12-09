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
   | Environment variable | `NODE_VERSION` = `22` |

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

## Eigen domein (later)

Workers & Pages → project → **Custom domains**. Het `.pages.dev`-adres blijft daarnaast werken.
