/**
 * Download a pinned source file once; the checksum guarantees the same input every time. With a list
 * of addresses, the first one that exists is used.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, inflateRawSync } from 'node:zlib';

const cache = join(tmpdir(), 'interop-viewer-defs');

export async function source(name, url, sha256) {
  const file = join(cache, name);
  const check = (data) => createHash('sha256').update(data).digest('hex') === sha256;
  if (existsSync(file)) {
    const data = readFileSync(file);
    if (check(data)) return data;
  }
  let res;
  for (const address of [url].flat()) {
    res = await fetch(address);
    if (res.ok) break;
  }
  if (!res.ok) throw new Error(`${res.url}: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (!check(data)) throw new Error(`${res.url}: the file changed (checksum differs)`);
  mkdirSync(cache, { recursive: true });
  writeFileSync(file, data);
  return data;
}

/** The official definitions of FHIR R4. */
export const fhirR4 = () =>
  source(
    'fhir-r4-definitions.json.zip',
    'https://hl7.org/fhir/R4/definitions.json.zip',
    'ecd74b1d57d86869992b4171e490d1a3fcebb8877110756b73f7be0f7159f534',
  );

/** Read one JSON file from a zip, through the central directory. */
export function unzip(zip, name) {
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

/** All JSON files in a FHIR package (.tgz). */
export function untar(tgz) {
  const tar = gunzipSync(tgz);
  const files = [];
  for (let p = 0; p + 512 <= tar.length && tar[p] !== 0;) {
    const name = tar.toString('utf8', p, p + 100).replace(/\0.*$/s, '');
    const size = parseInt(tar.toString('latin1', p + 124, p + 136), 8);
    const type = String.fromCharCode(tar[p + 156]);
    if ((type === '0' || type === '\0') && name.endsWith('.json')) {
      files.push(JSON.parse(tar.toString('utf8', p + 512, p + 512 + size).replace(/^\uFEFF/, '')));
    }
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}
