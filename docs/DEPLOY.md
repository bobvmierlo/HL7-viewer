# Deployen naar Cloudflare (Workers & Pages)

De site draait als Cloudflare Worker met statische assets. Het Worker-script
(`apps/web/worker/index.ts`) doet alleen de anonieme bezoektelling, bewaart feedback en geeft een 404 voor ontbrekende
bestanden onder `/assets/` (anders zou de browser daar `index.html` voor in de plaats bewaren). Cloudflare bouwt hem rechtstreeks uit GitHub; er zijn geen API-tokens of secrets in
deze repository nodig. De configuratie staat in [`wrangler.jsonc`](../wrangler.jsonc) in de root.

## Eenmalig instellen

1. Cloudflare-dashboard (gratis account) → **Workers & Pages** → **Create** → **Import a repository**
   en kies deze repository.
2. Build-instellingen:

   | Instelling | Waarde |
   |---|---|
   | Project name | `interopviewer` (moet gelijk zijn aan `name` in `wrangler.jsonc`) |
   | Production branch | `main` |
   | Build command | `pnpm install --frozen-lockfile && pnpm --filter @hl7-viewer/web build` |
   | Deploy command | `pnpm exec wrangler deploy` (de versie staat vast in `package.json`) |
   | Non-production branch deploy command | `pnpm exec wrangler preview` (vereist het `previews`-blok in `wrangler.jsonc`) |
   | Root directory | `/` |
   | Build variables | geen nodig (Node 22 en pnpm 10.28.0 worden uit `.nvmrc` en `package.json` gehaald) |

3. Opslaan en deployen. De site komt op `https://interopviewer.<account>.workers.dev`.
4. **Web Analytics / Observability-scripts niet inschakelen**: een extern script wordt door de CSP
   geblokkeerd en is in strijd met het privacyontwerp.

`wrangler deploy` uploadt `apps/web/dist`. Onbekende paden komen bij het
Worker-script (`not_found_handling: none`), dat de app teruggeeft, of een 404 onder `/assets/`. Source maps worden niet gepubliceerd
(`apps/web/public/.assetsignore`).

## Bezoektelling

De aantallen per dag en maand staan op <https://interopviewer.nl/bezoekers>, achter een
wachtwoord. Stel dat eenmalig in, na de eerste deploy met het Worker-script: Workers & Pages →
`interopviewer` → **Settings** → **Variables and Secrets** → **Add**, type **Secret**, naam
`VISITS_PASSWORD`, met een lang, willekeurig wachtwoord. Een volgende deploy laat het staan. Een
login geldt 7 dagen, of tot uitloggen; een nieuw wachtwoord beëindigt alle logins. Zonder dit secret is de pagina voor
niemand te openen; tellen gaat wel door.

De opslag is een Durable Object, dat `wrangler deploy` zelf aanmaakt uit `wrangler.jsonc`. Hernoem of verwijder de klasse `VisitCounter` niet zomaar: daar hangen de tellingen aan. Lokaal
proberen: `npx wrangler dev --var VISITS_PASSWORD:test`. De app zelf telt alleen op het publieke adres.

## Feedback

Feedback uit het formulier staat op dezelfde pagina (`/bezoekers`) en blijft bewaard tot je haar daar
verwijdert. Er is niets extra's voor nodig; er gaat geen e-mail uit. Maximaal 50 berichten per dag en
1000 in totaal; daarna krijgt de afzender een melding. Een e-mailadres van een afzender is een
persoonsgegeven: verwijder het bericht als je het hebt afgehandeld.

## Beveiligingsheaders

`apps/web/public/_headers` wordt meegekopieerd naar `dist/` en door Cloudflare toegepast op de statische
assets (CSP, Trusted Types, Referrer-Policy, Permissions-Policy, HSTS, …). Controleer na de eerste
deploy:

```sh
curl -sI https://interopviewer.<account>.workers.dev | grep -i -E "content-security|referrer|permissions"
```

Lokaal precies zoals Cloudflare het serveert: `pnpm --filter @hl7-viewer/web build && npx wrangler dev`.
De e2e-tests (`pnpm e2e`) draaien tegen een lokale server die hetzelfde `_headers`-bestand toepast.

## security.txt

`apps/web/public/.well-known/security.txt` zegt waar een kwetsbaarheid gemeld kan worden. `Expires` mag
hooguit een jaar vooruit liggen: verleng die datum op tijd.

## Instellingen op GitHub

De site gaat live vanaf `main`, dus die branch hoort beschermd te zijn: alleen via een pull request met
geslaagde CI (**Settings** → **Rules**), en tags `v*` niet te wijzigen of te verwijderen. Zet onder
**Settings** → **Advanced Security** Dependabot security updates, secret scanning en push protection aan.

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

## Eigen domein

De site draait op **https://interopviewer.nl** (Workers & Pages → project → **Settings** →
**Domains & Routes** → *Custom domain*). Dat adres staat ook in `SITE_URL` in
[`apps/web/src/routes.ts`](../apps/web/src/routes.ts) en in `apps/web/public/robots.txt`: canonical-links,
`hreflang`, Open Graph en de sitemap gebruiken het. Verandert het domein, pas dan die twee plekken aan.

Een *Custom domain* vereist dat het domein als zone in hetzelfde Cloudflare-account staat (nameservers
van Cloudflare instellen bij de registrar). Het oude adres `hl7-viewer.imagingexperts.nl` blijft als
tweede *Custom domain* aan de Worker gekoppeld: de app stuurt bezoekers daar zelf door
(`apps/web/src/moved.ts`). Zet er geen redirect-regel voor in de plaats; browsers met een eerdere versie
in de cache kunnen die dan niet meer bijwerken.

Het wildcard-record `*.interopviewer.nl` is voor previews, die achter Cloudflare Access staan. Ook `www`
valt daaronder. Een redirect-regel (domein → **Rules** → **Redirect Rules**, sjabloon *Redirect from WWW
to Root*) stuurt `www` daarom door naar het adres zonder `www`. **Always Use HTTPS** (**SSL/TLS** → **Edge
Certificates**) staat aan.

Zet het `workers.dev`-adres uit (zelfde instelling), zodat zoekmachines de site maar op één adres
vinden. De canonical-links wijzen weliswaar naar het eigen domein, maar één adres is duidelijker.

## Vindbaarheid (SEO)

`pnpm --filter @hl7-viewer/web build` schrijft naast de app een statische HTML-pagina per adres
(`src/prerender.ts`, aangeroepen door de plugin `hl7viewer-prerender` in `vite.config.ts`):

| Adres | Pagina |
|---|---|
| `/`, `/en/` | De viewer, met de tekst "Over Interop Viewer" |
| `/naslag`, `/en/reference` | Overzicht van de naslag |
| `/naslag/segment`, `/en/reference/segment` (ook `bericht`/`message`, `datatype`, `tabel`/`table`) | Lijst per soort |
| `/naslag/segment/PID`, `/en/reference/segment/PID`, … | Eén definitie (± 1.270 per taal) |
| `/naslag/fhir`, `/naslag/fhir/datatype`, `/naslag/fhir/codelijst`, `/naslag/dicom`, `/naslag/dicom/uid` | Lijst per soort van FHIR R4 en DICOM |
| `/naslag/fhir/resource/Patient`, … | Eén FHIR-definitie (± 420 per taal); een DICOM-tag of -UID opent in de app |

Elke pagina heeft een eigen titel, beschrijving, canonical-link, `hreflang`-alternatieven (nl, en,
x-default = nl), Open Graph-tags (`og-image.png`) en JSON-LD (`WebApplication` op de home,
`BreadcrumbList` op de naslag). Daarnaast komen `sitemap.xml`, `robots.txt` en `licenses.txt` in
`dist/`.

Definities die alleen het Nederlandse profiel toevoegt (Z-segmenten zoals ZCO, Nederlandse tabellen)
krijgen wel een pagina, zodat links blijven werken, maar met `noindex`; ze staan niet in de sitemap en
niet in de statische lijsten.

Elke pagina laadt ook de app: die neemt de pagina over en toont dezelfde definitie interactief. De app
houdt de adresbalk bij (`history.pushState`), zodat elke plek in de naslag een eigen, deelbaar adres
heeft; een andere HL7-versie dan de getoonde komt erbij als `?v=2.4`. Links in de naslag zijn echte
`<a href>`-links. De taal volgt het adres: `/en/…` is Engels, de rest Nederlands; alleen `/` schakelt
naar `/en/` als de bezoeker eerder Engels koos.

De service worker precachet alleen `index.html`; offline krijgt elk adres de app, die het adres zelf
leest. Het offline HTML-bestand heeft geen adressen en geen SEO-pagina's.

Cloudflare levert `naslag/segment/PID.html` uit op `/naslag/segment/PID` (standaard
`html_handling: auto-trailing-slash`); `scripts/serve.mjs` doet hetzelfde voor de e2e-tests.
