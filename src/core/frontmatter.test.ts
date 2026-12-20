import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { readMatter } from './frontmatter.js';
import { scanDocs } from './navigation.js';

const BAD = '---\ntitle: Example Shop\nsummary: A shop at shop.example.com: orders and stock.\n---\n\n# Example Shop\n';

describe('frontmatter YAML cannot read', () => {
  let dir = '';
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

  it('names the file and the line, with the fix', () => {
    expect(() => readMatter(BAD, 'docs/public/index.md')).toThrow(
      /^docs\/public\/index\.md: the frontmatter is not valid YAML \(line 3\): .*Quote a value that contains ": "/,
    );
  });

  it('stops a build with that message, and is read as empty only when tolerant', () => {
    dir = mkdtempSync(join(tmpdir(), 'clearify-fm-'));
    writeFileSync(join(dir, 'index.md'), BAD);
    writeFileSync(join(dir, 'good.md'), '---\ntitle: Good\n---\n# Good\n');
    expect(() => scanDocs(dir)).toThrow(/index\.md: the frontmatter is not valid YAML \(line 3\)/);
    const docs = scanDocs(dir, [], '/', true);
    expect(docs.map((d) => d.frontmatter.title).sort()).toEqual(['Good', 'Index']);
  });
});

describe('reading the same broken text twice', () => {
  it('fails both times (no cached empty result)', () => {
    const text = `${BAD}\n<!-- twice -->\n`;
    expect(() => readMatter(text, 'a.md')).toThrow(/not valid YAML/);
    expect(() => readMatter(text, 'a.md')).toThrow(/not valid YAML/);
  });
});
