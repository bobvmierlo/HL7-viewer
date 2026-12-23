export type InputFormat = 'hl7v2' | 'edifact' | 'fhir-json' | 'fhir-xml' | 'hl7v3' | 'unknown';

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

  // UN/EDIFACT: string advice, interchange header or a bare message header.
  if (/^UNA.{6}/s.test(text) || /^UN[BH]\W/.test(text)) return 'edifact';

  if (text.startsWith('{')) {
    // The property may stand anywhere, also after the content.
    return /"resourceType"\s*:/.test(text) ? 'fhir-json' : 'unknown';
  }
  if (text.startsWith('<')) {
    // The first of these namespaces decides; it may be inside a SOAP envelope.
    const ns = /xmlns(?::[\w.-]+)?\s*=\s*["'](?:(http:\/\/hl7\.org\/fhir)|urn:hl7-org:v3)["']/.exec(
      text.slice(0, 50_000),
    );
    return ns ? (ns[1] ? 'fhir-xml' : 'hl7v3') : 'unknown';
  }

  // Log lines often prefix the message with a timestamp or channel name.
  if (/(^|[\r\n]|\s)(MSH|FHS|BHS)\|/.test(text.slice(0, 500))) return 'hl7v2';

  return 'unknown';
}
