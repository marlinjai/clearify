import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
// @ts-expect-error plain ES module script
import { routesOf, outDirOf, warnings } from './hub-canary.mjs';
// @ts-expect-error plain ES module script
import { needsCanaryNote, hasCanaryNote } from './check-hub-canary-note.mjs';

describe('hub canary', () => {
  it('reads every pre-rendered route of a build', () => {
    const out = mkdtempSync(join(tmpdir(), 'canary-routes-'));
    for (const dir of ['', 'shop', 'shop/api', 'assets']) mkdirSync(join(out, dir), { recursive: true });
    for (const dir of ['', 'shop', 'shop/api']) writeFileSync(join(out, dir, 'index.html'), '');
    writeFileSync(join(out, 'assets', 'app.js'), '');
    expect([...routesOf(out)].sort()).toEqual(['/', '/shop', '/shop/api']);
    rmSync(out, { recursive: true, force: true });
  });

  it('asks for a note only when hub behaviour files change', () => {
    expect(needsCanaryNote(['docs/public/x.md', 'src/theme/Header.tsx'])).toEqual([]);
    expect(needsCanaryNote(['src/core/config.ts'])).toEqual(['src/core/config.ts']);
  });

  it('finds the note line in a description', () => {
    expect(hasCanaryNote('## Proof\n\nHub canary: passed, 212 pages, none dropped')).toBe(true);
    expect(hasCanaryNote('- **Hub canary:** passed')).toBe(true);
    expect(hasCanaryNote('Hub canary:')).toBe(false);
    expect(hasCanaryNote('no note here')).toBe(false);
    expect(hasCanaryNote(undefined)).toBe(false);
    for (const line of ['Hub canary: **passed**', '> Hub canary: passed', '## Hub canary: passed', '1. Hub canary: passed', '* Hub canary: passed']) {
      expect(hasCanaryNote(line), line).toBe(true);
    }
    expect(hasCanaryNote('Hub canary:\npassed')).toBe(false);
  });

  it('finds the output folder a build reports, and only marked warnings', () => {
    expect(outDirOf('...\nBuild complete! Output in site-out/\n', '/hub')).toBe('/hub/site-out');
    expect(() => outDirOf('Build failed', '/hub')).toThrow(/did not say where/);
    expect(warnings('a\n  ⚠ Hub tab "X": left out\nrollup warn chunk size')).toEqual(['⚠ Hub tab "X": left out']);
  });
});

describe('brokenLinksOf', () => {
  it('finds internal links that name no built page or file', async () => {
    const { brokenLinksOf } = await import('./hub-canary.mjs');
    const out = mkdtempSync(join(tmpdir(), 'canary-links-'));
    try {
      const page = (path: string, body: string) => {
        mkdirSync(join(out, path), { recursive: true });
        writeFileSync(join(out, path, 'index.html'), `<html><body>${body}<script>var a='<a href="/in-script">'</script></body></html>`);
      };
      mkdirSync(join(out, 'assets'), { recursive: true });
      writeFileSync(join(out, 'assets', 'a b.png'), '');
      writeFileSync(join(out, 'assets', 'c#.png'), '');
      writeFileSync(join(out, 'assets', "it's.png"), '');
      page('', '<a href="/mail/reference/sdk">sdk</a><img src="/assets/a%20b.png"><img src="/assets/c%23.png"><img src="/assets/it&#x27;s.png"><a href="/assets/../../../etc/passwd">up</a><a href="https://example.com/x">x</a><a href="#top">t</a><a href="mailto:a@example.com">m</a>');
      page('mail/reference/sdk', '<a href="classes/MailApiError.md">generated</a><a href="classes/MailApiError/#members">ok</a><a href="../sdk?x=1&amp;y=2">self</a><a href="/missing">no</a><a href="//cdn.example.com/a.js">cdn</a>');
      page('mail/reference/sdk/classes/MailApiError', '<a href="../../">up</a>');
      writeFileSync(join(out, '404.html'), '<a href="/">home</a><a href="gone">gone</a>');
      expect(brokenLinksOf(out).sort((a: any, b: any) => a.link.localeCompare(b.link))).toEqual([
        { page: '/index.html', link: '/assets/../../../etc/passwd' },
        { page: '/mail/reference/sdk/index.html', link: '/missing' },
        { page: '/mail/reference/sdk/index.html', link: 'classes/MailApiError.md' },
        { page: '/404.html', link: 'gone' },
      ]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
