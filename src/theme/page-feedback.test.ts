import { describe, expect, it } from 'vitest';
import { sendFeedback } from './PageFeedback.js';
import { feedbackEndpointAllowed, resolveConfig } from '../core/config.js';

describe('sendFeedback', () => {
  const payload = { page: '/shop/quickstart', title: 'Quickstart', helpful: false, comment: 'Step 3 fails.' };

  it('posts the answer as JSON and reports success', async () => {
    const calls: [string, RequestInit][] = [];
    const ok = await sendFeedback('/api/feedback', payload, (async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(null, { status: 204 });
    }) as typeof fetch);
    expect(ok).toBe(true);
    expect(calls[0][0]).toBe('/api/feedback');
    expect(calls[0][1].method).toBe('POST');
    expect((calls[0][1].headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(calls[0][1].body))).toEqual(payload);
  });

  it('reports a refused answer and a network failure as not sent', async () => {
    expect(await sendFeedback('/x', payload, (async () => new Response('no', { status: 500 })) as typeof fetch)).toBe(false);
    expect(await sendFeedback('/x', payload, (async () => { throw new TypeError('offline'); }) as typeof fetch)).toBe(false);
  });
});

describe('feedback config', () => {
  const base = { name: 'Example Docs', generateLlmsTxt: false };
  it('is off unless an endpoint is set', () => {
    expect(resolveConfig(base).feedback).toBeUndefined();
  });
  it('takes an https address or a path on the site', () => {
    expect(resolveConfig({ ...base, feedback: { endpoint: 'https://feedback.example.com/docs' } }).feedback?.endpoint).toBe('https://feedback.example.com/docs');
    expect(resolveConfig({ ...base, feedback: { endpoint: '/api/feedback' } }).feedback?.endpoint).toBe('/api/feedback');
    expect(resolveConfig({ ...base, feedback: { endpoint: 'http://localhost:8787/f' } }).feedback?.endpoint).toBe('http://localhost:8787/f');
  });
  it('refuses plain http, a protocol-relative address and unknown keys', () => {
    expect(() => resolveConfig({ ...base, feedback: { endpoint: 'http://feedback.example.com' } })).toThrow(/https/);
    expect(() => resolveConfig({ ...base, feedback: { endpoint: '//feedback.example.com' } })).toThrow(/https/);
    expect(() => resolveConfig({ ...base, feedback: { endpoint: '/f', secret: 'x' } as any })).toThrow();
  });
  it('refuses a path a browser reads as another site, spaces and credentials', () => {
    for (const endpoint of ['/\\feedback.example.com/x', '/a\\b', 'https://a b', '/a b', 'https://user:pw@feedback.example.com', 'http://localhost.example.com', 'ftp://feedback.example.com']) {
      expect(feedbackEndpointAllowed(endpoint), endpoint).toBe(false);
    }
    for (const endpoint of ['/api/feedback', 'https://feedback.example.com', 'http://127.0.0.1:8787/f']) {
      expect(feedbackEndpointAllowed(endpoint), endpoint).toBe(true);
    }
  });
});
