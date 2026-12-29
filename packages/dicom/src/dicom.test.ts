import { beforeAll, describe, expect, it } from 'vitest';
import {
  detectDicomPersonalData,
  dicomPersonalValues,
  exampleDicom,
  isDicom,
  loadDicomDictionary,
  lookupTag,
  parseDicom,
  walk,
  writeDicom,
  type DicomDictionary,
  type WriteElement,
} from './index.js';

let dict: DicomDictionary;
beforeAll(async () => {
  dict = await loadDicomDictionary();
});

const IDS: WriteElement[] = [
  ['00080016', 'UI', '1.2.3'],
  ['00080018', 'UI', '1.2.4'],
  ['0020000D', 'UI', '1.2.5'],
  ['0020000E', 'UI', '1.2.6'],
];
const META: WriteElement[] = [['00020010', 'UI', '1.2.840.10008.1.2.1']];
const file = (...extra: WriteElement[]) => writeDicom(META, [...IDS, ...extra]);
const codes = async (bytes: Uint8Array) =>
  (await parseDicom(bytes, dict)).diagnostics.map((d) => `${d.code} ${d.path ?? ''}`.trim());

describe('parseDicom', () => {
  it('reads the example: names, values, sequences and pixel data', async () => {
    const r = await parseDicom(exampleDicom(), dict);
    expect(r.diagnostics).toEqual([]);
    const get = (path: string) => [...walk(r.elements)].find((e) => e.path === path)!;
    expect(get('(0010,0010)')).toMatchObject({
      name: "Patient's Name",
      vr: 'PN',
      value: 'Vries^Jan^^de',
    });
    expect(get('(0028,0010)').value).toBe('8');
    expect(get('(0008,1032)[1].(0008,0100)').value).toBe('CTTHC');
    expect(get('(7FE0,0010)')).toMatchObject({ binary: true, length: 64, value: '' });
  });

  it('recognises files with and without a header', () => {
    expect(isDicom(exampleDicom())).toBe(true);
    expect(isDicom(exampleDicom().subarray(132))).toBe(true);
    expect(isDicom(new TextEncoder().encode('MSH|^~\\&|HIS|ZIEKENHUIS'))).toBe(false);
    expect(isDicom(new Uint8Array())).toBe(false);
  });

  it('never throws on a damaged file, wherever it is cut off', async () => {
    const bytes = exampleDicom();
    for (let n = 0; n < bytes.length; n++) {
      const r = await parseDicom(bytes.slice(0, n), dict);
      expect(Array.isArray(r.elements)).toBe(true);
    }
    expect(await codes(bytes.slice(0, bytes.length - 10))).toEqual(['DICOM-001 (7FE0,0010)']);
  });

  it('checks values and identifiers', async () => {
    expect(await codes(file())).toEqual([]);
    expect(await codes(writeDicom(META, IDS.slice(0, 3)))).toEqual(['DICOM-009']);
    expect(await codes(file(['00100030', 'DA', '19800230']))).toEqual(['DICOM-004 (0010,0030)']);
    expect(await codes(file(['00080050', 'SH', 'x'.repeat(17)]))).toEqual([
      'DICOM-004 (0008,0050)',
    ]);
    expect(await codes(file(['00100010', 'LO', 'x']))).toEqual(['DICOM-005 (0010,0010)']);
  });

  it('reads text in the character set of the file', async () => {
    const r = await parseDicom(
      file(['00080005', 'CS', 'ISO_IR 192'], ['00100010', 'PN', 'Müller^Zoë']),
      dict,
    );
    expect(r.elements.at(-1)!.value).toBe('Müller^Zoë');
  });

  it('reads compressed data, also with something after it', async () => {
    const deflate = async (raw: Uint8Array<ArrayBuffer>) => {
      const packed = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(packed).arrayBuffer());
    };
    const meta = writeDicom([['00020010', 'UI', '1.2.840.10008.1.2.1.99']], []);
    const data = await deflate(new Uint8Array(writeDicom([], IDS).subarray(144)));
    for (const extra of [0, 1, 8]) {
      const bytes = new Uint8Array([...meta, ...data, ...new Array<number>(extra).fill(0)]);
      const r = await parseDicom(bytes, dict);
      expect(r.diagnostics).toEqual([]);
      expect(r.elements.at(-1)!.value).toBe('1.2.6');
    }
    const cut = await parseDicom(new Uint8Array([...meta, ...data.subarray(0, 20)]), dict);
    expect(cut.diagnostics.map((d) => d.message)).toContain('dicom.inflate');
  });

  it('names overlays and private elements', async () => {
    expect(lookupTag(dict, '60020010')!.name).toBe('Overlay Rows');
    const r = await parseDicom(
      file(['00090010', 'LO', 'ACME'], ['00091001', 'LO', 'x'], ['00091101', 'LO', 'y']),
      dict,
    );
    expect(r.elements.slice(-3).map((e) => [e.name, e.creator])).toEqual([
      ['Private Creator', undefined],
      ['', 'ACME'],
      ['', undefined],
    ]);
  });
});

describe('personal data', () => {
  it('is recognised in the header', async () => {
    const r = await parseDicom(exampleDicom(), dict);
    // The example has a test BSN, which does not count.
    expect(detectDicomPersonalData(r.elements)).toEqual(['name', 'birthdate']);
    expect(dicomPersonalValues(r.elements)).toEqual(
      expect.arrayContaining(['Vries', 'Jan', '0123456', '999999990', '19800101']),
    );
  });
});

describe('limits', () => {
  it('stops unpacking a file that becomes far too large', { timeout: 30_000 }, async () => {
    const zeros = new Uint8Array(16 * 1024 * 1024);
    let left = 20; // 320 MB
    const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull(c) {
        if (left-- > 0) c.enqueue(zeros);
        else c.close();
      },
    });
    const packed = new Uint8Array(
      await new Response(source.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(),
    );
    const meta = writeDicom([['00020010', 'UI', '1.2.840.10008.1.2.1.99']], []);
    const r = await parseDicom(new Uint8Array([...meta, ...packed]), dict);
    expect(r.diagnostics.map((d) => d.message)).toContain('dicom.tooLarge');
  });
});

describe('very long values', () => {
  it('do not take long, and lose only the padding at the end', async () => {
    const start = performance.now();
    const digits = Array.from({ length: 20 }, (_, i): WriteElement => [
      `0009${(0x1001 + i).toString(16)}`,
      'DS',
      '1'.repeat(19_000) + 'x',
    ]);
    const spaces: WriteElement = ['00104000', 'LT', 'a' + ' '.repeat(19_000) + 'b  '];
    const r = await parseDicom(file(...digits, spaces), dict);
    expect(performance.now() - start).toBeLessThan(2000);
    const value = r.elements.find((e) => e.path === '(0010,4000)')!.value;
    expect(value).toBe('a' + ' '.repeat(19_000) + 'b');
  });
});
