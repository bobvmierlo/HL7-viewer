import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { NL_BASE, nlPatient, validateWithProfiles } from '@hl7-viewer/hl7v2-profiles';
import { parseEdifact, validateEdifact } from '@hl7-viewer/edifact';
import { loadFhirDefinitions } from '@hl7-viewer/fhir';
import { detectFormat } from '@hl7-viewer/core';
import { buildFhirDoc, buildV3Doc } from './docModel';
import {
  EDI_EXAMPLES,
  EXAMPLES,
  FHIR_EXAMPLES,
  V3_EXAMPLES,
  exampleText,
  translateExample,
} from './example';

const ref = await preloadAll();

describe('examples (with the default NL profile)', () => {
  for (const [ex, lang] of EXAMPLES.flatMap((e) =>
    (['nl', 'en'] as const).map((l) => [e, l] as const),
  )) {
    it(`${ex.id} (${lang}) ${ex.id === 'errors' ? 'shows errors' : 'has no errors'}`, () => {
      const r = validateWithProfiles(parseHl7v2(exampleText(ex, lang)), ref, [NL_BASE]);
      const all = [...r.input, ...r.messages.flatMap((m) => m.diagnostics)];
      const errors = all.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.path}`);
      if (ex.id === 'errors') expect(errors.length).toBeGreaterThan(5);
      else expect(errors).toEqual([]);
    });
  }
});

describe('patient in the summary', () => {
  it('has the full surname and house number, as in the Dutch guide', () => {
    expect(nlPatient(parseHl7v2(EXAMPLES[0]!.text).messages[0]!)).toMatchObject({
      name: 'Jan de Vries',
      address: 'Dorpsstraat 12 A, 1234 AB Ergens',
    });
    for (const ex of EXAMPLES) {
      for (const message of parseHl7v2(ex.text).messages) {
        const address = nlPatient(message)?.address;
        if (address) expect(address, ex.id).toMatch(/^\D+ \d+( [A-Z])?, /);
      }
    }
  });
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

describe('FHIR, CDA and HL7 v3 examples', () => {
  for (const ex of FHIR_EXAMPLES) {
    it(`${ex.id} has no findings`, async () => {
      const format = detectFormat(ex.text);
      expect(format).toMatch(/^fhir-/);
      const defs = await loadFhirDefinitions();
      const doc = buildFhirDoc(ex.text, format === 'fhir-xml' ? 'xml' : 'json', defs);
      expect(doc.title).not.toBe('');
      expect(doc.diagnostics.map((d) => `${d.message} ${d.path}`)).toEqual([]);
    });
  }
  it('an ImagingStudy is known by its description and date', async () => {
    const study = FHIR_EXAMPLES.find((e) => e.id === 'fhirImagingStudy')!;
    const doc = buildFhirDoc(study.text, 'json', await loadFhirDefinitions());
    expect(doc.subtitle).toBe('CT thorax met contrast · 2026-12-10');
  });
  for (const ex of V3_EXAMPLES) {
    it(`${ex.id} has no findings`, () => {
      expect(detectFormat(ex.text)).toBe('hl7v3');
      const doc = buildV3Doc(ex.text, 'nl');
      expect(doc.items.length).toBeGreaterThan(3);
      expect(doc.diagnostics).toEqual([]);
    });
  }
});

describe('English examples', () => {
  for (const ex of [...EXAMPLES, ...EDI_EXAMPLES].filter((e) => e.en)) {
    it(`${ex.id}: every Dutch text is found once or more and replaced`, () => {
      let text = ex.text;
      for (const [nl, en] of ex.en!) {
        expect(text, nl).toContain(nl);
        text = text.replaceAll(nl, en);
      }
      expect(exampleText(ex, 'en')).not.toBe(ex.text);
    });
  }

  it('an unchanged example follows the language, an edited one does not', () => {
    const ex = EXAMPLES.find((e) => e.id === 'oruR01')!;
    const en = exampleText(ex, 'en');
    expect(translateExample(ex.text, 'en')).toBe(en);
    expect(translateExample(en, 'nl')).toBe(ex.text);
    expect(translateExample(ex.text.replaceAll('\r', '\n'), 'en')).toBe(en);
    expect(translateExample(`${ex.text}x`, 'en')).toBeUndefined();
  });
});
