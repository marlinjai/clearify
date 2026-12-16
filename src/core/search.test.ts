import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSearchIndex } from './search.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'clearify-search-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('buildSearchIndex: overview pages', () => {
  it('indexes the template text, and uses the summary as the description', () => {
    const file = join(dir, 'index.md');
    writeFileSync(
      file,
      '---\ntitle: Example Shop\nlayout: overview\nsummary: Orders and carts.\naudience: Developers.\naccess: Ask for a key.\nquickstart: ./q.md\nreference: ./api\nfeatures:\n  - title: Refunds\n    description: Give money back.\n    href: ./r.md\n---\n\n## Body section\n\nBody text.\n',
    );
    const [entry] = buildSearchIndex([{ filePath: file, routePath: '/shop', frontmatter: { title: 'Example Shop' } as any }]);
    expect(entry.description).toBe('Orders and carts.');
    expect(entry.content).toContain('Refunds: Give money back.');
    expect(entry.content).toContain('Ask for a key.');
    expect(entry.content).toContain('Body text.');
  });
  it('leaves other pages as they were', () => {
    const file = join(dir, 'plain.md');
    writeFileSync(file, '---\ntitle: Plain\nsummary: Not a description.\n---\n\nText.\n');
    const [entry] = buildSearchIndex([{ filePath: file, routePath: '/plain', frontmatter: { title: 'Plain' } as any }]);
    expect(entry.description).toBe('');
    expect(entry.content).toBe('Text.');
  });
});
