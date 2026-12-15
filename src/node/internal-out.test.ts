import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { internalOutDirProblem, realPathOf } from './internal-out.js';
import { resolveConfig } from '../core/config.js';

describe('internalOutDirProblem', () => {
  let root: string;
  const check = (internalOutDir: string, caseInsensitive = false) =>
    internalOutDirProblem({
      userRoot: root,
      publicOutDir: join(root, 'docs-dist'),
      internalOutDir,
      sourceDirs: [join(root, 'docs', 'public'), join(root, 'docs', 'internal')],
      caseInsensitive,
    });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'clearify-internal-out-'));
    mkdirSync(join(root, 'docs', 'public'), { recursive: true });
    mkdirSync(join(root, 'docs', 'internal'), { recursive: true });
    mkdirSync(join(root, 'docs-dist'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('accepts a separate folder, existing or not', () => {
    expect(check(join(root, 'docs-dist-internal'))).toBeNull();
    expect(check(join(root, 'build', 'internal'))).toBeNull();
  });

  it('refuses the public folder, a folder inside it, or one containing it', () => {
    expect(check(join(root, 'docs-dist'))).toMatch(/outDir/);
    expect(check(join(root, 'docs-dist', 'internal'))).toMatch(/outDir/);
    expect(check(join(root, 'docs-dist') + '/')).toMatch(/outDir/);
    expect(check(join(root, 'build'))).toBeNull();
  });

  it('refuses a symbolic link that leads into the public folder', () => {
    symlinkSync(join(root, 'docs-dist'), join(root, 'sneaky'));
    expect(check(join(root, 'sneaky', 'internal'))).toMatch(/outDir/);
  });

  it('refuses another spelling of the public folder on a case-insensitive file system', () => {
    expect(check(join(root, 'Docs-Dist', 'x'), true)).toMatch(/outDir/);
  });

  it('refuses the project folder and the docs sources', () => {
    expect(check(root)).toMatch(/project folder/);
    expect(check(join(root, 'docs'))).toMatch(/docs source folder/);
    expect(check(join(root, 'docs', 'internal', 'out'))).toMatch(/docs source folder/);
  });

  it('resolves the existing part of a path that does not exist yet', () => {
    symlinkSync(join(root, 'docs-dist'), join(root, 'link'));
    expect(realPathOf(join(root, 'link', 'a', 'b'))).toBe(join(realPathOf(join(root, 'docs-dist')), 'a', 'b'));
  });
});

describe('internal config defaults', () => {
  it('defaults outDir and keeps llms files off', () => {
    const c = resolveConfig({ siteUrl: 'https://docs.example.com' });
    expect(c.internal).toEqual({ outDir: './docs-dist-internal', llmsTxt: false });
  });

  it('keeps the options given', () => {
    const c = resolveConfig({ siteUrl: 'https://docs.example.com', internal: { siteUrl: 'https://internal.example.com', llmsTxt: true } });
    expect(c.internal).toEqual({ outDir: './docs-dist-internal', siteUrl: 'https://internal.example.com', llmsTxt: true });
  });
});
