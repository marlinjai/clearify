import { describe, expect, it } from 'vitest';
import mdx from '@mdx-js/rollup';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import remarkMdxFrontmatter from 'remark-mdx-frontmatter';
import { remarkRelativeLinks } from './remark-relative-links.js';
import { remarkHtmlAnchors } from './remark-html-anchors.js';
import { rehypeHeadingIds } from './heading-ids.js';
import { pageRecords } from './search.js';

// The build's own Markdown pipeline (src/node/build.ts), without syntax
// highlighting and diagrams, which do not touch headings.
const plugin: any = mdx({
  remarkPlugins: [remarkRelativeLinks, remarkHtmlAnchors, remarkGfm, remarkFrontmatter, [remarkMdxFrontmatter, { name: 'frontmatter' }]],
  rehypePlugins: [rehypeHeadingIds],
});

async function builtIds(source: string, file: string): Promise<string[]> {
  const out = await plugin.transform(source, file);
  const code = typeof out === 'string' ? out : out.code;
  return [...code.matchAll(/\bid: "([^"]+)"/g)].map((m) => m[1]);
}

/** Every section the index links to has that id on the built page. */
async function expectAnchorsBuilt(source: string, file: string) {
  const ids = await builtIds(source, file);
  const anchors = pageRecords(source, '/p', 'P', file.endsWith('.mdx'))
    .filter((r) => r.kind === 'section')
    .map((r) => r.path.slice('/p#'.length));
  expect(anchors.length).toBeGreaterThan(0);
  for (const a of anchors) expect(ids).toContain(a);
  // and no id is given twice
  expect(new Set(ids).size).toBe(ids.length);
  return { ids, anchors };
}

describe('search anchors match the built page', () => {
  it('in Markdown: repeats, inline code, links, images, footnotes, umlauts', async () => {
    const { anchors } = await expectAnchorsBuilt(
      '---\ntitle: T\n---\n# T\n\n## Setup\n\n## Setup\n\n## The `run()` call\n\n## A [link](https://example.org) here\n\n## ![logo](x.png) Logo\n\n## Notes[^n]\n\n### Größe & Maße\n\n???\n\n## ???\n\n[^n]: A note.\n',
      '/docs/page.md',
    );
    expect(anchors).toEqual(['setup', 'setup-1', 'the-run-call', 'a-link-here', 'logo', 'notes1', 'größe--maße', 'section']);
  });

  it('in MDX: JSX headings with and without ids, headings inside components', async () => {
    const { anchors, ids } = await expectAnchorsBuilt(
      'import { Callout } from "./x";\n\n<h2>Setup</h2>\n\n## Setup\n\n<h2 id="setup-1">Custom</h2>\n\n<Callout>\n\n## Inside\n\n</Callout>\n\n## Setup\n',
      '/docs/page.mdx',
    );
    expect(ids).toEqual(['setup', 'setup-2', 'setup-1', 'inside', 'setup-3']);
    expect(anchors).toEqual(['setup-2', 'inside', 'setup-3']);
  });

  it('in MDX: block separators, footnote order and nested sections match the build', async () => {
    const a = await expectAnchorsBuilt('<h2>Alpha <em>Beta</em></h2>\n\n## Alpha Beta\n', '/docs/a.mdx');
    expect(a.anchors).toEqual(['alpha-beta-1']);
    const b = await expectAnchorsBuilt('[^n]:\n    ## Setup\n\n## Setup\n', '/docs/b.md');
    expect(b.anchors).toEqual(['setup']);
    const c = await expectAnchorsBuilt('[^a]: See [^b].\n\n## Heading[^a]\n\n## Heading[^b]\n\n[^b]: Body.\n', '/docs/c.md');
    expect(c.anchors).toEqual(['heading1', 'heading2']);
    const d = await expectAnchorsBuilt('> ## Refunds\n\n## Refunds\n', '/docs/d.md');
    expect(d.anchors).toEqual(['refunds', 'refunds-1']);
  });

  it('on an overview page, never the template\'s own ids', async () => {
    const { anchors } = await expectAnchorsBuilt(
      '---\ntitle: Shop\nlayout: overview\nsummary: S.\naudience: A.\naccess: X.\nquickstart: ./q.md\nreference: ./api\nfeatures:\n  - title: F\n    href: ./f.md\n---\n## Features\n\n## Get access\n',
      '/docs/index.md',
    );
    expect(anchors).toEqual(['features-1', 'get-access-1']);
  });

  it('an expression-id JSX heading takes no slug from a Markdown heading', async () => {
    const { anchors } = await expectAnchorsBuilt('<h2 id={"custom"}>Hello</h2>\n\n## Hello\n', '/docs/page.mdx');
    expect(anchors).toEqual(['hello']);
  });

  it('a body heading cannot take the footnote footer label', async () => {
    const { anchors } = await expectAnchorsBuilt('# T\n\n## Footnote label\n\nText[^n].\n\n[^n]: A note.\n', '/docs/page.md');
    expect(anchors).toEqual(['footnote-label-1']);
  });

  it('a heading inside a referenced footnote is a section, after the body', async () => {
    const { anchors } = await expectAnchorsBuilt('# T\n\nText[^n].\n\n## Later\n\n[^n]: A note.\n\n    ## Details\n', '/docs/page.md');
    expect(anchors).toEqual(['later', 'details']);
  });
});
