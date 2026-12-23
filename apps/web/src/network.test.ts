import { describe, expect, it } from 'vitest';
import { classifyRequest, type ResourceEntry } from './network';

const O = 'https://hl7.example';
const net = (name: string, initiatorType: string, more: Partial<ResourceEntry> = {}) =>
  classifyRequest({ name, initiatorType, transferSize: 300, decodedBodySize: 100, ...more }, O);

describe('classifyRequest', () => {
  it('ignores what never leaves the browser', () => {
    expect(net('blob:https://hl7.example/1234', 'other')).toBeUndefined();
    expect(net('data:image/png;base64,AAA', 'img')).toBeUndefined();
    expect(net('chrome-extension://abc/inject.js', 'script')).toBeUndefined();
    expect(net('moz-extension://abc/x.css', 'link')).toBeUndefined();
    // From the HTTP cache or the service worker.
    expect(net(`${O}/whatever`, 'fetch', { transferSize: 0, decodedBodySize: 50 })).toBeUndefined();
    expect(net('https://elders.example/p', 'img', { deliveryType: 'cache' })).toBeUndefined();
  });

  it("does not count the tool's own files", () => {
    expect(net(`${O}/assets/index-abc.js`, 'script')).toBeUndefined();
    expect(net(`${O}/icon.svg`, 'img')).toBeUndefined();
    expect(net(`${O}/manifest.webmanifest`, 'link')).toBeUndefined();
  });

  it('counts own files sent with a query string or with fetch', () => {
    expect(net(`${O}/icon.svg?probe`, 'img')).toEqual({
      url: `${O}/icon.svg`,
      kind: 'site',
      initiator: 'img',
    });
    expect(net(`${O}/assets/x.js`, 'fetch')?.kind).toBe('site');
    expect(net(`${O}/assets/x.js`, 'beacon')?.kind).toBe('site');
  });

  it('does not count the anonymous visit count, but only at exactly its own address', () => {
    expect(net(`${O}/api/visit/day`, 'fetch')).toBeUndefined();
    expect(net(`${O}/api/visit/month`, 'fetch')).toBeUndefined();
    expect(net(`${O}/api/visit/month/new.computer.nl`, 'fetch')).toBeUndefined();
    expect(net(`${O}/api/visit/day/jansen`, 'fetch')?.kind).toBe('site');
    expect(net(`${O}/api/visit/day?x=1`, 'fetch')?.kind).toBe('site');
    expect(net(`${O}/api/visit/other`, 'fetch')?.kind).toBe('site');
    expect(net('https://elders.example/api/visit/day', 'fetch')?.kind).toBe('other');
  });

  it('does not count feedback the user sends', () => {
    expect(net(`${O}/api/feedback`, 'fetch')).toBeUndefined();
    expect(net(`${O}/api/feedback?x=1`, 'fetch')?.kind).toBe('site');
    expect(net(`${O}/api/feedback/x`, 'fetch')?.kind).toBe('site');
    expect(net('https://elders.example/api/feedback', 'fetch')?.kind).toBe('other');
  });

  it('counts injected requests to this site and requests to other sites', () => {
    // As NordVPN Threat Protection does: a random same-origin path.
    expect(net(`${O}/9uY2NRE0nyaz14E4BBgRllcFvx`, 'fetch')?.kind).toBe('site');
    expect(net(`${O}/I-A2jxG0WYwTojf`, 'script')?.kind).toBe('site');
    // Cross-origin without Timing-Allow-Origin reports zero sizes: still counted.
    expect(
      net('https://elders.example/p', 'img', { transferSize: 0, decodedBodySize: 0 })?.kind,
    ).toBe('other');
  });
});
