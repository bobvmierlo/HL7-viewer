#!/usr/bin/env node
/**
 * Generate the DICOM data dictionary (packages/dicom/data/dictionary.json) from DICOM PS3.6
 * (© NEMA, see THIRD_PARTY.md). Build-time only: the JSON is committed and bundled.
 *
 *   tags   GGGGEEEE (x for "any digit") → [VR, VM, name, 1 when retired]
 *   uids   UID → name (transfer syntaxes, SOP classes, …)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { source } from './sources.mjs';
import { VERSIONS } from './versions.mjs';

const EDITION = VERSIONS.dicom;
const xml = (
  await source(
    `dicom-part06-${EDITION}.xml`,
    // The newest edition is only at `current`; its own folder has the files once there is a newer one.
    [EDITION, 'current'].map(
      (folder) => `https://dicom.nema.org/medical/dicom/${folder}/source/docbook/part06/part06.xml`,
    ),
    'd0cad1e17e0ba90c56245cc353854be65139ebc2a27761544077d4c3024b5fb3',
  )
).toString('utf8');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Without tags: of every part after a `<`, only what comes after the `>`. */
const withoutTags = (s) =>
  s
    .split('<')
    .map((part, i) => (i ? part.slice(part.indexOf('>') + 1) : part))
    .join('');
const text = (s) =>
  withoutTags(s)
    .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m)
    .replace(/[\u200b\u00ad]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Rows of a table in the DocBook source, as plain text per cell. */
function rows(id) {
  const start = xml.indexOf(`xml:id="${id}"`);
  if (start < 0) throw new Error(`${id} not found`);
  const body = xml.slice(xml.indexOf('<tbody>', start), xml.indexOf('</tbody>', start));
  return [...body.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((r) =>
    [...r[0].matchAll(/<td\b[^>]*?(?:\/>|>([\s\S]*?)<\/td>)/g)].map((c) => text(c[1] ?? '')),
  );
}

const tags = {};
for (const table of ['table_6-1', 'table_7-1', 'table_8-1', 'table_9-1']) {
  for (const [tag, name, , vr, vm, note] of rows(table)) {
    const m = /^\(([0-9A-Fx]{4}),([0-9A-Fx]{4})\)$/.exec(tag ?? '');
    if (!m || !name) continue;
    const v = /^[A-Z]{2}/.exec(vr)?.[0] ?? '';
    tags[m[1] + m[2]] = [v, vm, name, ...(/^RET/.test(note ?? '') ? [1] : [])];
  }
}
const uids = {};
for (const [uid, name] of rows('table_A-1')) {
  if (/^[\d.]+$/.test(uid)) uids[uid] = name.replace(/ \(Retired\)$/, '');
}

const json = JSON.stringify({ edition: EDITION, tags, uids });
const out = new URL('../../packages/dicom/data/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('dictionary.json', out), json + '\n');
console.log(
  `dictionary.json: ${Object.keys(tags).length} tags, ${Object.keys(uids).length} UIDs, ` +
    `${Math.round(json.length / 1024)} kB (${Math.round(gzipSync(json).length / 1024)} kB gzip)`,
);
