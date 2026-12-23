import { isValidBsn, type PiiKind } from '@hl7-viewer/hl7v2-tools';
import type { DicomElement } from './parse.js';

/** Elements that identify the patient, and which kind of personal data they hold. */
const PERSONAL: Record<string, PiiKind | 'id'> = {
  '00100010': 'name',
  '00101001': 'name',
  '00101005': 'name',
  '00101060': 'name',
  '00102297': 'name',
  '00100030': 'birthdate',
  '00100020': 'id',
  '00100022': 'id',
  '00101000': 'id',
  '00101002': 'id',
  '00101040': 'address',
  '00102154': 'phone',
  '00102155': 'phone',
};

export const isPersonal = (el: DicomElement) =>
  Object.hasOwn(PERSONAL, el.tag) && (el.value !== '' || !!el.items?.length);

export function* walk(elements: DicomElement[]): Generator<DicomElement> {
  for (const el of elements) {
    yield el;
    for (const item of el.items ?? []) yield* walk(item);
  }
}

/** Kinds of personal data in the header; text burned into the image cannot be seen here. */
export function detectDicomPersonalData(elements: DicomElement[]): PiiKind[] {
  const found = new Set<PiiKind>();
  for (const el of walk(elements)) {
    const kind = isPersonal(el) ? PERSONAL[el.tag] : undefined;
    if (kind === 'id') {
      if (isValidBsn(el.value) && !el.value.startsWith('9999')) found.add('bsn');
    } else if (kind) found.add(kind);
  }
  return [...found];
}

/** The personal values themselves, name parts apart: to keep them out of feedback. */
export function dicomPersonalValues(elements: DicomElement[]): string[] {
  return [...walk(elements)]
    .filter((el) => isPersonal(el) && !el.items)
    .flatMap((el) => [el.value, ...el.value.split(/[\\^=]/)])
    .filter(Boolean);
}
