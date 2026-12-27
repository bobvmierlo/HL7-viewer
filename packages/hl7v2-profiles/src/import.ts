import type { Profile } from './types.js';

const CHECKS = new Set(['bsn', 'agb', 'uzovi', 'postcode', 'pattern', 'oneOf', 'present']);
const SEVERITIES = new Set(['error', 'warning', 'info']);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isText = (v: unknown): v is string => typeof v === 'string';
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
const isLocalized = (v: unknown) => isText(v) || (isObject(v) && Object.values(v).every(isText));
const isCount = (v: unknown) => typeof v === 'number' && Number.isInteger(v);
/** `4` or `4.1`. */
const isComponent = (v: unknown) => isText(v) && /^[1-9]\d*(\.[1-9]\d*)?$/.test(v);

type Check = (v: unknown) => boolean;
/** Every property that is present has the right type; what is missing is checked separately. */
function checkTypes(where: string, o: Record<string, unknown>, types: Record<string, Check>) {
  for (const [key, ok] of Object.entries(types)) {
    if (o[key] !== undefined && !ok(o[key])) throw new Error(`${where}: "${key}" is not valid`);
  }
}

const ELEMENT: Record<string, Check> = {
  name: isText,
  dt: isText,
  opt: isText,
  max: isCount,
  len: isCount,
  confLen: isCount,
  table: isText,
};

/**
 * A repeated group that itself holds a repetition, such as `(a+)+`: on some values such an
 * expression takes practically forever, which would freeze the page.
 */
function hasNestedRepeat(pattern: string): boolean {
  /** Whether each open group holds a repetition so far. */
  const open: boolean[] = [];
  const mark = () => {
    if (open.length) open[open.length - 1] = true;
  };
  /** Whether a quantifier without an upper limit starts here: `*`, `+` or `{2,}`. */
  const repeats = (i: number) =>
    pattern[i] === '*' || pattern[i] === '+' || /^\{\d{1,9},\}/.test(pattern.slice(i, i + 12));
  /** Up to a large number is nearly as bad as without a limit: `{1,50}`. */
  const many = (i: number) =>
    Number(/^\{\d{1,9},(\d{1,9})\}/.exec(pattern.slice(i, i + 21))?.[1] ?? 0) > 10;
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') i++;
    else if (inClass) inClass = c !== ']';
    else if (c === '[') inClass = true;
    else if (c === '(') open.push(false);
    else if (c === ')') {
      const inner = open.pop() ?? false;
      const repeated = repeats(i + 1) || many(i + 1);
      if (inner && repeated) return true;
      if (inner || repeated) mark();
    } else if (repeats(i)) mark();
  }
  return false;
}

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
  if (!isLocalized(data['name'])) {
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
  checkTypes('profile', data, { description: isLocalized, versions: isTexts });
  for (const x of (data['sources'] as unknown[]) ?? []) {
    if (!isObject(x) || !isText(x['title'])) throw new Error('every source needs a "title"');
    checkTypes('sources', x, { url: isText });
  }
  for (const [id, e] of Object.entries((data['elements'] as Record<string, unknown>) ?? {})) {
    if (!isObject(e)) throw new Error(`element ${id}: must be an object`);
    checkTypes(`element ${id}`, e, ELEMENT);
  }
  for (const x of (data['placements'] as unknown[]) ?? []) {
    if (!isObject(x)) throw new Error('every placement is an object');
    if (!isText(x['segment'])) throw new Error('every placement needs a "segment"');
    const where = `placement ${x['segment']}`;
    if (!isTexts(x['structures'])) throw new Error(`${where}: "structures" is a list of names`);
    if (!isText(x['after']) && !isTexts(x['after']))
      throw new Error(`${where}: "after" is required`);
    checkTypes(where, x, {
      versions: isTexts,
      group: isText,
      occurrence: isCount,
      min: isCount,
      max: isCount,
    });
  }
  for (const [id, t] of Object.entries((data['tables'] as Record<string, unknown>) ?? {})) {
    if (!isObject(t) || !isObject(t['values']))
      throw new Error(`table ${id}: "values" is required`);
    if (!Object.values(t['values']).every(isText))
      throw new Error(`table ${id}: every value has a text`);
    checkTypes(`table ${id}`, t, { desc: isText, replace: (v) => typeof v === 'boolean' });
  }
  for (const [id, s] of Object.entries((data['segments'] as Record<string, unknown>) ?? {})) {
    if (!/^[A-Z][A-Z0-9]{2}$/.test(id)) throw new Error(`segment ${id}: not a segment ID`);
    if (!isObject(s) || !Array.isArray(s['fields']))
      throw new Error(`segment ${id}: "fields" is required`);
    checkTypes(`segment ${id}`, s, { desc: isText });
    for (const fd of s['fields'] as unknown[]) {
      if (
        fd !== null &&
        (!isObject(fd) || typeof fd['name'] !== 'string' || typeof fd['dt'] !== 'string')
      ) {
        throw new Error(`segment ${id}: every field needs "name" and "dt"`);
      }
      if (fd !== null) checkTypes(`segment ${id}`, fd, ELEMENT);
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
        if (!isText(r['pattern'])) throw new Error();
        new RegExp(r['pattern']);
      } catch {
        throw new Error(`${where}: "pattern" is not a valid regular expression`);
      }
      if (hasNestedRepeat(r['pattern'])) {
        throw new Error(`${where}: "pattern" repeats a repetition, like (a+)+; that can freeze`);
      }
    }
    if (!isLocalized(r['message'])) throw new Error(`${where}: "message" is required`);
    checkTypes(where, r, {
      values: isTexts,
      messageTypes: isTexts,
      component: isComponent,
      repetition: isCount,
    });
    for (const key of ['when', 'if'] as const) {
      const c = r[key];
      if (c === undefined) continue;
      const complete =
        isObject(c) &&
        isTexts(c['in']) &&
        (key === 'when'
          ? isComponent(c['component'])
          : isText(c['field']) && (c['component'] === undefined || isComponent(c['component'])));
      if (!complete) throw new Error(`${where}: "${key}" is not complete`);
    }
  }
  return data as unknown as Profile;
}
