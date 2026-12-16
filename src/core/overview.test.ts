import { describe, expect, it } from 'vitest';
import { overviewAddresses, overviewMarkdown, overviewOf, overviewProblems } from './overview.js';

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
