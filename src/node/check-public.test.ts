import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  fold,
  parseDenyList,
  findDenied,
  redactPath,
  builtRoutes,
  checkPublicOutput,
  publicRoutes,
} from './check-public.js';
import { resolveConfig } from '../core/config.js';
import type { ResolvedSection } from '../types/index.js';

// Every name here is invented. A real client name in a test fixture would be
// the leak this check exists to stop.

describe('fold', () => {
  it('ignores case, diacritics and sharp s', () => {
    expect(fold('ŌRBITAL Straße')).toBe('orbital strasse');
    expect(fold('Zörblax')).toBe('zorblax');
  });
});

describe('parseDenyList', () => {
  it('numbers entries without comments and blank lines, keeps categories', () => {
    const list = parseDenyList('# header\n\nclient:Zorblax\noperator:Jane Quux\nplainterm\nhost:re:\\binternal\\.example\\b\n');
    expect(list.map((e) => [e.index, e.category, e.folded])).toEqual([
      [1, 'client', true],
      [2, 'operator', true],
      [3, 'term', true],
      [4, 'host', false],
    ]);
  });

  it('refuses an invalid regular expression without echoing it', () => {
    expect(() => parseDenyList('host:re:([secretish')).toThrow(/entry #1 \(host\) is not a valid regular expression/);
    try {
      parseDenyList('host:re:([secretish');
    } catch (err) {
      expect((err as Error).message).not.toContain('secretish');
    }
  });
});

describe('findDenied', () => {
  const list = parseDenyList('client:Zörblax\noperator:Quuxstraße 9\nhost:re:\\b10\\.99\\.[0-9]+\\.[0-9]+\\b');

  it('matches a plain term across case, diacritics and sharp s', () => {
    expect(findDenied('we ship for ZORBLAX', list)).toEqual([{ index: 1, category: 'client', line: 1 }]);
    expect(findDenied('line one\nat Quuxstrasse 9, Berlin', list)).toEqual([{ index: 2, category: 'operator', line: 2 }]);
  });

  it('matches a regular expression on the raw text, case-insensitively', () => {
    expect(findDenied('host 10.99.1.2 here', list)).toEqual([{ index: 3, category: 'host', line: 1 }]);
    expect(findDenied('host 10.98.1.2 here', list)).toEqual([]);
  });

  it('finds the same entry on several lines, and keeps no matched text', () => {
    const hits = findDenied('zorblax\nnothing\nZorblax again', list);
    expect(hits.map((h) => h.line)).toEqual([1, 3]);
    expect(JSON.stringify(hits).toLowerCase()).not.toContain('zorblax');
  });
});

describe('redactPath', () => {
  it('replaces only the path segments that match', () => {
    const list = parseDenyList('client:zorblax');
    expect(redactPath('customers/zorblax-shop/index.html', list)).toBe('customers/[blocked]/index.html');
    expect(redactPath('guide/index.html', list)).toBe('guide/index.html');
  });
});

describe('checkPublicOutput on a built folder', () => {
  let out: string;
  const write = (rel: string, body: string | Buffer) => {
    const file = join(out, rel);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, body);
  };

  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'clearify-check-public-'));
    write('index.html', '<h1>Home</h1>');
    write('guide/index.html', '<h1>Guide</h1>');
    write('api/users/index.html', '<h1>API</h1>');
    write('assets/app.js', 'const a = 1;\nconst b = "ok";');
    write('assets/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x7a, 0x6f, 0x72]));
  });

  afterEach(() => rmSync(out, { recursive: true, force: true }));

  it('lists page routes by folder', () => {
    expect(builtRoutes(out).sort()).toEqual(['/', '/api/users', '/guide']);
  });

  it('passes when every page is declared and nothing is blocked', () => {
    const r = checkPublicOutput({
      outDir: out,
      routes: new Set(['/', '/guide']),
      prefixes: ['/api'],
      deny: parseDenyList('client:zorblax'),
    });
    expect(r.strayRoutes).toEqual([]);
    expect(r.deniedHits).toEqual([]);
    expect(r.scannedFiles).toBe(4); // the binary logo is skipped
  });

  it('fails on a page from no public section, and redacts its path', () => {
    write('internal/zorblax-notes/index.html', '<h1>Notes</h1>');
    const r = checkPublicOutput({
      outDir: out,
      routes: new Set(['/', '/guide']),
      prefixes: ['/api'],
      deny: parseDenyList('client:zorblax'),
    });
    expect(r.strayRoutes).toEqual(['/internal/[blocked]']);
  });

  it('fails on a blocked term in any emitted file, including search data and llms-full.txt', () => {
    write('assets/search-index.js', 'x\n{"title":"Zorblax case study"}');
    write('llms-full.txt', 'Intro\n\nWorking with ZÖRBLAX');
    const r = checkPublicOutput({
      outDir: out,
      routes: new Set(['/', '/guide']),
      prefixes: ['/api'],
      deny: parseDenyList('client:zorblax'),
    });
    const flat = r.deniedHits.map((f) => `${f.file}:${f.hits.map((h) => h.line).join(',')}`).sort();
    expect(flat).toEqual(['assets/search-index.js:2', 'llms-full.txt:3']);
  });

  it('reports a blocked term in a file name as a path hit, with the name redacted', () => {
    write('assets/zorblax-logo.svg', '<svg/>');
    const r = checkPublicOutput({ outDir: out, routes: new Set(['/', '/guide']), prefixes: ['/api'], deny: parseDenyList('client:zorblax') });
    expect(r.deniedHits).toEqual([{ file: 'assets/[blocked]', hits: [{ index: 1, category: 'client', line: 0 }] }]);
  });
});

describe('publicRoutes', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'clearify-public-routes-'));
    mkdirSync(join(root, 'docs', 'public'), { recursive: true });
    mkdirSync(join(root, 'docs', 'internal'), { recursive: true });
    writeFileSync(join(root, 'docs', 'public', 'index.md'), '# Home\n');
    writeFileSync(join(root, 'docs', 'public', 'guide.md'), '# Guide\n');
    writeFileSync(join(root, 'docs', 'internal', 'plan.md'), '# Plan\n');
    writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const sections = (r: string): ResolvedSection[] => [
    { id: 'main', label: 'Docs', docsDir: join(r, 'docs', 'public'), basePath: '/', draft: false, sitemap: true, exclude: [] },
    { id: 'internal', label: 'Internal', docsDir: join(r, 'docs', 'internal'), basePath: '/internal', draft: true, sitemap: false, exclude: [] },
  ];

  it('holds the public section pages and no draft section page or unopted root file', () => {
    const config = resolveConfig({ siteUrl: 'https://docs.example.com' }, root);
    const { routes, prefixes } = publicRoutes(config, sections(root), root);
    expect([...routes].sort()).toEqual(['/', '/guide']);
    expect(prefixes).toEqual([]);
  });

  it('holds an opted-in root changelog and the API reference prefix', () => {
    writeFileSync(join(root, 'openapi.json'), '{}');
    const config = resolveConfig(
      { siteUrl: 'https://docs.example.com', includeChangelog: true, openapi: { spec: './openapi.json' } },
      root,
    );
    const { routes, prefixes } = publicRoutes(config, sections(root), root);
    expect([...routes].sort()).toEqual(['/', '/changelog', '/guide']);
    expect(prefixes).toEqual(['/api']);
  });
});
