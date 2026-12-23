#!/usr/bin/env node
/**
 * Generate compact FHIR R4 definitions (packages/fhir/data/r4.json) from the official definitions
 * of HL7 (CC0, see THIRD_PARTY.md). Build-time only: the JSON is committed and bundled.
 *
 *   types   per resource, datatype and backbone element: base type and own elements as
 *           [min, max (0 = unbounded), types, short description, code list]
 *   codes   code lists with a required binding: code → display
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { source } from './sources.mjs';

const zip = await source(
  'fhir-r4-definitions.json.zip',
  'https://hl7.org/fhir/R4/definitions.json.zip',
  'ecd74b1d57d86869992b4171e490d1a3fcebb8877110756b73f7be0f7159f534',
);

/** Read one file from the zip, through the central directory. */
function unzip(name) {
  let p = zip.readUInt32LE(zip.lastIndexOf(Buffer.from('PK\x05\x06')) + 16);
  while (zip.readUInt32LE(p) === 0x02014b50) {
    const n = zip.readUInt16LE(p + 28);
    if (zip.toString('utf8', p + 46, p + 46 + n) === name) {
      const at = zip.readUInt32LE(p + 42);
      const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(p + 20));
      return JSON.parse(zip.readUInt16LE(p + 10) ? inflateRawSync(data) : data);
    }
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  throw new Error(`${name} not in the zip`);
}

const resources = (file) => unzip(file).entry.map((e) => e.resource);
const terminology = [...resources('valuesets.json'), ...resources('v3-codesystems.json')];
const byUrl = (type) =>
  new Map(terminology.filter((r) => r.resourceType === type).map((r) => [r.url, r]));
const valueSets = byUrl('ValueSet');
const codeSystems = byUrl('CodeSystem');

/** All codes of a value set, or undefined when it is not a plain list. */
function expand(url) {
  const vs = valueSets.get(url.split('|')[0]);
  if (!vs?.compose || vs.compose.exclude) return undefined;
  const out = {};
  for (const inc of vs.compose.include) {
    if (inc.filter) return undefined;
    if (inc.valueSet) {
      for (const v of inc.valueSet) {
        const nested = expand(v);
        if (!nested) return undefined;
        Object.assign(out, nested);
      }
      continue;
    }
    const cs = codeSystems.get(inc.system);
    const all = {};
    const add = (concepts) => {
      for (const c of concepts ?? []) {
        all[c.code] = c.display ?? c.code;
        add(c.concept);
      }
    };
    if (cs?.content === 'complete') add(cs.concept);
    if (inc.concept) for (const c of inc.concept) out[c.code] = c.display ?? all[c.code] ?? c.code;
    else if (cs?.content === 'complete') Object.assign(out, all);
    else return undefined;
  }
  return out;
}

const types = {};
const codes = {};
const typeName = (t) => {
  const code = t.code.startsWith('http://hl7.org/fhirpath/') ? 'string' : t.code;
  const targets = (t.targetProfile ?? []).map((p) => p.split('/').pop());
  return code === 'Reference' && targets.length && targets[0] !== 'Resource'
    ? `Reference(${targets.join('|')})`
    : code;
};

for (const sd of [...resources('profiles-types.json'), ...resources('profiles-resources.json')]) {
  if (sd.resourceType !== 'StructureDefinition' || sd.kind === 'logical') continue;
  // Age, Count, … are constraints on Quantity: the same elements under another name.
  if (sd.derivation === 'constraint') {
    types[sd.id] = {
      kind: 'type',
      base: sd.type,
      desc: sd.description?.split('\n')[0] ?? '',
      el: {},
    };
    continue;
  }
  const kind = { resource: 'resource', 'primitive-type': 'primitive' }[sd.kind] ?? 'type';
  const [root, ...elements] = sd.snapshot.element;
  types[sd.id] = {
    kind,
    ...(sd.baseDefinition ? { base: sd.baseDefinition.split('/').pop() } : {}),
    ...(sd.abstract ? { abstract: true } : {}),
    desc: root.short,
    el: {},
  };
  for (const e of elements) {
    // Inherited elements (id, extension, text, …) come from the base type.
    if (e.base && !e.base.path.startsWith(`${sd.id}.`)) continue;
    if (kind === 'primitive') continue;
    const cut = e.path.lastIndexOf('.');
    const owner = e.path.slice(0, cut);
    let t = (e.type ?? []).map(typeName);
    if (e.contentReference) t = [e.contentReference.slice(1)];
    if (
      t[0] === 'BackboneElement' ||
      (t[0] === 'Element' && elements.some((x) => x.path.startsWith(`${e.path}.`)))
    ) {
      types[e.path] = { kind: 'type', base: t[0], desc: e.short, el: {} };
      t = [e.path];
    }
    const def = [e.min, e.max === '*' ? 0 : Number(e.max), t, e.short ?? ''];
    if (e.binding?.strength === 'required' && e.binding.valueSet && t.includes('code')) {
      const id = e.binding.valueSet.split('|')[0].split('/').pop();
      codes[id] ??= expand(e.binding.valueSet);
      if (codes[id]) def.push(id);
      else delete codes[id];
    }
    types[owner].el[e.path.slice(cut + 1)] = def;
  }
}

const json = JSON.stringify({ version: '4.0.1', types, codes });
const out = new URL('../../packages/fhir/data/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('r4.json', out), json + '\n');
console.log(
  `r4.json: ${Object.keys(types).length} types, ${Object.keys(codes).length} code lists, ` +
    `${Math.round(json.length / 1024)} kB (${Math.round(gzipSync(json).length / 1024)} kB gzip)`,
);
