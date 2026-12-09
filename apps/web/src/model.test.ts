import { describe, expect, it } from 'vitest';
import { preloadAll } from '@hl7-viewer/hl7v2-defs';
import { parseHl7v2 } from '@hl7-viewer/hl7v2-parser';
import { buildMessageView, findNode } from './model';

const MSG = [
  'MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209101500||ADT^A04|MSG0001|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||999999990^^^NLMINBIZA&2.16.840.1.113883.2.4.6.3&ISO^NNNLD~0123^^^ZKH^PI||Vries&de&Vries^Jan||19800101|F',
  'OBX|1|NM|8302-2^Body height^LN||180|cm',
  'OBX|2|CWE|X^Y||A^Ja^L',
].join('\r');

describe('buildMessageView', async () => {
  const ref = await preloadAll();
  const view = buildMessageView(parseHl7v2(MSG).messages[0]!, ref);

  it('summarises the message', () => {
    expect(view).toMatchObject({
      requestedVersion: '2.5.1',
      exactVersion: true,
      messageType: 'ADT^A04',
      controlId: 'MSG0001',
      sending: 'HIS / ZKH',
    });
    expect(view.structure?.name).toBe('ADT_A01');
    expect(view.eventDesc).toMatch(/Register a patient/);
  });

  it('names segments', () => {
    expect(view.segments.map((s) => [s.path, s.name])).toEqual([
      ['MSH', 'Message Header'],
      ['EVN', 'Event Type'],
      ['PID', 'Patient Identification'],
      ['OBX', 'Observation/Result'],
      ['OBX[2]', 'Observation/Result'],
    ]);
  });

  it('annotates fields, components and subcomponents', () => {
    const s = view.segments;
    expect(findNode(s, 'PID-5')).toMatchObject({ name: 'Patient Name', dt: 'XPN' });
    expect(findNode(s, 'PID-5.1')).toMatchObject({ name: 'Family Name', dt: 'FN' });
    expect(findNode(s, 'PID-5.1.2')).toMatchObject({
      kind: 'subcomponent',
      name: 'Own Surname Prefix',
      value: 'de',
    });
    expect(findNode(s, 'PID-3[1]')).toMatchObject({ kind: 'repetition' });
    expect(findNode(s, 'PID-3[1].4.1')).toMatchObject({ name: 'Namespace ID', value: 'NLMINBIZA' });
    expect(findNode(s, 'PID-3[2].5')).toMatchObject({
      name: 'Identifier Type Code',
      value: 'PI',
      meaning: 'Patient internal identifier',
    });
  });

  it('decodes table values', () => {
    expect(findNode(view.segments, 'PID-8')).toMatchObject({
      name: 'Administrative Sex',
      value: 'F',
      meaning: 'Female',
    });
  });

  it('resolves OBX-5 through OBX-2', () => {
    expect(findNode(view.segments, 'OBX-5')).toMatchObject({ dt: 'NM', value: '180' });
    expect(findNode(view.segments, 'OBX[2]-5')).toMatchObject({ dt: 'CWE' });
    expect(findNode(view.segments, 'OBX[2]-5.2')).toMatchObject({ name: 'Text', value: 'Ja' });
  });

  it('keeps MSH-1 and MSH-2 literal', () => {
    expect(findNode(view.segments, 'MSH-2')).toMatchObject({
      name: 'Encoding Characters',
      value: '^~\\&',
      children: [],
    });
  });

  it('falls back to the nearest version', () => {
    const v = buildMessageView(parseHl7v2(MSG.replace('|2.5.1', '|2.5.2')).messages[0]!, ref);
    expect(v.exactVersion).toBe(false);
    expect(v.defs.version).toBe('2.5.1');
  });
});

describe('navigation helpers', async () => {
  const { ancestorsOf, nodeAt, searchNodes } = await import('./model');
  const ref = await preloadAll();
  const view = buildMessageView(parseHl7v2(MSG).messages[0]!, ref);

  it('finds the deepest node at an offset', () => {
    const pos = MSG.indexOf('&de&') + 1; // inside "de"
    expect(nodeAt(view.segments, pos)?.path).toBe('PID-5.1.2');
    expect(nodeAt(view.segments, 1)?.path).toBe('MSH');
  });

  it('lists ancestors', () => {
    expect(ancestorsOf(view.segments, 'PID-5.1.2')).toEqual(['PID', 'PID-5', 'PID-5.1']);
    expect(ancestorsOf(view.segments, 'PID-3[2].5')).toEqual(['PID', 'PID-3', 'PID-3[2]']);
  });

  it('searches by path and by text', () => {
    expect(searchNodes(view.segments, 'pid-5.1').map((n) => n.path)).toEqual([
      'PID-5.1',
      'PID-5.1.1',
      'PID-5.1.2',
      'PID-5.1.3',
    ]);
    expect(searchNodes(view.segments, 'OBX').map((n) => n.path)).toEqual(['OBX', 'OBX[2]']);
    expect(searchNodes(view.segments, 'OBX[2]').map((n) => n.path)).toEqual(['OBX[2]']);
    expect(searchNodes(view.segments, 'female').map((n) => n.path)).toEqual(['PID-8']);
    expect(searchNodes(view.segments, 'Jan').map((n) => n.path)).toEqual(['PID-5.2']);
    expect(searchNodes(view.segments, 'NLMINBIZA').map((n) => n.path)).toContain('PID-3[1].4.1');
  });
});
