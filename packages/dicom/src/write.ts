/** Minimal writer (explicit little endian), for the example file and the tests. */
export type WriteElement = [tag: string, vr: string, value: string | number | WriteElement[][]];

const LONG = new Set(['OB', 'OW', 'SQ', 'UN', 'UT']);

function bytesOf([tag, vr, value]: WriteElement): number[] {
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  const tagBytes = (t: string) => [
    ...u16(parseInt(t.slice(0, 4), 16)),
    ...u16(parseInt(t.slice(4), 16)),
  ];
  let body: number[];
  if (Array.isArray(value)) {
    body = value.flatMap((item) => {
      const content = item.flatMap(bytesOf);
      return [...tagBytes('FFFEE000'), ...u32(content.length), ...content];
    });
  } else if (typeof value === 'number') body = vr === 'US' ? u16(value) : u32(value);
  else {
    body = [...new TextEncoder().encode(value)];
    if (body.length % 2) body.push(vr === 'UI' || vr === 'OB' ? 0 : 32);
  }
  const head = [...tagBytes(tag), vr.charCodeAt(0), vr.charCodeAt(1)];
  return LONG.has(vr)
    ? [...head, 0, 0, ...u32(body.length), ...body]
    : [...head, ...u16(body.length), ...body];
}

export function writeDicom(meta: WriteElement[], elements: WriteElement[]): Uint8Array {
  const group = meta.flatMap(bytesOf);
  return new Uint8Array([
    ...new Array<number>(128).fill(0),
    ...new TextEncoder().encode('DICM'),
    ...bytesOf(['00020000', 'UL', group.length]),
    ...group,
    ...elements.flatMap(bytesOf),
  ]);
}

const CT = '1.2.840.10008.5.1.4.1.1.2';
const INSTANCE = '2.25.114514191981000000001';

/** A small CT object with fictitious data (test BSN) and an empty 8×8 image. */
export function exampleDicom(): Uint8Array {
  return writeDicom(
    [
      ['00020002', 'UI', CT],
      ['00020003', 'UI', INSTANCE],
      ['00020010', 'UI', '1.2.840.10008.1.2.1'],
      ['00020012', 'UI', '2.25.114514191981000000000'],
    ],
    [
      ['00080005', 'CS', 'ISO_IR 192'],
      ['00080008', 'CS', 'ORIGINAL\\PRIMARY\\AXIAL'],
      ['00080016', 'UI', CT],
      ['00080018', 'UI', INSTANCE],
      ['00080020', 'DA', '20261210'],
      ['00080030', 'TM', '101500'],
      ['00080050', 'SH', 'RAD20261210001'],
      ['00080060', 'CS', 'CT'],
      ['00080070', 'LO', 'Voorbeeld Imaging'],
      ['00080080', 'LO', 'Voorbeeldziekenhuis'],
      ['00080090', 'PN', 'Arts^A'],
      ['00081030', 'LO', 'CT thorax met contrast'],
      [
        '00081032',
        'SQ',
        [
          [
            ['00080100', 'SH', 'CTTHC'],
            ['00080102', 'SH', '99LOCAL'],
            ['00080104', 'LO', 'CT thorax met contrast'],
          ],
        ],
      ],
      ['0008103E', 'LO', 'Thorax 1.0 mm'],
      ['00100010', 'PN', 'Vries^Jan^^de'],
      ['00100020', 'LO', '0123456'],
      ['00100030', 'DA', '19800101'],
      ['00100040', 'CS', 'M'],
      [
        '00101002',
        'SQ',
        [
          [
            ['00100020', 'LO', '999999990'],
            ['00100021', 'LO', 'NLMINBIZA'],
          ],
        ],
      ],
      ['00180050', 'DS', '1.0'],
      ['00180060', 'DS', '120'],
      ['0020000D', 'UI', '2.25.114514191981000000002'],
      ['0020000E', 'UI', '2.25.114514191981000000003'],
      ['00200010', 'SH', '1'],
      ['00200011', 'IS', '2'],
      ['00200013', 'IS', '1'],
      ['00280002', 'US', 1],
      ['00280004', 'CS', 'MONOCHROME2'],
      ['00280010', 'US', 8],
      ['00280011', 'US', 8],
      ['00280100', 'US', 8],
      ['00280101', 'US', 8],
      ['00280102', 'US', 7],
      ['00280103', 'US', 0],
      ['7FE00010', 'OB', '\0'.repeat(64)],
    ],
  );
}
