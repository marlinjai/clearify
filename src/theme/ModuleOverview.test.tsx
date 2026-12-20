import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ModuleOverview } from './ModuleOverview.js';
import { overviewOf } from '../core/overview.js';

const frontmatter = {
  title: 'Example Shop',
  layout: 'overview',
  summary: 'Orders and carts for an online shop.',
  audience: 'Developers who add a shop to their site.',
  access: 'Install the package.\n\nThen ask for a key.',
  quickstart: './quickstart.md',
  reference: 'https://api.example.com/reference',
  features: [
    { title: 'Orders', description: 'List and filter orders.', href: 'module:shop#orders' },
    { title: 'Orders', href: '/shop/paging' },
  ],
};

function render(links?: Record<string, string>): string {
  const overview = overviewOf(frontmatter)!;
  return renderToString(
    <MemoryRouter>
      <ModuleOverview overview={overview} links={links} />
    </MemoryRouter>,
  );
}

describe('ModuleOverview on the server', () => {
  const html = render({ './quickstart.md': '/shop/quickstart', 'module:shop#orders': '/shop#orders' });

  it('renders the title as the one h1, then summary and audience', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<h1>Example Shop</h1>');
    expect(html.indexOf('Orders and carts for an online shop.')).toBeGreaterThan(html.indexOf('<h1>'));
    expect(html).toMatch(/<span class="clearify-overview-label">For<\/span> <!-- -->Developers who add a shop to their site\./);
  });

  it('uses the addresses the build resolved, and leaves the others as written', () => {
    expect(html).toContain('href="/shop/quickstart"');
    expect(html).toContain('href="https://api.example.com/reference"');
    expect(html).toContain('href="/shop#orders"');
    expect(html).toContain('href="/shop/paging"');
  });

  it('names each card by its title and describes it by its description', () => {
    const card = html.match(/<a[^>]*clearify-overview-feature"[^>]*>/g)!;
    expect(card).toHaveLength(2);
    expect(card[0]).toMatch(/aria-labelledby="[^"]+-t"/);
    expect(card[0]).toMatch(/aria-describedby="[^"]+-d"/);
    expect(card[1]).not.toContain('aria-describedby');
    // Two cards with the same title still get their own ids.
    const ids = [...html.matchAll(/id="([^"]+-t)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });

  it('writes the template sections with their fixed ids, access split into paragraphs', () => {
    expect(html).toContain('<h2 id="features">Features</h2>');
    expect(html).toContain('<h2 id="get-access">Get access</h2>');
    expect(html).toContain('<p>Install the package.</p><p>Then ask for a key.</p>');
  });

  it('renders links and code in access, through the addresses the build resolved', () => {
    const overview = overviewOf({
      ...frontmatter,
      access: 'Sign in at [the dashboard](https://app.example.com).\n\nRead [Installation](./installation.md), then run `npm install x`.',
      anchors: { features: 'what-you-can-do', access: ['getting-access', 'access'] },
    })!;
    const out = renderToString(
      <MemoryRouter>
        <ModuleOverview overview={overview} links={{ './installation.md': '/shop/installation' }} />
      </MemoryRouter>,
    );
    expect(out).toContain('<a href="https://app.example.com" class="clearify-overview-access-link">the dashboard</a>');
    expect(out).toContain('href="/shop/installation"');
    expect(out).toContain('<code>npm install x</code>');
    expect(out).not.toContain('[Installation]');
    // The older ids sit inside the template's headings, so they land there.
    expect(out).toMatch(/<h2 id="features"><span id="what-you-can-do" class="clearify-anchor-alias"><\/span>Features<\/h2>/);
    expect(out).toMatch(/<h2 id="get-access"><span id="getting-access" class="clearify-anchor-alias"><\/span><span id="access" class="clearify-anchor-alias"><\/span>Get access<\/h2>/);
  });

  it('falls back to the written address without build links', () => {
    expect(render()).toContain('href="./quickstart.md"');
  });
});
