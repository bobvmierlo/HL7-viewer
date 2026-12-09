export type InputFormat = 'hl7v2' | 'fhir-json' | 'fhir-xml' | 'unknown';

const MLLP_START = '\u000b';

/**
 * Detect the format of pasted text without parsing it fully.
 * Tolerates a BOM, MLLP framing, leading whitespace and log prefixes before `MSH`.
 */
export function detectFormat(input: string): InputFormat {
  const text = input
    .replace(/^\uFEFF/, '')
    .replaceAll(MLLP_START, '')
    .trimStart();
  if (text.length === 0) return 'unknown';

  if (/^(MSH|FHS|BHS)(.)/.test(text)) return 'hl7v2';

  if (text.startsWith('{')) {
    return /"resourceType"\s*:/.test(text.slice(0, 2000)) ? 'fhir-json' : 'unknown';
  }
  if (text.startsWith('<')) {
    return /xmlns\s*=\s*["']http:\/\/hl7\.org\/fhir["']/.test(text.slice(0, 2000))
      ? 'fhir-xml'
      : 'unknown';
  }

  // Log lines often prefix the message with a timestamp or channel name.
  if (/(^|[\r\n]|\s)(MSH|FHS|BHS)\|/.test(text.slice(0, 500))) return 'hl7v2';

  return 'unknown';
}
