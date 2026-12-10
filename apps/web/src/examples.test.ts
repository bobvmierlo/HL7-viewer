import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { NL_BASE, validateWithProfiles } from '@hl7-viewer/hl7v2-profiles';
import { EXAMPLES } from './example';

const ref = await preloadAll();

describe('examples (with the default NL profile)', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.id} ${ex.id === 'errors' ? 'shows errors' : 'has no errors'}`, () => {
      const r = validateWithProfiles(parseHl7v2(ex.text), ref, [NL_BASE]);
      const all = [...r.input, ...r.messages.flatMap((m) => m.diagnostics)];
      const errors = all.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.path}`);
      if (ex.id === 'errors') expect(errors.length).toBeGreaterThan(5);
      else expect(errors).toEqual([]);
    });
  }
});
