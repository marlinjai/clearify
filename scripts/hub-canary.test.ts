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
