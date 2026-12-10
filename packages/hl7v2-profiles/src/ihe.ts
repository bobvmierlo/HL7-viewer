import type { Profile } from './types.js';

const ADT_WITH_MOVEMENT = [
  'ADT_A01',
  'ADT_A02',
  'ADT_A03',
  'ADT_A05',
  'ADT_A06',
  'ADT_A09',
  'ADT_A12',
  'ADT_A15',
  'ADT_A16',
  'ADT_A21',
  'ADT_A38',
  'ADT_A52',
  'ADT_A54',
];

/**
 * IHE PAM (ITI-31) Historic Movement Management: the ZBE movement segment below PV1/PV2.
 * Used in the Netherlands too, among others by PACS/RIS and EPD integrations.
 */
export const IHE_PAM: Profile = {
  id: 'ihe-pam',
  name: { nl: 'IHE PAM (ZBE-bewegingen)', en: 'IHE PAM (ZBE movements)' },
  description: {
    nl: 'Het ZBE-segment uit IHE ITI-31 (Patient Encounter Management) voor bewegingen.',
    en: 'The ZBE segment from IHE ITI-31 (Patient Encounter Management) for movements.',
  },
  sources: [
    {
      title: 'IHE ITI Technical Framework Vol. 2, 3.31.6.1 ZBE - Movement Action segment',
      url: 'https://profiles.ihe.net/ITI/TF/Volume2/ITI-31.html',
    },
  ],
  versions: ['2.5', '2.5.1', '2.6', '2.7', '2.7.1', '2.8', '2.8.1', '2.8.2', '2.9'],
  tables: {
    ZBE4: {
      desc: 'Movement action',
      values: { INSERT: 'Insert', UPDATE: 'Update', CANCEL: 'Cancel' },
    },
  },
  segments: {
    ZBE: {
      desc: 'Movement action (IHE PAM)',
      fields: [
        { name: 'Movement ID', dt: 'EI', opt: 'R', len: 427, max: -1 },
        { name: 'Start Movement Date/Time', dt: 'TS', opt: 'R', len: 26 },
        { name: 'End Movement Date/Time', dt: 'TS', opt: 'O', len: 26 },
        { name: 'Movement Action', dt: 'ID', opt: 'R', len: 6, table: 'ZBE4' },
        { name: 'Historical Movement Indicator', dt: 'ID', opt: 'R', len: 1, table: '0136' },
        { name: 'Original trigger event code', dt: 'ID', opt: 'C', len: 3, table: '0003' },
        { name: 'Responsible Ward', dt: 'XON', opt: 'O', len: 567 },
        { name: 'Responsible Nursing Ward', dt: 'XON', opt: 'O', len: 567 },
        { name: 'Movement Scope', dt: 'CWE', opt: 'O', len: 3 },
      ],
    },
  },
  placements: [{ segment: 'ZBE', structures: ADT_WITH_MOVEMENT, after: ['PV2', 'PV1'] }],
  rules: [
    {
      id: 'IHE-ZBE-001',
      severity: 'warning',
      field: 'ZBE-6',
      if: { field: 'ZBE-4', in: ['UPDATE', 'CANCEL'] },
      check: 'present',
      message: {
        nl: 'Bij ZBE-4 UPDATE of CANCEL moet ZBE-6 het oorspronkelijke trigger event bevatten.',
        en: 'With ZBE-4 UPDATE or CANCEL, ZBE-6 must hold the original trigger event.',
      },
    },
  ],
};
