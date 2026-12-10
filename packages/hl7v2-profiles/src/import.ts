import type { Profile } from './types.js';

const CHECKS = new Set(['bsn', 'agb', 'uzovi', 'postcode', 'pattern', 'oneOf', 'present']);
const SEVERITIES = new Set(['error', 'warning', 'info']);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Read a profile from JSON text (an own site profile). Throws an Error with a readable reason
 * when the structure is wrong; never evaluates anything from the file.
 */
export function parseProfile(text: string): Profile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('not valid JSON');
  }
  if (!isObject(data)) throw new Error('a profile is a JSON object');
  if (typeof data['id'] !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(data['id'])) {
    throw new Error('"id" is required: letters, digits, . _ -');
  }
  if (typeof data['name'] !== 'string' && !isObject(data['name'])) {
    throw new Error('"name" is required');
  }
  for (const key of ['tables', 'segments', 'elements'] as const) {
    if (data[key] !== undefined && !isObject(data[key]))
      throw new Error(`"${key}" must be an object`);
  }
  for (const key of ['placements', 'rules', 'versions', 'sources'] as const) {
    if (data[key] !== undefined && !Array.isArray(data[key]))
      throw new Error(`"${key}" must be a list`);
  }
  for (const [id, t] of Object.entries((data['tables'] as Record<string, unknown>) ?? {})) {
    if (!isObject(t) || !isObject(t['values']))
      throw new Error(`table ${id}: "values" is required`);
  }
  for (const [id, s] of Object.entries((data['segments'] as Record<string, unknown>) ?? {})) {
    if (!/^[A-Z][A-Z0-9]{2}$/.test(id)) throw new Error(`segment ${id}: not a segment ID`);
    if (!isObject(s) || !Array.isArray(s['fields']))
      throw new Error(`segment ${id}: "fields" is required`);
    for (const fd of s['fields'] as unknown[]) {
      if (
        fd !== null &&
        (!isObject(fd) || typeof fd['name'] !== 'string' || typeof fd['dt'] !== 'string')
      ) {
        throw new Error(`segment ${id}: every field needs "name" and "dt"`);
      }
    }
  }
  for (const r of (data['rules'] as unknown[]) ?? []) {
    if (!isObject(r)) throw new Error('every rule is an object');
    const where = typeof r['id'] === 'string' ? `rule ${r['id']}` : 'a rule';
    if (typeof r['id'] !== 'string') throw new Error('every rule needs an "id"');
    if (!SEVERITIES.has(r['severity'] as string))
      throw new Error(`${where}: "severity" is error, warning or info`);
    if (typeof r['field'] !== 'string' || !/^[A-Z][A-Z0-9]{2}-\d+$/.test(r['field'])) {
      throw new Error(`${where}: "field" looks like PID-3`);
    }
    if (!CHECKS.has(r['check'] as string)) throw new Error(`${where}: unknown "check"`);
    if (r['check'] === 'pattern') {
      try {
        new RegExp(String(r['pattern']));
      } catch {
        throw new Error(`${where}: "pattern" is not a valid regular expression`);
      }
    }
    if (typeof r['message'] !== 'string' && !isObject(r['message'])) {
      throw new Error(`${where}: "message" is required`);
    }
  }
  return data as unknown as Profile;
}
