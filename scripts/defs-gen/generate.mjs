#!/usr/bin/env node
/**
 * Generate compact JSON HL7 v2 definitions for the web viewer from `hl7v2-dictionary`
 * (BSD-3-Clause, see THIRD_PARTY.md). Build-time only: the JSON is committed and bundled.
 *
 * Output per version (packages/hl7v2-defs/data/v<version>.json):
 *   segments   name, description, fields with datatype, optionality, repetition, length, table
 *   datatypes  description and components (which are themselves datatypes → subcomponents)
 *   messages   message structures with nested groups; `events` maps trigger → structure
 *   tables     HL7 tables with code descriptions → shared tables.json (identical in every version)
 *
 * Output is deterministic (sorted keys, no timestamps) so CI can verify it is up to date.
 *
 *   node generate.mjs [--out ../../packages/hl7v2-defs/data] [versions...]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { dictionaries } from 'hl7v2-dictionary';

const require = createRequire(import.meta.url);
const dictVersion = JSON.parse(
  readFileSync(require.resolve('hl7v2-dictionary/package.json'), 'utf8'),
).version;

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args.splice(outIdx, 2)[1] : '../../packages/hl7v2-defs/data';
const versions = args.length ? args : Object.keys(dictionaries);

/** Decode the few XML entities the source still carries (`Mother&apos;s`). */
const text = (s) =>
  (s ?? '')
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const tableId = (n) => (n === undefined || n === null ? undefined : String(n).padStart(4, '0'));

function element(def) {
  const out = { name: text(def.desc), dt: def.type === 'VARIES' ? 'varies' : def.type };
  if (def.opt) out.opt = def.opt;
  const max = def.rep === 'infinite' ? -1 : (def.rep ?? 1);
  if (max !== 1) out.max = max;
  if (def.len) out.len = def.len;
  if (def.confLen) out.confLen = def.confLen;
  const t = tableId(def.table);
  if (t) out.table = t;
  return out;
}

/** Fields keyed by position → dense array (withdrawn positions become null). */
function positional(fields) {
  const entries = Object.entries(fields ?? {}).map(([k, v]) => [Number(k), v]);
  const max = Math.max(0, ...entries.map(([k]) => k));
  const arr = Array.from({ length: max }, () => null);
  for (const [k, v] of entries) arr[k - 1] = element(v);
  return arr;
}

function structure(segments) {
  return Object.entries(segments ?? {})
    .sort(([, a], [, b]) => a.idx - b.idx)
    .map(([key, def]) => {
      const node = { min: def.min ?? 0, max: def.max ?? -1 };
      if (def.segments) {
        node.group = key;
        if (def.choice) node.choice = true;
        node.children = structure(def.segments);
      } else {
        node.seg = def.segment ?? key;
      }
      return node;
    });
}

function generate(version) {
  const d = dictionaries[version];

  const segments = {};
  for (const id of Object.keys(d.segments).sort()) {
    const s = d.segments[id];
    segments[id] = { desc: text(s.desc), fields: positional(s.fields) };
  }

  const datatypes = {};
  for (const id of Object.keys(d.types).sort()) {
    const t = d.types[id];
    datatypes[id] = { desc: text(t.desc) };
    if (t.fields && Object.keys(t.fields).length) datatypes[id].components = positional(t.fields);
  }

  // Several trigger events share one structure object (ADT_A04 is ADT_A01): the first key in
  // sorted order names the structure, the others become event aliases.
  const messages = {};
  const events = {};
  const canonical = new Map();
  for (const key of Object.keys(d.messages).sort()) {
    const m = d.messages[key];
    const known = canonical.get(m);
    if (known) {
      events[key] = known;
      continue;
    }
    canonical.set(m, key);
    messages[key] = { desc: text(m.desc), children: structure(m.segments) };
  }

  return {
    version,
    source: `hl7v2-dictionary ${dictVersion}`,
    segments,
    datatypes,
    messages,
    events,
  };
}

function generateTables(version) {
  const d = dictionaries[version];
  const tables = {};
  for (const n of Object.keys(d.tables).sort((a, b) => Number(a) - Number(b))) {
    const t = d.tables[n];
    const values = {};
    for (const code of Object.keys(t.values ?? {}).sort()) {
      if (code !== '') values[code] = text(t.values[code]);
    }
    tables[tableId(n)] = { desc: text(t.desc), values };
  }
  return tables;
}

/** JSON.stringify with recursively sorted object keys (arrays keep their order). */
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, stable(value[k])]),
    );
  }
  return value;
}

mkdirSync(outDir, { recursive: true });
let total = 0;

// Tables are shared by every version in the source; verify that and write them once.
const tablesJson = JSON.stringify(stable(generateTables(versions[0])));
for (const v of versions) {
  if (JSON.stringify(stable(generateTables(v))) !== tablesJson) {
    throw new Error(`Tables of v${v} differ from v${versions[0]}: per-version tables needed`);
  }
}
writeFileSync(join(outDir, 'tables.json'), tablesJson + '\n');
total += gzipSync(tablesJson, { level: 9 }).length;
console.log(`tables.json: ${Object.keys(JSON.parse(tablesJson)).length} tables`);

for (const v of versions) {
  const data = generate(v);
  const json = JSON.stringify(stable(data)) + '\n';
  writeFileSync(join(outDir, `v${v}.json`), json);
  const gz = gzipSync(json, { level: 9 }).length;
  total += gz;
  console.log(
    `v${v}: ${(json.length / 1024).toFixed(0)} kB, ${(gz / 1024).toFixed(0)} kB gzip, ` +
      `${Object.keys(data.segments).length} segments, ${Object.keys(data.datatypes).length} datatypes, ` +
      `${Object.keys(data.messages).length} structures, ${Object.keys(data.events).length} event aliases`,
  );
}
console.log(`total ${(total / 1024).toFixed(0)} kB gzip`);
