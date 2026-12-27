import type { Message } from '@hl7-viewer/hl7v2-parser';
import { isValidBsn } from './fake.js';
import { findBsns } from './faker.js';

const PERSON_SEGMENTS = new Set(['PID', 'PD1', 'NK1', 'GT1', 'IN1', 'IN2', 'MRG']);

export type PiiKind = 'name' | 'birthdate' | 'bsn' | 'address' | 'phone';

/**
 * Signs that a message contains personal data, for a warning banner. Heuristic: a patient
 * name, birth date, address, phone number or a BSN that passes the 11-proef.
 */
export function detectPersonalData(messages: Message[]): PiiKind[] {
  const found = new Set<PiiKind>();
  const has = (seg: Message['segments'][number], position: number) =>
    (seg.fields.find((f) => f.position === position)?.raw ?? '').replace(/[\^~&]/g, '') !== '';
  for (const m of messages) {
    for (const seg of m.segments) {
      if (seg.id === 'PID' || seg.id === 'NK1' || seg.id === 'GT1') {
        const name = seg.id === 'GT1' ? 3 : seg.id === 'NK1' ? 2 : 5;
        if (has(seg, name)) found.add('name');
        if (seg.id === 'PID' && has(seg, 7)) found.add('birthdate');
        if (has(seg, seg.id === 'PID' ? 11 : seg.id === 'NK1' ? 4 : 5)) found.add('address');
        if (has(seg, seg.id === 'PID' ? 13 : 5)) found.add('phone');
      }
      // Outside the person segments (a Z-segment, free text) a BSN counts when it stands on its own.
      if (seg.id !== 'MSH' && !PERSON_SEGMENTS.has(seg.id)) {
        if (seg.fields.some((f) => !findBsns(f.raw).next().done)) found.add('bsn');
        continue;
      }
      // A 9-digit number passing the 11-proef in an identifier of a person is very likely a BSN.
      if (seg.id === 'MSH') continue;
      for (const f of seg.fields) {
        for (const r of f.repetitions) {
          const id = r.components[0]?.raw ?? '';
          if (isValidBsn(id) && !id.startsWith('9999')) found.add('bsn');
        }
      }
    }
  }
  return [...found];
}
