/** Download a pinned source file once; the checksum guarantees the same input every time. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cache = join(tmpdir(), 'interop-viewer-defs');

export async function source(name, url, sha256) {
  const file = join(cache, name);
  const check = (data) => createHash('sha256').update(data).digest('hex') === sha256;
  if (existsSync(file)) {
    const data = readFileSync(file);
    if (check(data)) return data;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (!check(data)) throw new Error(`${url}: the file changed (checksum differs)`);
  mkdirSync(cache, { recursive: true });
  writeFileSync(file, data);
  return data;
}
