import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { NL_BASE, validateWithProfiles } from '@hl7-viewer/hl7v2-profiles';
import { parseEdifact, validateEdifact } from '@hl7-viewer/edifact';
import { EDI_EXAMPLES, EXAMPLES } from './example';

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

describe('EDIFACT examples', () => {
  for (const ex of EDI_EXAMPLES) {
    it(`${ex.id} has no errors or warnings`, () => {
      const parsed = parseEdifact(ex.text);
      const v = validateEdifact(parsed);
      const all = [...parsed.diagnostics, ...v.diagnostics].filter((d) => d.severity !== 'info');
      expect(all.map((d) => `${d.code} ${d.path}`)).toEqual([]);
    });
  }
});
