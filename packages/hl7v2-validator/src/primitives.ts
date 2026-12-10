/** Format checks for HL7 v2 primitive datatypes. Return a message key when the value is invalid. */

const NM = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
const SI = /^\d+$/;
const TZ = '([+-](\\d{4}))?';
const DT = /^(\d{4})(\d{2})?(\d{2})?$/;
const TM = new RegExp(`^(\\d{2})(\\d{2})?(\\d{2}(\\.\\d{1,4})?)?${TZ}$`);
const DTM = new RegExp(
  `^(\\d{4})(\\d{2})?(\\d{2})?(\\d{2})?(\\d{2})?(\\d{2}(\\.\\d{1,4})?)?${TZ}$`,
);

function validDate(y: number, m: number | undefined, d: number | undefined): boolean {
  if (m === undefined) return true;
  if (m < 1 || m > 12) return false;
  if (d === undefined) return true;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d >= 1 && d <= days;
}

function validTime(h?: number, min?: number, sec?: number): boolean {
  return (
    (h === undefined || h <= 23) &&
    (min === undefined || min <= 59) &&
    (sec === undefined || sec < 60)
  );
}

function validOffset(tz: string | undefined): boolean {
  if (!tz) return true;
  const h = Number(tz.slice(0, 2));
  const m = Number(tz.slice(2));
  return h <= 14 && m <= 59;
}

const num = (s: string | undefined) => (s === undefined ? undefined : Number(s));

/** DT: YYYY[MM[DD]]. */
export function isValidDate(v: string): boolean {
  const m = DT.exec(v);
  if (!m) return false;
  // MM only with YYYY, DD only with MM: the regex groups are positional, so "202612" is fine.
  return validDate(Number(m[1]), num(m[2]), num(m[3]));
}

/** TM: HH[MM[SS[.S[S[S[S]]]]]][+/-ZZZZ]. */
export function isValidTime(v: string): boolean {
  const m = TM.exec(v);
  if (!m) return false;
  return validTime(num(m[1]), num(m[2]), num(m[3])) && validOffset(m[6]);
}

/** DTM (and TS.1): YYYY[MM[DD[HH[MM[SS[.S[S[S[S]]]]]]]]][+/-ZZZZ]. */
export function isValidDateTime(v: string): boolean {
  const m = DTM.exec(v);
  if (!m) return false;
  return (
    validDate(Number(m[1]), num(m[2]), num(m[3])) &&
    validTime(num(m[4]), num(m[5]), num(m[6])) &&
    validOffset(m[9])
  );
}

export interface FormatProblem {
  code: string;
  message: string;
}

/**
 * Check a non-empty leaf value against its primitive datatype. `""` (explicit null) is always
 * allowed. Unknown datatypes are not checked.
 */
export function checkPrimitive(dt: string, value: string): FormatProblem | undefined {
  if (value === '""') return undefined;
  switch (dt) {
    case 'NM':
      return NM.test(value) ? undefined : { code: 'HL7-TYPE-001', message: 'invalidNumber' };
    case 'SI':
      return SI.test(value) ? undefined : { code: 'HL7-TYPE-002', message: 'invalidSequence' };
    case 'DT':
      return isValidDate(value) ? undefined : { code: 'HL7-TYPE-003', message: 'invalidDate' };
    case 'DTM':
    case 'TS':
      return isValidDateTime(value)
        ? undefined
        : { code: 'HL7-TYPE-004', message: 'invalidDateTime' };
    case 'TM':
      return isValidTime(value) ? undefined : { code: 'HL7-TYPE-005', message: 'invalidTime' };
  }
  return undefined;
}

/** Primitive types that may not contain component separators. */
export const STRICT_PRIMITIVES = new Set(['NM', 'SI', 'DT', 'DTM', 'TM', 'ID']);
