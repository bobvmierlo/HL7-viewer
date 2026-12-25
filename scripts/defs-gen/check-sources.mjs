#!/usr/bin/env node
/**
 * Is there a newer version of a source than the one in versions.mjs? Prints the result; in GitHub
 * Actions (.github/workflows/sources.yml) it opens one issue per new version. Never changes a file.
 */
import { pathToFileURL } from 'node:url';
import { VERSIONS } from './versions.mjs';

/** Order of two versions such as `0.12.0-beta.4` (semver) or `2026d`. */
export function compareVersions(a, b) {
  const parse = (v) => {
    const [release, ...pre] = v.split('-');
    return [release.split('.'), pre.join('-').split('.').filter(Boolean)];
  };
  const parts = (x, y) => {
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === undefined || y[i] === undefined) return x[i] === undefined ? -1 : 1;
      if (x[i] === y[i]) continue;
      const numeric = /^\d+$/.test(x[i]) && /^\d+$/.test(y[i]);
      return (numeric ? Number(x[i]) < Number(y[i]) : x[i] < y[i]) ? -1 : 1;
    }
    return 0;
  };
  const [releaseA, preA] = parse(a);
  const [releaseB, preB] = parse(b);
  const order = parts(releaseA, releaseB);
  if (order) return order;
  // 1.0.0 comes after 1.0.0-beta.
  if (!preA.length || !preB.length) return Math.sign(preB.length - preA.length);
  return parts(preA, preB);
}

/** The newest version after `current`, or undefined. */
export function newer(versions, current) {
  const last = versions.reduce((a, b) => (compareVersions(a, b) < 0 ? b : a), current);
  return last === current ? undefined : last;
}

/** Released versions in a FHIR package list: no release candidates, trials or alphas. */
export const released = (versions) =>
  versions.filter((v) => /^\d+\.\d+\.\d+(-beta[.\d]*)?$/.test(v));

/** Editions in the list of folders of the DICOM site. */
export const editions = (html) => [...new Set(html.match(/\b20\d\d[a-z]\b/g) ?? [])];

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}

const fhirPackage = (id) => async () => {
  const { versions } = await (await get(`https://packages.simplifier.net/${id}`)).json();
  return released(Object.keys(versions ?? {}));
};

const UPDATE = (generator, command) =>
  `Bijwerken: pas de versie aan in \`scripts/defs-gen/versions.mjs\` en het controlegetal in ` +
  `\`${generator}\`, draai \`${command}\`, bekijk de wijzigingen in de definities en breng een release uit.`;

const SOURCES = [
  {
    name: 'nl-core (Nictiz)',
    current: VERSIONS.nlCore,
    versions: fhirPackage('nictiz.fhir.nl.r4.nl-core'),
    link: (v) => `https://simplifier.net/packages/nictiz.fhir.nl.r4.nl-core/${v}`,
    todo: UPDATE('scripts/defs-gen/nl-core.mjs', 'pnpm defs:fhir'),
  },
  {
    name: 'DICOM PS3.6',
    current: VERSIONS.dicom,
    versions: async () =>
      editions(await (await get('https://dicom.nema.org/medical/dicom/')).text()),
    link: (v) => `https://dicom.nema.org/medical/dicom/${v}/`,
    todo: UPDATE('scripts/defs-gen/dicom.mjs', 'pnpm defs:dicom'),
  },
  {
    name: 'HASP-paramedicus (Nictiz ELZ)',
    current: VERSIONS.elz,
    versions: fhirPackage('nictiz.fhir.nl.r4.elz'),
    link: (v) => `https://simplifier.net/packages/nictiz.fhir.nl.r4.elz/${v}`,
    todo:
      'Interop Viewer gebruikt dit pakket nog niet. Bekijk of de profielen inmiddels bedoeld zijn ' +
      'voor implementatie; zo ja, dan kunnen ze bij de Nederlandse profielen. Zo nee: zet deze ' +
      'versie in `scripts/defs-gen/versions.mjs`.',
  },
];

/** Open the issue, unless there already is one with this title, also when that is closed. */
async function openIssue(title, body) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
  const api = `https://api.github.com/repos/${GITHUB_REPOSITORY}/issues`;
  const headers = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
  };
  for (let page = 1; ; page++) {
    const query = `state=all&creator=github-actions%5Bbot%5D&per_page=100&page=${page}`;
    const res = await fetch(`${api}?${query}`, { headers });
    if (!res.ok) throw new Error(`Issues: ${res.status}`);
    const issues = await res.json();
    if (issues.some((i) => i.title === title)) return 'issue bestaat al';
    if (issues.length < 100) break;
  }
  const res = await fetch(api, { method: 'POST', headers, body: JSON.stringify({ title, body }) });
  if (!res.ok) throw new Error(`Issue: ${res.status}`);
  return `issue geopend: ${(await res.json()).html_url}`;
}

async function main() {
  for (const { name, current, versions, link, todo } of SOURCES) {
    try {
      const list = await versions();
      // Without the version we use, the list is not what we think it is.
      if (!list.includes(current)) throw new Error(`versie ${current} staat niet in de lijst`);
      const version = newer(list, current);
      if (!version) {
        console.log(`${name}: ${current} is de nieuwste`);
        continue;
      }
      const title = `Nieuwe versie van ${name}: ${version}`;
      const body = `Interop Viewer gaat uit van ${current}. Nieuw: [${version}](${link(version)}).\n\n${todo}`;
      const result = process.env.GITHUB_TOKEN ? ` (${await openIssue(title, body)})` : '';
      console.log(`${name}: ${version} is nieuwer dan ${current}${result}`);
    } catch (e) {
      // The other sources still get their turn; the failed run tells that this one was not checked.
      console.error(`${name}: niet gecontroleerd: ${e.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
