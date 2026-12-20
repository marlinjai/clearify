import { describe, expect, it } from 'vitest';
import { inlineParts, overviewAddresses, overviewAnchors, overviewMarkdown, overviewOf, overviewProblems } from './overview.js';

const good = {
  layout: 'overview',
  title: 'Example Shop',
  summary: 'Orders and carts for an online shop.',
  audience: 'Developers who add a shop to their site.',
  access: 'Install the package.\n\nThen ask for a key.',
  quickstart: './quickstart.md',
  reference: 'module:shop/api',
  features: [
    { title: 'Orders', description: 'List and filter orders.', href: './orders.md' },
    { title: 'Carts', href: './quickstart.md' },
  ],
};

describe('overviewProblems', () => {
  it('accepts a complete overview', () => {
    expect(overviewProblems(good)).toEqual([]);
  });
  it('names every missing or wrong field', () => {
    expect(overviewProblems({ layout: 'overview', summary: '  ', features: [{ title: 'x' }, 'y', { title: 'z', href: 'h', description: 3 }] })).toEqual([
      'title: required on an overview page (a non-empty text)',
      'summary: required on an overview page (a non-empty text)',
      'audience: required on an overview page (a non-empty text)',
      'access: required on an overview page (a non-empty text)',
      'quickstart: required on an overview page (a non-empty text)',
      'reference: required on an overview page (a non-empty text)',
      'features[0].href: required (the page that explains it)',
      'features[1]: must be { title, description, href }',
      'features[2].description: must be a text',
    ]);
    expect(overviewProblems({ ...good, features: [] })).toEqual(['features: required on an overview page (a list of { title, description, href })']);
  });
});

describe('overviewOf', () => {
  it('reads a complete overview, trimmed', () => {
    expect(overviewOf({ ...good, summary: ' Orders. ' })).toMatchObject({ summary: 'Orders.', features: [{ title: 'Orders', description: 'List and filter orders.' }, { title: 'Carts', href: './quickstart.md' }] });
    expect(overviewOf(good)!.features[1]).not.toHaveProperty('description');
  });
  it('is undefined for another layout or an incomplete overview', () => {
    expect(overviewOf({ ...good, layout: undefined })).toBeUndefined();
    expect(overviewOf({ ...good, access: '' })).toBeUndefined();
    expect(overviewOf(undefined)).toBeUndefined();
  });
});

describe('overviewAddresses', () => {
  it('lists each address once, only for an overview', () => {
    expect(overviewAddresses(good)).toEqual(['./quickstart.md', 'module:shop/api', './orders.md']);
    expect(overviewAddresses({ ...good, layout: 'other' })).toEqual([]);
  });
});

describe('overviewMarkdown', () => {
  it('writes the template as Markdown, with written addresses', () => {
    expect(overviewMarkdown(good)).toBe(
      'Orders and carts for an online shop.\n\nFor: Developers who add a shop to their site.\n\n' +
        'Start with the [Quickstart](./quickstart.md), or read the [Reference](module:shop/api).\n\n' +
        '## Features\n\n- [Orders](./orders.md): List and filter orders.\n- [Carts](./quickstart.md)\n\n' +
        '## Get access\n\nInstall the package.\n\nThen ask for a key.',
    );
    expect(overviewMarkdown({ ...good, layout: undefined })).toBeUndefined();
  });
});

describe('inlineParts', () => {
  it('splits an access paragraph into text, links and code', () => {
    expect(inlineParts('Sign in at [the dashboard](https://app.example.com), then run `npm install x`.')).toEqual([
      { kind: 'text', value: 'Sign in at ' },
      { kind: 'link', text: 'the dashboard', href: 'https://app.example.com' },
      { kind: 'text', value: ', then run ' },
      { kind: 'code', value: 'npm install x' },
      { kind: 'text', value: '.' },
    ]);
  });

  it('leaves an image, a link with parentheses in its address and backticks in link text as they are', () => {
    expect(inlineParts('![logo](./logo.png)')).toEqual([{ kind: 'text', value: '![logo](./logo.png)' }]);
    expect(inlineParts('[x](https://example.org/a_(b))')).toEqual([{ kind: 'text', value: '[x](https://example.org/a_(b))' }]);
    expect(inlineParts('[`npm` guide](./npm.md)')).toEqual([{ kind: 'link', text: '`npm` guide', href: './npm.md' }]);
    expect(inlineParts('`[not](./a-link.md)`')).toEqual([{ kind: 'code', value: '[not](./a-link.md)' }]);
    expect(overviewAddresses({ ...good, access: '![logo](./logo.png)' })).not.toContain('./logo.png');
  });

  it('keeps anything else as written text', () => {
    expect(inlineParts('**Bold** and [no link] and (no link)')).toEqual([{ kind: 'text', value: '**Bold** and [no link] and (no link)' }]);
  });
});

describe('overview anchors', () => {
  it('reads one id or a list per section', () => {
    expect(overviewAnchors({ anchors: { features: 'what-you-can-do', access: ['getting-access', 'access'] } })).toEqual({
      features: ['what-you-can-do'],
      access: ['getting-access', 'access'],
    });
    expect(overviewOf({ ...good, anchors: { access: 'getting-access' } })!.anchors).toEqual({ features: [], access: ['getting-access'] });
    expect(overviewOf(good)!.anchors).toEqual({ features: [], access: [] });
  });

  it('refuses an unknown section, a malformed id, a template id and a repeat', () => {
    expect(overviewProblems({ ...good, anchors: 'getting-access' })).toEqual(['anchors: must be { features, access }, each an id or a list of ids']);
    expect(overviewProblems({ ...good, anchors: { start: 'x' } })).toEqual(['anchors.start: not a template section (features, access)']);
    expect(overviewProblems({ ...good, anchors: { access: 'Getting Access' } })[0]).toContain('is not an id');
    expect(overviewProblems({ ...good, anchors: { features: 'get-access' } })[0]).toContain("already a template section's own id");
    expect(overviewProblems({ ...good, anchors: { features: 'old', access: 'old' } })).toEqual(['anchors.access: "old" is listed twice']);
    expect(overviewProblems({ ...good, anchors: { features: 'what-you-can-do', access: ['getting-access'] } })).toEqual([]);
  });
});

describe('overviewMarkdown: anchors', () => {
  it('keeps the anchors out of the page\'s Markdown', () => {
    const md = overviewMarkdown({ ...good, anchors: { access: 'getting-access' } })!;
    expect(md).not.toContain('getting-access');
    expect(md).toBe(overviewMarkdown(good));
  });
});

describe('overviewAddresses: access links', () => {
  it('includes the links written in access', () => {
    const addresses = overviewAddresses({ ...good, access: 'See [Installation](./installation.md) and [keys](module:shop/keys).' });
    expect(addresses).toContain('./installation.md');
    expect(addresses).toContain('module:shop/keys');
  });
});
