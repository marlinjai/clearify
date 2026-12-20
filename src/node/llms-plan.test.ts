import { describe, expect, it } from 'vitest';
import { llmsPlan } from './build.js';
import type { HubProject } from '../types/index.js';

const project = (name: string, productKey: string, basePath?: string): HubProject => ({
  name,
  description: `${name} docs.`,
  productKey,
  homePath: basePath,
  source: { kind: 'none' },
  placement: { kind: 'tab', basePath },
});

describe('llmsPlan', () => {
  const docs = [{ title: 'Hub home' }, { title: 'Order', product: 'shop' }, { title: 'Ledger', product: 'ledger' }];

  it('gives each product below the root its own files and lists only the hub pages', () => {
    const plan = llmsPlan([project('Example Shop', 'shop', '/shop/'), project('Ledger', 'ledger', '/ledger')], docs);
    expect(plan.products.map((p) => [p.home, p.product.llmsPath, p.docs.map((d) => d.title)])).toEqual([
      ['/shop', '/shop/llms.txt', ['Order']],
      ['/ledger', '/ledger/llms.txt', ['Ledger']],
    ]);
    expect(plan.listed.map((d) => d.title)).toEqual(['Hub home']);
  });

  it("keeps a product served at the root in the site's index", () => {
    const plan = llmsPlan([project('Example Shop', 'shop', '/shop'), project('Ledger', 'ledger', '/')], docs);
    expect(plan.products.map((p) => p.product.name)).toEqual(['Example Shop']);
    expect(plan.listed.map((d) => d.title)).toEqual(['Hub home', 'Ledger']);
  });

  it('skips a product without pages and a card project', () => {
    const card: HubProject = { ...project('Elsewhere', 'elsewhere'), placement: { kind: 'card', href: 'https://example.com' } };
    const plan = llmsPlan([project('Empty', 'empty', '/empty'), card], docs);
    expect(plan.products).toEqual([]);
    expect(plan.listed).toHaveLength(3);
  });
});
