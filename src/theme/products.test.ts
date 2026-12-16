import { describe, expect, it } from 'vitest';
import type { HubProject, SectionNavigation } from '../types/index.js';
import { activeProductKey, apiReferenceItem, productGroups, productSidebar } from './products.js';

const nav = (path: string) => [{ label: 'Page', path }];
const sections: SectionNavigation[] = [
  { id: 'hub', label: 'Hub', basePath: '/', navigation: nav('/get-started'), kind: 'docs' },
  { id: 'shop', label: 'Shop', basePath: '/shop', navigation: nav('/shop/quickstart'), kind: 'docs', product: 'shop' },
  { id: 'shop-internal', label: 'Internal', basePath: '/shop/internal', navigation: nav('/shop/internal/x'), kind: 'docs', product: 'shop' },
  // An API reference whose base path is not under the tab (openapi.basePath is free).
  { id: 'shop-api', label: 'Shop API', basePath: '/shop-api', navigation: [{ label: 'Orders', children: nav('/shop-api#tag/orders') }], kind: 'api', product: 'shop' },
  { id: 'ledger', label: 'Ledger', basePath: '/ledger', navigation: nav('/ledger/a'), kind: 'docs', product: 'ledger' },
];

const project = (name: string, extra: Partial<HubProject>): HubProject =>
  ({ name, description: '', source: { kind: 'none' }, placement: { kind: 'tab' }, ...extra }) as HubProject;

describe('productGroups', () => {
  it('lists built tabs by group in hub.groups order, ungrouped last', () => {
    const groups = productGroups({
      groups: ['Platform', 'Apps'],
      projects: [
        project('Ledger', { group: 'Apps', homePath: '/ledger', productKey: 'ledger' }),
        project('Shop', { group: 'Platform', homePath: '/shop', productKey: 'shop', icon: '/_clearify/icon-1.svg' }),
        project('Loose', { homePath: '/loose', productKey: 'loose' }),
      ],
    });
    expect(groups.map((g) => g.name)).toEqual(['Platform', 'Apps', undefined]);
    expect(groups[0].products).toEqual([{ key: 'shop', name: 'Shop', homePath: '/shop', icon: '/_clearify/icon-1.svg' }]);
  });
  it('leaves out cards, nested placements and tabs that were not built', () => {
    const groups = productGroups({
      projects: [
        project('Card', { placement: { kind: 'card', href: 'https://example.com' } }),
        project('Nested', { placement: { kind: 'nested', into: 'shop' } }),
        project('Failed', {}),
      ],
    });
    expect(groups).toEqual([]);
    expect(productGroups(null)).toEqual([]);
  });
});

describe('activeProductKey', () => {
  it('finds the product of guides, nested sections and a separate API reference', () => {
    expect(activeProductKey('/shop/quickstart', sections)).toBe('shop');
    expect(activeProductKey('/shop/internal/x', sections)).toBe('shop');
    expect(activeProductKey('/shop-api', sections)).toBe('shop');
    expect(activeProductKey('/ledger', sections)).toBe('ledger');
  });
  it('gives the site itself for hub pages, an unknown address and a lookalike prefix', () => {
    expect(activeProductKey('/get-started', sections)).toBeUndefined();
    expect(activeProductKey('', sections)).toBeUndefined();
    expect(activeProductKey('/shopping', sections)).toBeUndefined();
  });
});

describe('a page that does not exist', () => {
  it('belongs to the site, even when a hub tab sits at "/"', () => {
    const withRootTab: SectionNavigation[] = [
      { id: 'tab', label: 'Tab', basePath: '/', navigation: nav('/a'), kind: 'docs', product: 'tab' },
      { id: 'hub', label: 'Hub', basePath: '/', navigation: nav('/b'), kind: 'docs' },
    ];
    expect(activeProductKey('', withRootTab)).toBeUndefined();
    expect(productSidebar('', withRootTab).docs.map((s) => s.id)).toEqual(['hub']);
  });
});

describe('productSidebar', () => {
  it('shows only the product: its sections as pills, its API apart', () => {
    const side = productSidebar('/shop/quickstart', sections);
    expect(side.docs.map((s) => s.id)).toEqual(['shop', 'shop-internal']);
    expect(side.api?.id).toBe('shop-api');
    expect(side.onApi).toBe(false);
  });
  it('knows when the page is the API reference', () => {
    const side = productSidebar('/shop-api', sections);
    expect(side.onApi).toBe(true);
    expect(side.docs.map((s) => s.id)).toEqual(['shop', 'shop-internal']);
  });
  it('keeps a site without a hub as it was: its sections, its own API as an entry', () => {
    const site: SectionNavigation[] = [
      { id: 'docs', label: 'Docs', basePath: '/', navigation: nav('/a'), kind: 'docs' },
      { id: 'internal', label: 'Internal', basePath: '/internal', navigation: nav('/internal/a'), kind: 'docs' },
      { id: 'api', label: 'API Reference', basePath: '/api', navigation: [], kind: 'api' },
    ];
    const side = productSidebar('/internal/a', site);
    expect(side.docs.map((s) => s.id)).toEqual(['docs', 'internal']);
    expect(side.api?.id).toBe('api');
  });
  it('on a hub page shows the hub sections and no product API', () => {
    const side = productSidebar('/get-started', sections);
    expect(side.docs.map((s) => s.id)).toEqual(['hub']);
    expect(side.api).toBeUndefined();
  });
});

describe('apiReferenceItem', () => {
  it('is a link on guide pages and a group with the overview on the reference', () => {
    const api = sections[3];
    expect(apiReferenceItem(api, false)).toEqual({ label: 'API reference', path: '/shop-api' });
    expect(apiReferenceItem(api, true)).toEqual({
      label: 'API reference',
      children: [{ label: 'Overview', path: '/shop-api' }, { label: 'Orders', children: nav('/shop-api#tag/orders') }],
    });
  });
});
