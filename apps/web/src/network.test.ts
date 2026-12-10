import { describe, expect, it } from 'vitest';
import { classifyRequest } from './network';

const O = 'https://hl7.example';

describe('classifyRequest', () => {
  it('ignores local blob: and data: URLs', () => {
    expect(classifyRequest('blob:https://hl7.example/1234', 'other', O)).toBeUndefined();
    expect(classifyRequest('data:image/png;base64,AAA', 'img', O)).toBeUndefined();
  });

  it('tells files of this site, extensions and other sites apart', () => {
    expect(classifyRequest(`${O}/assets/x.js?v=1`, 'script', O)).toEqual({
      url: `${O}/assets/x.js`,
      kind: 'app',
      initiator: 'script',
    });
    expect(classifyRequest('chrome-extension://abc/inject.js', 'script', O)?.kind).toBe(
      'extension',
    );
    expect(classifyRequest('https://elders.example/p', 'img', O)?.kind).toBe('other');
  });
});
