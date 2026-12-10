import { MESSAGES_3I } from './i3.js';
import { MESSAGES_ITN911 } from './itn911.js';
import { REC32H } from './medrec32h.js';
import type { EdiMessageDef } from './types.js';

export * from './types.js';
export { serviceSegments } from './service.js';

/** Every message definition the viewer knows. */
export const MESSAGE_DEFS: EdiMessageDef[] = [...MESSAGES_3I, ...MESSAGES_ITN911, REC32H];

export interface UnhIdentifier {
  type: string;
  version: string;
  release: string;
  agency: string;
  assoc: string;
}

/**
 * The definition for a message identifier from UNH (S009). 3i messages carry only type and
 * version `1`; UN-family messages are matched on version, release, agency and association code,
 * falling back to the association code alone (senders sometimes vary the version fields).
 */
export function resolveMessageDef(id: UnhIdentifier): EdiMessageDef | undefined {
  const type = id.type.toUpperCase();
  const candidates = MESSAGE_DEFS.filter((d) => d.type === type);
  if (!candidates.length) return undefined;
  if (id.version === '1' && !id.release && !id.agency)
    return candidates.find((d) => d.family === '3i');
  const assoc = id.assoc.toUpperCase();
  const un = candidates.filter((d) => d.unh);
  return (
    un.find(
      (d) =>
        d.unh!.version === id.version &&
        d.unh!.release === id.release &&
        d.unh!.agency === id.agency.toUpperCase() &&
        d.unh!.assoc === assoc,
    ) ?? (assoc ? un.find((d) => d.unh!.assoc === assoc) : undefined)
  );
}
