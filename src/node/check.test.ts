import { describe, expect, it } from 'vitest';
import { codeLines, routeInApiReference, maskParagraphs, overviewBodyProblems, unknownTags, withoutCodeSpans } from './check.js';

describe('codeLines', () => {
  it('follows CommonMark fences', () => {
    const lines = ['a', '````md', '```', 'x', '```', '````', 'b', '```js', '```js', 'y', '```', 'c', '~~~', '```', '~~~', 'd', '```not`a fence', 'e'];
    const code = codeLines(lines);
    expect(lines.filter((_, i) => !code[i])).toEqual(['a', 'b', 'c', 'd', '```not`a fence', 'e']);
  });
});

describe('overviewBodyProblems', () => {
  it('accepts a body that starts with a ## section, after imports, comments and definitions', () => {
    expect(overviewBodyProblems('import {\n  A,\n  B,\n} from "./x";\nexport const meta = {\n  a: 1,\n};\n\n{/* a note */}\n\n## Start\n\nText.\n\n### Deep\n', true)).toEqual([]);
    expect(overviewBodyProblems('<!-- note -->\n\n[a]: ./x.md\n\n## Start\n\n```md\n# not a heading\n## Features\n```\n', false)).toEqual([]);
    expect(overviewBodyProblems('', false)).toEqual([]);
  });
  it('flags text before the first section, and a first section below ##', () => {
    expect(overviewBodyProblems('Intro here.\n\n## Start\n', false)).toEqual([
      '"Intro here.": an overview page\'s body starts with a ## section; put it under one, or into summary',
    ]);
    expect(overviewBodyProblems('### Deep\n', false)[0]).toContain('"### Deep": an overview page\'s body starts with a ## section');
  });
  it('flags a title, setext headings included', () => {
    expect(overviewBodyProblems('Title\n=====\n\n## Start\n', false)).toEqual([
      '"# Title": an overview page\'s title comes from its frontmatter; start the body at ##',
    ]);
  });
  it('flags any heading whose id would be the template\'s own', () => {
    expect(overviewBodyProblems('## Start\n\n### Features\n\n## Get access?\n\nFeatures!\n--------\n', false)).toEqual([
      '"### Features" would share an id with the overview\'s own section; name it differently',
      '"## Get access?" would share an id with the overview\'s own section; name it differently',
      '"## Features!" would share an id with the overview\'s own section; name it differently',
    ]);
  });
});

describe('withoutCodeSpans', () => {
  it('blanks a link written as inline code, keeping the line length', () => {
    const line = 'A link (`[Setup](./setup.md)`) becomes [Real](./real.md).';
    const out = withoutCodeSpans(line);
    expect(out).toHaveLength(line.length);
    expect(out).not.toContain('./setup.md');
    expect(out).toContain('[Real](./real.md)');
  });

  it('closes a span only on a run of the same length', () => {
    expect(withoutCodeSpans('``a ` [x](./x.md) ``, then [y](./y.md)')).not.toContain('./x.md');
    expect(withoutCodeSpans('``a ` [x](./x.md) ``, then [y](./y.md)')).toContain('[y](./y.md)');
  });

  it('treats an escaped backtick as text, so the link after it is still checked', () => {
    expect(withoutCodeSpans('\\`[x](./gone.md)\\`')).toContain('[x](./gone.md)');
  });

  it('keeps a backslash inside a span literal, so the span still closes', () => {
    expect(withoutCodeSpans('`a\\` [y](./y.md)')).toContain('[y](./y.md)');
    expect(withoutCodeSpans('`a\\` [y](./y.md)')).not.toContain('a\\');
  });

  it('keeps an unclosed backtick as text, so a link after it is still checked', () => {
    expect(withoutCodeSpans('a stray ` and [z](./z.md)')).toContain('[z](./z.md)');
  });
});

describe('code spans in links and across lines', () => {
  it('keeps backticks inside a link destination', () => {
    expect(withoutCodeSpans('[Real](./`missing`.md)')).toBe('[Real](./`missing`.md)');
  });
  it('still blanks a span inside the link text', () => {
    expect(withoutCodeSpans('[`a`](./x.md)')).toBe('[   ](./x.md)');
  });
  it('pairs a span across the lines of one paragraph', () => {
    const lines = ['`first', 'end` [Real](./missing.md) `second', 'end`'];
    const out = maskParagraphs(lines, lines.map(() => false));
    expect(out[1]).toContain('[Real](./missing.md)');
    expect(out[0].trim()).toBe('');
    expect(out[2].trim()).toBe('');
  });
  it('does not pair spans over a blank line', () => {
    const lines = ['`open', '', 'close` [y](./y.md)'];
    expect(maskParagraphs(lines, [false, false, false])[2]).toContain('[y](./y.md)');
  });
});

describe('overviewBodyProblems: anchors', () => {
  it('fails a body heading that would take one of the anchors', () => {
    expect(overviewBodyProblems('## Getting access\n\nText.\n', false, ['getting-access'])[0]).toContain("would share an id with the overview's own section");
    expect(overviewBodyProblems('## Getting access\n\nText.\n', false)).toEqual([]);
  });

  it('follows numbered ids of repeated headings, and ids written on JSX or HTML headings', () => {
    expect(overviewBodyProblems('## Setup\n\nA.\n\n## Setup\n\nB.\n', false, ['setup-1'])).toHaveLength(1);
    expect(overviewBodyProblems('## Setup\n\nA.\n', false, ['setup-1'])).toEqual([]);
    expect(overviewBodyProblems('## Start\n\n<h3 id="getting-access">Old</h3>\n', true, ['getting-access'])[0]).toContain('<h3 id="getting-access">');
    expect(overviewBodyProblems('## Start\n\n<h3 id="getting-access">Old</h3>\n', false, ['getting-access'])[0]).toContain('<h3 id="getting-access">');
  });
});

describe('routeInApiReference', () => {
  const bases = ['/shop/api-reference'];
  it('accepts the base, its descendants and addresses with a query string', () => {
    expect(routeInApiReference('/shop/api-reference', bases)).toBe(true);
    expect(routeInApiReference('/shop/api-reference/orders', bases)).toBe(true);
    expect(routeInApiReference('/shop/api-reference?view=all', bases)).toBe(true);
  });
  it('rejects addresses that leave the reference, encoded dot segments included', () => {
    expect(routeInApiReference('/shop/api-reference/%2e%2e/missing', bases)).toBe(false);
    expect(routeInApiReference('/shop/api-reference/../missing', bases)).toBe(false);
    expect(routeInApiReference('/shop/api-referencex', bases)).toBe(false);
  });
});

describe('unknownTags', () => {
  it('flags a placeholder like <company> written in prose', () => {
    expect(unknownTags(['"No mailbox for you in <company>"'])).toEqual([{ line: 1, tag: 'company' }]);
    expect(unknownTags(['a', 'Open <foo-bar baz> then </company>.'])).toEqual([
      { line: 2, tag: 'foo-bar' },
      { line: 2, tag: 'company' },
    ]);
  });
  it('passes code spans, fences, frontmatter, comments, autolinks, real elements and components', () => {
    const lines = [
      '---',
      'title: <company>',
      '---',
      'Use `<company>` or ``<a `x` <b2>``.',
      '```md',
      '<company>',
      '```',
      '<!-- <note> -->',
      'See <https://example.com> and <me@example.com>, a<br/>b, <kbd>K</kbd>, <svg><path d="" /></svg>.',
      '<Callout type="info">text</Callout> and 1 < 2 > 0, <>.',
    ];
    expect(unknownTags(lines)).toEqual([]);
  });
  it('flags a tag in a span that is not closed', () => {
    expect(unknownTags(['an `open <company> span'])).toEqual([{ line: 1, tag: 'company' }]);
  });
});
