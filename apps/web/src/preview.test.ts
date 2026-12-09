import { describe, expect, it } from 'vitest';
import { summarize } from './preview';

const MSG = [
  'MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209101500||ADT^A04^ADT_A01|MSG0001|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||123456^^^ZKH^PI||de Vries&de&Vries^Jan||19800101|M',
  'PV1|1|O',
  'ZBE|1',
].join('\r');

describe('summarize', () => {
  it('reads version, type and structure from MSH', () => {
    expect(summarize(MSG)).toMatchObject({
      version: '2.5.1',
      messageType: 'ADT^A04',
      structure: 'ADT_A01',
    });
  });

  it('lists segments with field counts (MSH counts MSH-1)', () => {
    const s = summarize(MSG)!;
    expect(s.segments.map((x) => x.id)).toEqual(['MSH', 'EVN', 'PID', 'PV1', 'ZBE']);
    expect(s.segments[0]!.fieldCount).toBe(12);
    expect(s.segments[1]!.fieldCount).toBe(2);
  });

  it('derives the structure when MSH-9.3 is missing and accepts \\n line endings', () => {
    const s = summarize('MSH|^~\\&|A|B|C|D|20261209||ORU^R01|1|P|2.5.1\nOBR|1')!;
    expect(s.structure).toBe('ORU_R01');
    expect(s.segments).toHaveLength(2);
  });

  it('handles MLLP framing and custom separators', () => {
    const s = summarize('\u000bMSH#^~\\&#A#B#C#D#1##ADT^A01#1#P#2.4\u001c\r')!;
    expect(s.version).toBe('2.4');
    expect(s.messageType).toBe('ADT^A01');
  });

  it('returns null without MSH', () => {
    expect(summarize('hello')).toBeNull();
  });
});
