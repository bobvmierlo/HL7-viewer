#!/usr/bin/env node
/**
 * Generate the rules of the Dutch FHIR profiles (packages/fhir/data/nl-core.json) from the nl-core
 * and zib2020 packages of Nictiz (CC0, see THIRD_PARTY.md). Run after fhir.mjs: only what differs
 * from FHIR R4 itself is kept. Format: `ProfileRule` in packages/fhir/src/defs.ts.
 *
 * Left out: value sets (most hold SNOMED CT, which has its own licence), invariants, and slices
 * that can only be told apart by a value set or by the profile of what they refer to.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fhirR4, source, untar, unzip } from './sources.mjs';
import { VERSIONS } from './versions.mjs';

const VERSION = VERSIONS.nlCore;
const PACKAGES = [
  ['nl-core', '5de0117fbb10dd2168283ec9d3b2c8502391b3074802bf3b46d0d514c863a527'],
  ['zib2020', 'c4fc5561cd592c8dc7760a5674c2c7998334f6197821096155ce357d2e7a0a8a'],
];

const data = new URL('../../packages/fhir/data/', import.meta.url);
const r4 = JSON.parse(readFileSync(new URL('r4.json', data), 'utf8'));

/** Every profile by URL; `own` are those of Nictiz. */
const profiles = new Map();
const own = [];
const zip = await fhirR4();
for (const file of ['extension-definitions.json', 'profiles-types.json']) {
  for (const { resource } of unzip(zip, file).entry) profiles.set(resource.url, resource);
}
for (const [name, sha256] of PACKAGES) {
  const id = `nictiz.fhir.nl.r4.${name}`;
  const url = `https://packages.simplifier.net/${id}/${VERSION}`;
  for (const sd of untar(await source(`${id}-${VERSION}.tgz`, url, sha256))) {
    if (sd.resourceType !== 'StructureDefinition' || sd.derivation !== 'constraint') continue;
    profiles.set(sd.url, sd);
    // The abstract zib profiles are only there to build the nl-core profiles on.
    if (!sd.abstract) own.push(sd.url);
  }
}

/** The snapshot as a tree: children by element name, slices by slice name. */
const trees = new Map();
function treeOf(url) {
  if (trees.has(url)) return trees.get(url);
  const sd = profiles.get(url);
  if (!sd) return undefined;
  const [root, ...elements] = sd.snapshot.element;
  const tree = { e: root, children: {}, slices: {} };
  trees.set(url, tree);
  for (const e of elements) {
    let at = tree;
    const parts = e.id.split('.').slice(1);
    parts.forEach((part, i) => {
      const [name, slice] = part.split(':');
      const last = i === parts.length - 1;
      const step = (map, key, isLast) => {
        if (isLast) map[key] = { e, children: {}, slices: {} };
        else if (!map[key]) throw new Error(`${sd.id}: no parent for ${e.id}`);
        return map[key];
      };
      at = step(at.children, name, last && !slice);
      if (slice) at = step(at.slices, slice, last);
    });
  }
  return tree;
}

const fixedOf = (e) => {
  const key = Object.keys(e).find((k) => /^(fixed|pattern)[A-Z]/.test(k));
  return key && e[key];
};
const profileOf = (e) => (e.type?.length === 1 ? e.type[0].profile?.[0] : undefined);

/** The value a profile fixes at a path below an element, also through the profile of its type. */
function fixedAt(node, path) {
  const fixed = fixedOf(node.e);
  if (path.length === 0) return fixed;
  if (fixed !== undefined) {
    const value = path.reduce((v, p) => v?.[p], fixed);
    if (value !== undefined) return value;
  }
  const child = node.children[path[0]];
  const found = child && fixedAt(child, path.slice(1));
  if (found !== undefined) return found;
  const profile = profileOf(node.e);
  const tree = profile && treeOf(profile);
  return tree && fixedAt(tree, path);
}

let undecided = 0;
/** How to recognise a slice: [path, value], or [path, undefined, types] / [path, undefined, exists]. */
function matcher(slice, slicing) {
  const out = [];
  for (const d of slicing.discriminator ?? []) {
    const path = d.path === '$this' ? [] : d.path.split('.');
    if (d.type === 'type' && !path.length) {
      out.push({ types: slice.e.type.map((t) => t.code) });
    } else if (d.type === 'value' || d.type === 'pattern') {
      const value = path.some((p) => p.includes('(')) ? undefined : fixedAt(slice, path);
      if (value === undefined) return undefined;
      out.push({ ...(path.length ? { path: d.path } : {}), value });
    } else if (d.type === 'exists' && /^\w+$/.test(d.path)) {
      const child = slice.children[d.path]?.e;
      if (child?.max === '0') out.push({ path: d.path, exists: false });
      else if (child?.min > 0) out.push({ path: d.path, exists: true });
      else return undefined;
    } else return undefined;
  }
  return out.length ? out : undefined;
}

const used = new Set();
const typeCount = (base) => {
  const cut = base.lastIndexOf('.');
  return r4.types[base.slice(0, cut)]?.el[base.slice(cut + 1)]?.[2].length;
};

/** What an element adds to the base standard, or undefined when that is nothing. */
function rule(node, slice) {
  const { e } = node;
  const out = {};
  const base = slice ? { min: 0, max: slice.max } : (e.base ?? e);
  if (e.min > base.min) out.min = e.min;
  if (e.max !== '*' && e.max !== base.max) out.max = Number(e.max);
  const types = [...new Set((e.type ?? []).map((t) => t.code))];
  if (!slice && e.base?.path.endsWith('[x]') && types.length < typeCount(e.base.path)) {
    out.types = types;
  }
  const profile = profileOf(e);
  if (profile && profiles.has(profile)) {
    out.profile = profile;
    if (!used.has(profile)) used.add(profile);
  }
  const value = fixedOf(e);
  if (value !== undefined) out.value = value;
  const children = {};
  for (const [name, child] of Object.entries(node.children)) {
    const r = rule(child);
    if (r) children[name] = r;
  }
  if (Object.keys(children).length) out.children = children;
  const slices = {};
  for (const [name, child] of Object.entries(node.slices)) {
    const r = rule(child, e);
    if (!r) continue;
    const match = matcher(child, e.slicing);
    if (!match) {
      undecided++;
      continue;
    }
    // Recognised by this very value, so there is nothing left to check.
    if (match.length === 1 && !match[0].path && match[0].value) delete r.value;
    if (Object.keys(r).length) slices[name] = { match, ...r };
  }
  if (Object.keys(slices).length) out.slices = slices;
  return Object.keys(out).length ? out : undefined;
}

const out = {};
const add = (url) => {
  const { type } = profiles.get(url);
  out[url] = { type, ...rule({ ...treeOf(url), e: { ...treeOf(url).e, min: 0, max: '*' } }) };
};
own.forEach(add);
// Also the profiles these refer to, such as the extensions of FHIR itself.
for (const url of used) if (!out[url]) add(url);

const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
const json = JSON.stringify({ version: VERSION, profiles: sorted });
writeFileSync(new URL('nl-core.json', data), json + '\n');
console.log(
  `nl-core.json: ${Object.keys(out).length} profiles, ${undecided} slices left out, ` +
    `${Math.round(json.length / 1024)} kB (${Math.round(gzipSync(json).length / 1024)} kB gzip)`,
);
