import { describe, it, expect } from 'vitest';
import { breadcrumbsFor } from './breadcrumbs.js';

describe('breadcrumbsFor', () => {
  it('uses the page title, not the title-cased slug', () => {
    const crumbs = breadcrumbsFor('/get-started', new Map([['/get-started', 'Get started']]));
    expect(crumbs).toEqual([{ label: 'Get started', path: '/get-started', isLast: true, linked: true }]);
  });

  it('falls back to the section label, then to the slug', () => {
    const crumbs = breadcrumbsFor(
      '/shop/guides/connect-a-calendar',
      new Map([['/shop/guides/connect-a-calendar', 'Connect a calendar']]),
      new Map([['/shop', 'Example Shop']]),
    );
    expect(crumbs.map((c) => c.label)).toEqual(['Example Shop', 'Guides', 'Connect a calendar']);
    expect(crumbs.map((c) => c.isLast)).toEqual([false, false, true]);
  });

  it('links only the steps that are pages, not folders without one', () => {
    const crumbs = breadcrumbsFor(
      '/shop/guides/connect-a-calendar',
      new Map([['/shop/guides/connect-a-calendar', 'Connect a calendar']]),
      new Map([['/shop', 'Example Shop']]),
      new Set(['/shop', '/shop/guides/connect-a-calendar']),
    );
    expect(crumbs.map((c) => c.linked)).toEqual([true, false, true]);
  });
});

describe('breadcrumbsFor with a malformed escape', () => {
  it('falls back to the raw segment instead of throwing', () => {
    expect(breadcrumbsFor('/100%', new Map()).map((c) => c.label)).toEqual(['100%']);
  });
});
