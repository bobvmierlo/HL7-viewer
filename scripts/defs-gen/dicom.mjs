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
    `https://dicom.nema.org/medical/dicom/${EDITION}/source/docbook/part06/part06.xml`,
    'fa9f0f8d67eba692dcf95cfeae0a8f4e071beeb7844215a860bc4b9d5dfaad25',
  )
).toString('utf8');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (s) =>
  s
    .replace(/<[^>]+>/g, '')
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
