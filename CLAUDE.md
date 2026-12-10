# Werkafspraken voor Claude

## Elke wijziging is een release

Elke pull request die iets aan de site of de pakketten verandert, wordt uitgebracht als release.
Vergeet dit niet; de eigenaar wil er niet om hoeven vragen. In dezelfde pull request:

1. Verhoog `version` in `package.json` (root) én `apps/web/package.json` (gelijk houden), volgens
   Semantic Versioning: nieuwe functie → minor (0.6.0 → 0.7.0), alleen een fout hersteld → patch
   (0.6.0 → 0.6.1).
2. Voeg in `CHANGELOG.md` een kopje `## [x.y.z] - JJJJ-MM-DD` toe met wat er is toegevoegd, gewijzigd
   of hersteld, en onderaan de link `[x.y.z]: https://github.com/bobvmierlo/HL7-viewer/releases/tag/vx.y.z`.
3. Werk de statusregel in `README.md` (en zo nodig `docs/PLAN.md`, §13) bij naar de nieuwe versie.

Na het mergen naar `main` (pas als CI groen is):

4. Tag de merge-commit en push de tag: `git tag vx.y.z <merge-sha> && git push origin vx.y.z`.
   De workflow _Release_ maakt dan de GitHub Release met de notities uit `CHANGELOG.md`; de tag moet
   gelijk zijn aan `version` in `apps/web/package.json`.
5. Controleer dat die workflow slaagt en dat de footer van https://hl7-viewer.imagingexperts.nl de
   nieuwe versie toont.

Alleen documentatie die niet in de site terechtkomt (bv. `docs/`, deze file) hoeft geen release.

## Checks voor een push

`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`, en `pnpm e2e` bij
wijzigingen in de app. Zie `docs/DEPLOY.md` voor deployen en releases.
