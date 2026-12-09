/**
 * Minimal first-look summary of an HL7 v2 message (phase 0).
 * Replaced by the full tolerant parser package in phase 1.
 */
export interface SegmentSummary {
  id: string;
  fieldCount: number;
}

export interface MessageSummary {
  version: string;
  messageType: string;
  /** Message structure from MSH-9.3, or derived as `TYPE_EVENT`. */
  structure: string;
  segments: SegmentSummary[];
}

export function summarize(input: string): MessageSummary | null {
  const text = input
    .replace(/^\uFEFF/, '')
    .replaceAll('\u000b', '')
    .replaceAll('\u001c', '');
  const start = text.search(/(MSH|FHS|BHS)[^A-Za-z0-9\s]/);
  if (start < 0) return null;
  const lines = text
    .slice(start)
    .split(/\r\n|\r|\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  const msh = lines.find((l) => l.startsWith('MSH'));
  if (!msh || msh.length < 4) return null;
  const fieldSep = msh[3]!;
  const componentSep = msh[4] ?? '^';
  const mshParts = msh.split(fieldSep);
  // MSH-1 is the field separator itself, so MSH-n is at index n - 1.
  const msh9 = (mshParts[8] ?? '').split(componentSep);
  const version = (mshParts[11] ?? '').split(componentSep)[0] ?? '';
  const [type = '', event = '', structure = ''] = msh9;

  return {
    version,
    messageType: event ? `${type}^${event}` : type,
    structure: structure || (type && event ? `${type}_${event}` : ''),
    segments: lines.map((l) => {
      const id = l.slice(0, 3);
      const parts = l.split(fieldSep).length - 1;
      return { id, fieldCount: id === 'MSH' ? parts + 1 : parts };
    }),
  };
}
