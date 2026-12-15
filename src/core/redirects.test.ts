import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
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

  it('keeps a _redirects the site already ships and adds the rules after it', () => {
    writeFileSync(join(out, '_redirects'), '/a /b 302');
    writeRedirects(out, [{ from: '/c', to: '/d', status: 308 }]);
    expect(readFileSync(join(out, '_redirects'), 'utf-8')).toBe('/a /b 302\n/c /d 308\n');
  });

  it('refuses two rules for the same path', () => {
    expect(() => writeRedirects(out, [{ from: '/a', to: '/b' }, { from: '/a', to: '/c' }])).toThrow(/share `from` "\/a"/);
  });

  it('renders an empty list as an empty string', () => {
    expect(renderRedirects([])).toBe('');
  });
});
