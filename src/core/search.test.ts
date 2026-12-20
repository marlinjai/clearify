import { describe, expect, it } from 'vitest';
import { numbered, operationRecords, operationText, pageRecords, pieces } from './search.js';
import { parseOpenAPISpec } from './openapi-parser.js';

describe('pageRecords', () => {
  it('splits a page at h2 and h3, with the anchors the build gives the headings', () => {
    const raw = '---\ntitle: Orders\ndescription: Everything about orders.\n---\n# Orders\n\nIntro text.\n\n## Create\n\nMake one with `create()`.\n\n```js\nnot indexed\n```\n\n#### Detail\n\nStill under Create.\n\n## Create\n\nAgain.\n\n### Größe & Maße\n\nUmlauts.\n';
    expect(pageRecords(raw, '/shop/orders', 'fallback', false)).toEqual([
      { kind: 'page', path: '/shop/orders', page: 'Orders', heading: '', text: 'Everything about orders. Intro text.' },
      { kind: 'section', path: '/shop/orders#create', page: 'Orders', heading: 'Create', text: 'Make one with create(). Detail Still under Create.' },
      { kind: 'section', path: '/shop/orders#create-1', page: 'Orders', heading: 'Create', text: 'Again.' },
      { kind: 'section', path: '/shop/orders#größe--maße', page: 'Orders', heading: 'Größe & Maße', text: 'Umlauts.' },
    ]);
  });

  it('keeps a # heading that differs from the title as text of the page', () => {
    const [page] = pageRecords('---\ntitle: Long words\n---\n# createExampleShop\n\nText.\n', '/l', 'L', false);
    expect(page.text).toBe('createExampleShop Text.');
  });

  it('reserves explicit MDX ids first and counts headings inside components', () => {
    const raw = 'import X from "./x";\n\n<Tabs>\n\n## Setup\n\n</Tabs>\n\n## Setup\n\nText.\n\n<h2 id="setup-2">Custom</h2>\n\n## Setup\n\nMore.\n';
    const paths = pageRecords(raw, '/p', 'P', true).map((r) => r.path);
    // The nested heading took "setup" and is a section too, the explicit id "setup-2" is skipped.
    expect(paths).toEqual(['/p', '/p#setup', '/p#setup-1', '/p#setup-3']);
  });

  it('links a body heading by the id the page gives it, past the overview anchors', () => {
    const raw = '---\nlayout: overview\ntitle: Example Shop\nsummary: S.\naudience: A.\naccess: Ask.\nquickstart: ./q.md\nreference: ./api\nfeatures:\n  - title: F\n    href: ./f.md\nanchors:\n  access: setup-1\n---\n## Setup\n\nOne.\n\n## Setup\n\nTwo.\n';
    const paths = pageRecords(raw, '/shop', 'x', false).filter((r) => r.kind === 'section').map((r) => r.path);
    // The page reserves setup-1 for the alias, so the second Setup is setup-2 there too.
    expect(paths).toEqual(['/shop#setup', '/shop#setup-2']);
  });

  it('indexes an overview page\'s template text, and falls back to the given title', () => {
    const raw = '---\nlayout: overview\ntitle: Example Shop\nsummary: Orders and carts.\naudience: Developers.\naccess: Ask for a key.\nquickstart: ./q.md\nreference: ./api\nfeatures:\n  - title: Refunds\n    href: ./r.md\n---\n## How it works\n\nBody.\n';
    const [page] = pageRecords(raw, '/shop', 'x', false);
    expect(page.text).toContain('Orders and carts.');
    expect(page.text).toContain('Refunds');
    expect(page.text).toContain('Ask for a key.');
    expect(pageRecords('No frontmatter.\n', '/n', 'Fallback', false)[0].page).toBe('Fallback');
  });

  it('keeps an unparsable MDX page searchable as plain text', () => {
    const [page] = pageRecords('## Broken\n\n<div\n', '/b', 'B', true);
    expect(page.text).toContain('Broken');
  });
});

describe('operationRecords', () => {
  it('links each operation to its card', () => {
    const groups = parseOpenAPISpec({
      paths: { '/orders/{id}': { get: { summary: 'Get an order', operationId: 'getOrder', tags: ['Order items'] } } },
    });
    expect(numbered(operationRecords(groups, '/shop/api', 'Shop API'))).toEqual([
      { id: 0, kind: 'operation', path: '/shop/api#tag/Order%20items/get/orders/id', page: 'Shop API', heading: 'GET /orders/{id}', text: 'Get an order getOrder Order items' },
    ]);
  });
});

describe('long sections', () => {
  it('split into records with the same address, so text past the limit is kept', () => {
    const long = `${'word '.repeat(1200)}needle at the end.`;
    const records = pageRecords(`## Options\n\n${long}\n`, '/c', 'C', false).filter((r) => r.kind === 'section');
    expect(records.length).toBeGreaterThan(1);
    expect(new Set(records.map((r) => r.path))).toEqual(new Set(['/c#options']));
    expect(records.every((r) => r.text.length <= 4000)).toBe(true);
    expect(records.map((r) => r.text).join(' ')).toContain('needle at the end.');
  });

  it('cut between words, and a word longer than the limit is cut inside', () => {
    expect(pieces('a b')).toEqual(['a b']);
    expect(pieces('x'.repeat(4001))).toEqual(['x'.repeat(4000), 'x']);
  });
});

describe('operationText', () => {
  it('keeps an id or tag that is only inside another word', () => {
    expect(operationText('Blacklist addresses', 'list', 'Mail')).toBe('Blacklist addresses list Mail');
  });

  it('adds the id and tag only where the summary does not say them', () => {
    expect(operationText('mailings.list', 'mailings.list', 'mailings')).toBe('mailings.list');
    expect(operationText('Get an order', 'getOrder', 'Orders')).toBe('Get an order getOrder Orders');
    expect(operationText('List orders', undefined, 'Orders')).toBe('List orders');
  });
});
