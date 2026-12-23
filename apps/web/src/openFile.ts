import { isDicom, loadDicomDictionary, parseDicom, type DicomResult } from '@hl7-viewer/dicom';

export type OpenedFile =
  | { kind: 'dicom'; name: string; size: number; result: DicomResult }
  | { kind: 'text'; text: string }
  | { kind: 'unsupported' };

/** Text in the encoding the file has: a byte order mark, an XML declaration, UTF-8 or Latin-1. */
export function decodeText(bytes: Uint8Array): string | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  // A zero byte does not occur in text: some other kind of file.
  if (bytes.subarray(0, 100_000).includes(0)) return undefined;
  const latin1 = new TextDecoder('windows-1252');
  const declared = /^\s*<\?xml[^>]*encoding=["']([\w-]+)["']/.exec(
    latin1.decode(bytes.subarray(0, 200)),
  )?.[1];
  if (declared) {
    try {
      return new TextDecoder(declared, { fatal: true }).decode(bytes);
    } catch {
      // Unknown or wrong declaration: find out below.
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return latin1.decode(bytes);
  }
}

/** Read a file in the browser's memory. Nothing is uploaded or stored. */
export async function openFile(file: File): Promise<OpenedFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isDicom(bytes)) {
    const result = await parseDicom(bytes, await loadDicomDictionary());
    return { kind: 'dicom', name: file.name, size: file.size, result };
  }
  const text = decodeText(bytes);
  return text === undefined ? { kind: 'unsupported' } : { kind: 'text', text };
}
