import { preloadAll, type Reference } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { validateInput } from '@hl7-viewer/hl7v2-validator';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BUILT_IN_PROFILES,
  applyProfiles,
  assembleSurname,
  nlPatient,
  IHE_PAM,
  isValidBsn,
  isValidPostcode,
  NL_BASE,
  parseProfile,
  validateWithProfiles,
} from './index.js';

let ref: Reference;
beforeAll(async () => {
  ref = await preloadAll();
});

/** ADT^A04 with consent, after the example in the HL7 NL v2.4 guide (fictitious test patient). */
const A04_ZCO = [
  'MSH|^~\\&|ZIS|Testziekenhuis|||20161103105951||ADT^A04^ADT_A01|CLV1-1650|P|2.4|||AL|NE|NLD|8859/1|NL',
  'EVN|A04|20161103105949|||PERS001|201611031059',
  'PID|1||7137542^^^^PI~123456782^^^NLMINBIZA^NNNLD^^20080917||van Testpatiënt-van het Hek&van&Testpatiënt&van het&Hek^Jeanet^L M G^^^^L^^^^NL4||19600101|F|||Dorpsweg 16&Dorpsweg&16^^Groningen^^9737AA^NL^M||050-1234567^PRN^PH|||M|||||||Assen|N||||||N',
  'PV1||O',
  'ZCO|1|ZH^Huisartsinzage dossier via zorgverlenersportaal^LOCAL|||||||||U^Unknown/undecided^HL70498|201611031059||||Y|N||Y',
  'ZCO|2|NL002^Beschikbaar stellen diagnostische resultaten^HL70496|||||||||A^Active^HL70498||201611031059|201611031059||Y|N||Y',
  'ZCO|3|NL001^Beschikbaar stellen medicatiegegevens^HL70496|||||||||R^Refused^HL70498||201611031059|201611031059||Y|N||Y',
].join('\r');

const codes = (input: string, profiles = [NL_BASE]) =>
  validateWithProfiles(parseHl7v2(input), ref, profiles).messages[0]!.diagnostics.map(
    (d) => `${d.code} ${d.path ?? ''}`,
  );

describe('checks', () => {
  it('BSN 11-test and postcode', () => {
    expect(isValidBsn('123456782')).toBe(true);
    expect(isValidBsn('123456789')).toBe(false);
    expect(isValidBsn('12345678')).toBe(false);
    expect(isValidPostcode('9737AA')).toBe(true);
    expect(isValidPostcode('9737 AA')).toBe(true);
    expect(isValidPostcode('0737AA')).toBe(false);
    expect(isValidPostcode('1234SS')).toBe(false);
  });
});

describe('applyProfiles', () => {
  it('adds Z-segments, table values and placements without changing the base', () => {
    const nl = applyProfiles(ref, [NL_BASE]);
    const v24 = nl.versions.get('2.4')!;
    expect(v24.segments['ZCO']?.fields[10]?.name).toBe('Consent Status');
    expect(nl.tables['0203']?.values['NNNLD']).toMatch(/Burger/);
    expect(nl.tables['0444']?.values['NL4']).toBeDefined();
    const top = v24.messages['ADT_A01']!.children.map((c) => c.seg ?? c.group);
    expect(top.slice(0, 7)).toEqual(['MSH', 'EVN', 'PID', 'PD1', 'ROL', 'ZCO', 'NK1']);
    expect(top.slice(7, 12)).toEqual(['PV1', 'PV2', 'ZDB', 'ROL', 'ZCO']);
    // The base is untouched and the result is cached.
    expect(ref.versions.get('2.4')!.segments['ZCO']).toBeUndefined();
    expect(ref.tables['0203']?.values['NNNLD']).toBeUndefined();
    expect(applyProfiles(ref, [NL_BASE])).toBe(nl);
  });

  it('places ZBE after PV2, or after PV1 when there is no PV2', () => {
    const pam = applyProfiles(ref, [IHE_PAM]).versions.get('2.5.1')!;
    const a01 = pam.messages['ADT_A01']!.children.map((c) => c.seg ?? c.group);
    expect(a01.indexOf('ZBE')).toBe(a01.indexOf('PV2') + 1);
  });
});

describe('NL base profile', () => {
  it('accepts the consent example from the guide', () => {
    const base = validateInput(parseHl7v2(A04_ZCO), ref).messages[0]!.diagnostics;
    // Without the profile: NNNLD is an unknown code, ZCO is not validated.
    expect(base.some((d) => d.code === 'HL7-TYPE-006')).toBe(true);
    expect(codes(A04_ZCO)).toEqual([]);
  });

  it('checks the BSN, its authority and presence', () => {
    expect(codes(A04_ZCO.replace('123456782', '123456789'))).toContain('NL-BSN-001 PID-3[2].1');
    expect(codes(A04_ZCO.replace('NLMINBIZA', 'NLSBV-Z'))).toContain('NL-BSN-002 PID-3[2].4.1');
    expect(codes(A04_ZCO.replace('~123456782^^^NLMINBIZA^NNNLD^^20080917', ''))).toContain(
      'NL-BSN-003 PID-3',
    );
  });

  it('checks postcode, name order, name type and PID-31/32', () => {
    expect(codes(A04_ZCO.replace('9737AA', '9737 AA'))).toContain('NL-ADR-001 PID-11.5');
    expect(
      codes(A04_ZCO.replace('^NL4|', '^NL9|')).some((c) => c.startsWith('HL7-TYPE-006 PID-5.11')),
    ).toBe(true);
    expect(codes(A04_ZCO.replace('^^^^L^^^^NL4', '^^^^N^^^^NL4'))).toContain('NL-NAME-001 PID-5.7');
    expect(codes(A04_ZCO.replace('|Assen|N||||||N', '|Assen|N||||||N|Y'))).toContain(
      'NL-PID-001 PID-32',
    );
  });

  it('checks ZCO fields and conditions', () => {
    const noDate = A04_ZCO.replace('A^Active^HL70498||201611031059', 'A^Active^HL70498||');
    expect(codes(noDate)).toContain('NL-ZCO-001 ZCO[2]-13');
    expect(codes(A04_ZCO.replace('U^Unknown', 'Q^Unknown'))).toContain('HL7-TYPE-006 ZCO-11.1');
    // ZCO in the wrong place.
    const lines = A04_ZCO.split('\r');
    const moved = [lines[0], lines[6], ...lines.slice(1, 6)].join('\r');
    expect(codes(moved).some((c) => c.startsWith('HL7-STRUCT'))).toBe(true);
  });

  it('checks AGB codes of care providers', () => {
    const withGp = A04_ZCO.replace(
      'PV1||O',
      'PV1||O|||||1234^Huisarts^H^^^^^^VEKTIS~01001234^Huisarts^H^^^^^^Vektis^L',
    );
    expect(codes(withGp).filter((c) => c.startsWith('NL-AGB'))).toEqual(['NL-AGB-001 PV1-7[1].1']);
  });

  it('carries localised texts and the profile as source', () => {
    const d = validateWithProfiles(parseHl7v2(A04_ZCO.replace('123456782', '123456789')), ref, [
      NL_BASE,
    ]).messages[0]!.diagnostics.find((x) => x.code === 'NL-BSN-001')!;
    expect(d.source).toBe('nl-base');
    expect(d.text?.['nl']).toContain('11-proef');
    expect(d.start).toBeLessThan(d.end!);
  });
});

describe('NL profile for old versions', () => {
  it('knows ZPI and ZPV in v2.2 ADT messages', () => {
    const msg = [
      'MSH|^~\\&|ZIS|ZKH|LAB|ZKH|19980212||ADT^A01|1|P|2.2',
      'EVN|A01|19980212',
      'PID|1||123||Test^P||19600101|F',
      'ZPI|1|N|Assen',
      'PV1|1|I',
      'ZPV|1|Leraar',
    ].join('\r');
    expect(codes(msg).filter((c) => !c.startsWith('NL-BSN-003'))).toEqual([]);
    expect(codes(msg.replace('ZPI|1|N|Assen', 'ZPI|X'))).toContain('HL7-TYPE-002 ZPI-1');
  });
});

describe('IHE PAM profile', () => {
  it('validates ZBE in place', () => {
    const msg = [
      'MSH|^~\\&|A|B|C|D|20260101||ADT^A02^ADT_A02|1|P|2.5.1',
      'EVN|A02|20260101',
      'PID|1||123^^^ZKH^PI||Test^Patiënt',
      'PV1|1|I|6-SCU^6^2',
      'ZBE|MVT1^ZKH|20260101120000||UPDATE|N',
    ].join('\r');
    expect(codes(msg, [IHE_PAM])).toEqual(['IHE-ZBE-001 ZBE-6']);
  });
});

describe('parseProfile', () => {
  it('accepts a site profile and rejects broken ones', () => {
    const p = parseProfile(
      JSON.stringify({
        id: 'site',
        name: 'Ziekenhuis',
        segments: { ZPV: { desc: 'Eigen', fields: [{ name: 'Kamer', dt: 'ST' }] } },
        rules: [{ id: 'S-1', severity: 'info', field: 'PV1-3', check: 'present', message: 'x' }],
      }),
    );
    expect(p.id).toBe('site');
    expect(() => parseProfile('{')).toThrow(/JSON/);
    expect(() => parseProfile('{"name":"x"}')).toThrow(/id/);
    expect(() => parseProfile('{"id":"a","name":"b","rules":[{"id":"r","severity":"x"}]}')).toThrow(
      /severity/,
    );
    expect(() =>
      parseProfile(
        '{"id":"a","name":"b","rules":[{"id":"r","severity":"info","field":"PID-3","check":"pattern","pattern":"(","message":"m"}]}',
      ),
    ).toThrow(/pattern/);
  });
});

describe('NL display', () => {
  it('assembles name, BSN and address the Dutch way', () => {
    const message = parseHl7v2(A04_ZCO).messages[0]!;
    expect(nlPatient(message)).toEqual({
      name: 'Jeanet van Testpatiënt-van het Hek',
      bsn: { value: '123456782', valid: true, verified: '2008-09-17' },
      birthDate: '1960-01-01',
      address: 'Dorpsweg 16, 9737 AA Groningen',
    });
  });

  it('follows the name assembly order', () => {
    const fn = ['', 'van', 'Dijk', 'de', 'Boer'];
    expect(assembleSurname(fn, 'NL1')).toBe('van Dijk');
    expect(assembleSurname(fn, 'NL2')).toBe('de Boer');
    expect(assembleSurname(fn, 'NL3')).toBe('de Boer-van Dijk');
    expect(assembleSurname(fn, 'NL4')).toBe('van Dijk-de Boer');
    expect(assembleSurname(['Jansen'], '')).toBe('Jansen');
  });
});

describe('parseProfile, hostile input', () => {
  const rule = { id: 'r', severity: 'info', field: 'PID-3', check: 'present', message: 'm' };
  it.each<[string, Record<string, unknown>]>([
    ['name', { name: { nl: {} } }],
    ['description', { description: { nl: 1 } }],
    ['versions', { versions: [{}] }],
    ['sources', { sources: [{ url: 'x' }] }],
    ['placement', { placements: [{}] }],
    ['placement', { placements: [{ segment: 'ZPV', structures: 'x', after: 'PID' }] }],
    ['element', { elements: { 'PID-3': null } }],
    ['table', { tables: { '0001': { values: { M: {} } } } }],
    ['when', { rules: [{ ...rule, when: {} }] }],
    ['if', { rules: [{ ...rule, if: { field: 1, in: [] } }] }],
    ['message', { rules: [{ ...rule, message: { nl: {} } }] }],
    ['pattern', { rules: [{ ...rule, check: 'pattern', pattern: '(a+)+' }] }],
    ['pattern', { rules: [{ ...rule, check: 'pattern', pattern: '(a+){1,50}' }] }],
    ['pattern', { rules: [{ ...rule, check: 'pattern', pattern: '((?:a|b*)c?){2,}' }] }],
  ])('refuses a wrong %s', (_what, part) => {
    expect(() => parseProfile(JSON.stringify({ id: 'x', name: 'x', ...part }))).toThrow();
  });

  it('checks a long pattern quickly', () => {
    const pattern = '\\['.repeat(50_000);
    const start = Date.now();
    parseProfile(
      JSON.stringify({ id: 'x', name: 'x', rules: [{ ...rule, check: 'pattern', pattern }] }),
    );
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('accepts ordinary patterns, and the built-in profiles themselves', () => {
    for (const pattern of [
      '[0-9]{9}',
      '(ab|cd)+',
      '\\(a+\\)+',
      '[(a+)]+',
      'a+(b+)c?',
      '([A-Z]+ ?){1,3}',
    ]) {
      const profile = { id: 'x', name: 'x', rules: [{ ...rule, check: 'pattern', pattern }] };
      expect(() => parseProfile(JSON.stringify(profile)), pattern).not.toThrow();
    }
    for (const p of BUILT_IN_PROFILES) {
      expect(() => parseProfile(JSON.stringify({ ...p, id: 'copy' }))).not.toThrow();
    }
  });
});
