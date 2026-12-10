import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { validateInput } from '@hl7-viewer/hl7v2-validator';
import { EXAMPLES } from './example';

const ref = await preloadAll();

describe('examples', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.id} ${ex.id === 'errors' ? 'shows errors' : 'has no errors'}`, () => {
      const r = validateInput(parseHl7v2(ex.text), ref);
      const all = [...r.input, ...r.messages.flatMap((m) => m.diagnostics)];
      const errors = all.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.path}`);
      if (ex.id === 'errors') expect(errors.length).toBeGreaterThan(5);
      else if (ex.id === 'adtA04')
        expect(errors).toEqual(['HL7-TYPE-006 PID-3[1].5']); // NNNLD: NL extension
      else expect(errors).toEqual([]);
    });
  }
});
