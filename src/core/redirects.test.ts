import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { renderRedirects, writeRedirects } from './redirects.js';
import { resolveConfig } from './config.js';

describe('redirects config', () => {
  const base = { siteUrl: 'https://docs.example.com' };

  it('defaults to none and to status 301', () => {
    expect(resolveConfig(base).redirects).toEqual([]);
    const c = resolveConfig({ ...base, redirects: [{ from: '/roadmap', to: '/' }] });
    expect(c.redirects).toEqual([{ from: '/roadmap', to: '/', status: 301 }]);
  });

  it('accepts splats and absolute URLs, refuses relative or spaced paths and odd statuses', () => {
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/old/*', to: '/new/:splat', status: 302 }] })).not.toThrow();
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/x', to: 'https://example.com/y' }] })).not.toThrow();
    expect(() => resolveConfig({ ...base, redirects: [{ from: 'roadmap', to: '/' }] })).toThrow(/must be a path starting with/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a b', to: '/' }] })).toThrow(/without spaces/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a', to: 'javascript:alert(1)' }] })).toThrow(/http\(s\) URL/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a', to: '//elsewhere.example/x' }] })).toThrow(/http\(s\) URL/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a', to: 'https://' }] })).toThrow(/http\(s\) URL/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '//a', to: '/' }] })).toThrow(/must be a path starting with/);
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a#x', to: '/' }] })).toThrow(/must be a path starting with/);
    // @ts-expect-error a status the hosts do not treat as a redirect
    expect(() => resolveConfig({ ...base, redirects: [{ from: '/a', to: '/', status: 200 }] })).toThrow();
  });
});

describe('writeRedirects', () => {
  let out: string;
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'clearify-redirects-'));
  });
  afterEach(() => rmSync(out, { recursive: true, force: true }));

  it('writes nothing when there are no rules', () => {
    expect(writeRedirects(out, [])).toBe(0);
    expect(existsSync(join(out, '_redirects'))).toBe(false);
  });

  it('writes one line per rule', () => {
    writeRedirects(out, [
      { from: '/roadmap', to: '/', status: 301 },
      { from: '/roadmap/*', to: '/' },
    ]);
    expect(readFileSync(join(out, '_redirects'), 'utf-8')).toBe('/roadmap / 301\n/roadmap/* / 301\n');
  });

  it('refuses what a host would silently ignore', () => {
    expect(() => writeRedirects(out, [{ from: '/a/*', to: '/' }, { from: '/a/b', to: '/c' }])).toThrow(/"\/a\/b" never applies: the earlier "\/a\/\*" matches first/);
    expect(() => writeRedirects(out, [{ from: '/a', to: '/b/:splat' }])).toThrow(/:splat in `to` but has no \*/);
    const many = Array.from({ length: 101 }, (_, i) => ({ from: `/d${i}/*`, to: '/' }));
    expect(() => writeRedirects(out, many)).toThrow(/101 dynamic redirects/);
    expect(() => writeRedirects(out, [{ from: '/' + 'x'.repeat(1000), to: '/' }])).toThrow(/longer than 1000/);
    expect(existsSync(join(out, '_redirects'))).toBe(false);
  });

  it('accepts a specific path before a splat', () => {
    expect(writeRedirects(out, [{ from: '/a/b', to: '/c' }, { from: '/a/*', to: '/' }])).toBe(2);
  });

  it('refuses two rules for the same path', () => {
    expect(() => writeRedirects(out, [{ from: '/a', to: '/b' }, { from: '/a', to: '/c' }])).toThrow(/share `from` "\/a"/);
  });

  it('renders an empty list as an empty string', () => {
    expect(renderRedirects([])).toBe('');
  });
});
