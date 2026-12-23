/** Notation of the FHIR R4 primitive types (https://hl7.org/fhir/R4/datatypes.html). */
const DATE = '\\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\\d|3[01]))?)?';
const TIME = '([01]\\d|2[0-3]):[0-5]\\d:([0-5]\\d|60)(\\.\\d+)?';
const ZONE = '(Z|[+-]((0\\d|1[0-3]):[0-5]\\d|14:00))';
const FULL_DATE = '\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])';

const PATTERNS: Record<string, RegExp> = {
  boolean: /^(true|false)$/,
  integer: /^-?(0|[1-9]\d*)$/,
  unsignedInt: /^(0|[1-9]\d*)$/,
  positiveInt: /^[1-9]\d*$/,
  decimal: /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/,
  date: new RegExp(`^${DATE}$`),
  dateTime: new RegExp(`^(${DATE}|${FULL_DATE}T${TIME}${ZONE})$`),
  instant: new RegExp(`^${FULL_DATE}T${TIME}${ZONE}$`),
  time: new RegExp(`^${TIME}$`),
  code: /^\S+(\s\S+)*$/,
  id: /^[A-Za-z0-9\-.]{1,64}$/,
  oid: /^urn:oid:[0-2](\.(0|[1-9]\d*))+$/,
  uuid: /^urn:uuid:[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i,
  uri: /^\S+$/,
  url: /^\S+$/,
  canonical: /^\S+$/,
  base64Binary: /^[\sA-Za-z0-9+/=]+$/,
};

const INTEGERS = new Set(['integer', 'unsignedInt', 'positiveInt']);

export function validPrimitive(type: string, value: string): boolean {
  if (value === '') return false;
  if (PATTERNS[type] && !PATTERNS[type].test(value)) return false;
  if (INTEGERS.has(type)) return Number(value) <= 2147483647 && Number(value) >= -2147483648;
  if (type === 'date' || type === 'dateTime' || type === 'instant') {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    // 30 February and the like.
    if (d) return new Date(Date.UTC(y!, m! - 1, d)).getUTCDate() === d;
  }
  return true;
}

/** The JSON type a primitive is written in. */
export const jsonTypeOf = (type: string): 'boolean' | 'number' | 'string' =>
  type === 'boolean' ? 'boolean' : INTEGERS.has(type) || type === 'decimal' ? 'number' : 'string';
