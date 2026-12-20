#!/usr/bin/env node
// End-to-end proof of hub tab sources, run by `pnpm verify` after `pnpm build`.
// Builds a throwaway hub whose tab is a local git repository (no network) and asserts:
//   1. the tab is pre-rendered at the hub-chosen base path, with its per-project
//      API reference, and both are in the sitemap and llms.txt;
//   2. a tab whose docs path is missing fails `clearify build` with a non-zero exit;
//   3. the same tab marked `required: false` is left out and the build passes.
// Every name here is invented.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { brokenLinksOf } from './hub-canary.mjs';

// HUB_E2E_PART=site, canary or baseline runs one part (CI runs them as
// parallel jobs, to stay within its time budget); unset runs all of them. Each
// part builds the fixture hub. canary: the canary against no baseline;
// baseline: against a baseline, a broken hub, and check --public.
const part = process.env.HUB_E2E_PART ?? 'all';
if (!['all', 'site', 'canary', 'baseline'].includes(part)) {
  console.error(`HUB_E2E_PART must be site, canary or baseline, not ${part}`);
  process.exit(2);
}
const runSite = part === 'all' || part === 'site';
const runCanary = part !== 'site'; // canary and baseline share the git setup

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'clearify.js');
const work = mkdtempSync(join(tmpdir(), 'clearify-hub-e2e-'));

let failed = false;

function expect(label, ok, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`);
  if (!ok) failed = true;
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function hub(name, projects, extra = {}, files = {}) {
  const root = join(work, name);
  if (!Object.keys(files).some((f) => f.startsWith('docs/index.'))) write(join(root, 'docs', 'index.md'), '---\ntitle: Hub\n---\n# Hub\n');
  for (const [path, content] of Object.entries(files)) write(join(root, path), content);
  write(
    join(root, 'clearify.config.mjs'),
    `export default ${JSON.stringify({
      name: 'Example Hub',
      siteUrl: 'https://hub.example.org',
      sections: [{ label: 'Home', docsDir: './docs' }],
      hub: { projects },
      ...extra,
    })};\n`,
  );
  const r = spawnSync(process.execPath, [cli, 'build'], { cwd: root, encoding: 'utf-8' });
  return { root, code: r.status, out: `${r.stdout}\n${r.stderr}` };
}

try {
  const repo = join(work, 'module-repo');
  write(join(repo, 'docs', 'public', 'index.md'), '---\ntitle: Example Shop\nlayout: overview\nsummary: Orders and carts for an online shop.\naudience: Developers who add a shop to their site.\naccess: Install the package.\nquickstart: ./quickstart.md\nreference: ./api\nfeatures:\n  - title: Orders\n    description: List and filter orders.\n    href: module:shop#orders\n  - title: Paging\n    href: ./index.md#paging\n---\n## Orders\n\nHow orders work.\n\n## Paging\n\nLists come in pages.\n');
  // A screenshot beside the Markdown (over Vite's 4 KB inline limit, so it is
  // emitted as a file) and links written relative to the source file.
  write(join(repo, 'docs', 'public', 'quickstart.md'), '---\ntitle: Quickstart\n---\n# Quickstart\n\n![Create a project](./images/create.svg)\n\n![Dot](./images/dot.svg)\n\nBack to [the overview](./index.md#orders) or [a sheet](files/sheet.txt).\n');
  write(join(repo, 'docs', 'public', 'images', 'create.svg'), `<svg xmlns="http://www.w3.org/2000/svg" id="create-shot"><!-- ${'x'.repeat(5000)} --></svg>`);
  // Under Vite's 4 KB limit: the page inlines it, the Markdown copy needs a file.
  write(join(repo, 'docs', 'public', 'images', 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" id="dot"/>');
  write(join(repo, 'docs', 'public', 'files', 'sheet.txt'), `sheet ${'y'.repeat(5000)}`);
  write(
    join(repo, 'docs', 'public', 'openapi.json'),
    JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Example Shop API', version: '1.0.0' },
      paths: {
        // Operations of a tag that sorts first, so the Orders card starts below the fold.
        ...Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((x) => [`/accounts/${x}`, { get: { summary: `Read account ${x}`, tags: ['Accounts'], responses: { 200: { description: 'ok' } } } }])),
        '/orders': {
          get: {
            summary: 'List orders',
            description: 'Pages with `cursor`. See [paging](/shop#paging).\n\n- newest first\n- <script>alert(1)</script>',
            tags: ['Orders'],
            // Long values, which must wrap inside the card on a phone.
            parameters: [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['waiting-for-the-payment-provider-to-confirm', 'notification-delivery-scheduled', 'sent'] } }],
            // A recursive schema (a filter whose children are filters) once failed the build.
            requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderFilter' } } } },
            responses: { 200: { description: 'ok' } },
          },
        },
      },
      components: {
        schemas: {
          OrderFilter: {
            type: 'object',
            properties: { field: { type: 'string' }, children: { type: 'array', items: { $ref: '#/components/schemas/OrderFilter' } } },
          },
        },
      },
    }),
  );
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: repo, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'init');

  const shop = {
    name: 'Example Shop',
    description: 'An invented module',
    source: { kind: 'git', repo, path: 'docs/public' },
    placement: { kind: 'tab', basePath: '/shop' },
    openapi: { spec: 'openapi.json' },
  };

  // The site options of the hub UI fixes ride along on the passing build.
  const ledger = { name: 'Ledger', description: 'An invented app', group: 'Apps', icon: 'assets/icons/ledger.svg', source: { kind: 'none' }, placement: { kind: 'card', href: '#' } };
  const shopInGroup = { ...shop, group: 'Libraries and tools' };
  const ok = hub(
    'ok',
    [shopInGroup, ledger],
    {
      theme: { primaryColor: '#52FFA5', mode: 'dark' },
      logo: { light: './assets/mark.svg' },
      hub: { projects: [shopInGroup, ledger], groups: ['Apps', 'Libraries and tools'] },
      feedback: { endpoint: '/feedback' },
    },
    {
      'assets/mark.svg': '<svg xmlns="http://www.w3.org/2000/svg" id="example-mark"/>',
      'assets/icons/ledger.svg': '<svg xmlns="http://www.w3.org/2000/svg" id="ledger-icon"/>',
      'docs/index.mdx': '---\ntitle: Example Hub\n---\n# Example Hub\n\n[Use a package](#libraries-and-tools)\n\n<ProjectGrid />\n',
      // Lists, a linked card with a repository link, and a diagram: each once
      // broke hydration or lost its markers.
      'docs/blocks.mdx': [
        '---\ntitle: Blocks\n---\n# Blocks\n',
        '- First bullet\n- Second bullet\n  - Nested bullet\n',
        '1. Step one\n2. Step two\n',
        '<ProjectCard name="Example Shop" description="Orders for an online shop." href="/shop" repo="https://github.com/example/shop" status="beta">\n\nCard extra text.\n\n</ProjectCard>\n',
        '<Tabs>\n<Tab label="npm">\n\ndup-a\n\n</Tab>\n<Tab label="npm">\n\ndup-b\n\n</Tab>\n<Tab label=" ">\n\nblank-c\n\n</Tab>\n</Tabs>\n',
        '```mermaid\ngraph TD\n  A[Write] --> B[Build]\n```\n',
      ].join('\n'),
      // Two package-manager groups, a language group, one that opts out, and
      // a code group: a choice in one shows in every group that offers it.
      'docs/install.mdx': [
        '---\ntitle: Install\n---\n# Install\n',
        '<Tabs>\n<Tab label="npm">\n\nnpm-first\n\n</Tab>\n<Tab label="pnpm">\n\npnpm-first\n\nA taller panel.\n\nSo groups below move.\n\nWhen it is shown.\n\n</Tab>\n<Tab label="yarn">\n\nyarn-first\n\n</Tab>\n</Tabs>\n',
        '<Tabs>\n<Tab label="JavaScript">\n\njs-lang\n\n</Tab>\n<Tab label="TypeScript">\n\nts-lang\n\n</Tab>\n</Tabs>\n',
        '<Tabs sync={false}>\n<Tab label="npm">\n\nnpm-alone\n\n</Tab>\n<Tab label="pnpm">\n\npnpm-alone\n\n</Tab>\n</Tabs>\n',
        '<Tabs>\n<Tab label="pnpm">\n\npnpm-second\n\n</Tab>\n<Tab label="npm">\n\nnpm-second\n\n</Tab>\n</Tabs>\n',
        '<CodeGroup>\n\n```sh\npnpm add example\n```\n\n```ts\nimport example from "example";\n```\n\n</CodeGroup>\n',
        // Room below the groups, so a page that does not correct its scroll shows it.
        Array.from({ length: 40 }, (_, i) => `Filler paragraph ${i + 1}.`).join('\n\n'),
      ].join('\n'),
      // A generated reference marks its targets with empty HTML anchors.
      'docs/reference.md': '---\ntitle: Reference\n---\n# Reference\n\n| Property | Type |\n|---|---|\n| <a id="property-actions"></a> `actions?` | [`Actions`](#property-actions) |\n',
      'docs/get-started.md': '---\ntitle: Get started\n---\n# Get started\n\n' + 'A line that pushes the first section below the fold.\n\n'.repeat(30) + '## Install pnpm\n\nText.\n\n## Install pnpm\n\nAgain. Then read [the shop quickstart](module:shop/quickstart) and [its orders](module:shop#orders).\n\n| Option | Meaning |\n|---|---|\n| a | b |\n',
    },
  );
  const out = join(ok.root, 'docs-dist');
  expect('hub build with a tab passes', ok.code === 0, ok.out.slice(-1500));
  if (runSite) {
    expect('tab home is pre-rendered at /shop', existsSync(join(out, 'shop', 'index.html')));
    expect('tab page is pre-rendered at /shop/quickstart', existsSync(join(out, 'shop', 'quickstart', 'index.html')));
    const quick = existsSync(join(out, 'shop', 'quickstart', 'index.html')) ? readFileSync(join(out, 'shop', 'quickstart', 'index.html'), 'utf-8') : '';
    const shot = quick.match(/<img src="(\/assets\/create-[\w-]+\.svg)" alt="Create a project"\/>/)?.[1];
    expect('an image beside the Markdown is copied and its src rewritten', !!shot && readFileSync(join(out, shot), 'utf-8').includes('create-shot'), quick.match(/<img[^>]*>/g)?.join(' '));
    const sheet = quick.match(/<a href="(\/assets\/sheet-[\w-]+\.txt)">a sheet<\/a>/)?.[1];
    expect('a linked file beside the Markdown is copied', !!sheet && existsSync(join(out, sheet)), quick.match(/<a href="[^"]*">a sheet/)?.[0]);
    expect('a relative page link becomes the route under the tab prefix', quick.includes('href="/shop#orders"'), quick.match(/<a href="[^"]*">the overview/)?.[0]);
    const brokenInHub = await brokenLinksOf(out);
    expect('every internal link of the hub build names a built page or file', brokenInHub.length === 0, JSON.stringify(brokenInHub.slice(0, 5)));
    const api = existsSync(join(out, 'shop', 'api', 'index.html')) ? readFileSync(join(out, 'shop', 'api', 'index.html'), 'utf-8') : '';
    expect('a recursive schema renders as a reference to itself', api.includes('Recursive: the same OrderFilter as above.'));
    expect('per-project API reference is pre-rendered at /shop/api with its operations', api.includes('List orders'));
    expect('the version badge prefixes a numeric version once', api.includes('>v1.0.0<') && !api.includes('>vv'));
    expect('operation descriptions render as Markdown', api.includes('<code>cursor</code>') && api.includes('<a href="/shop#paging">paging</a>') && api.includes('<li>newest first</li>'));
    expect('raw HTML in a description is dropped', !api.includes('<script>alert(1)'));
    const specCopy = existsSync(join(out, 'shop', 'api', 'openapi.json')) ? readFileSync(join(out, 'shop', 'api', 'openapi.json'), 'utf-8') : '';
    expect('the spec file is published at <basePath>/openapi.json as written', specCopy === readFileSync(join(repo, 'docs', 'public', 'openapi.json'), 'utf-8'));
    // Weight: a large reference repeats its rows thousands of times, so the
    // rows carry classes, not inline styles, and no part repeats a <style> tag.
    {
      // Each card runs to the next one; the last ends where the page footer starts.
      const cards = api.split('class="clearify-operation-card"').slice(1).map((c) => c.split('<footer')[0]);
      const styled = cards.reduce((n, c) => n + (c.match(/ style="/g) ?? []).length, 0);
      const styleTags = (api.match(/<style[\s>]/g) ?? []).length;
      const links = (api.match(/class="clearify-nav-link"/g) ?? []).length;
      expect('operation cards carry no inline styles, and <style> tags do not grow with the sidebar', cards.length === 7 && styled === 0 && links > 7 && styleTags <= 6, JSON.stringify({ cards: cards.length, styled, styleTags, links }));
    }
    expect('the reference links the spec for download', api.includes('href="/shop/api/openapi.json" download=""') && api.includes('Download OpenAPI spec'));
    const sitemap = existsSync(join(out, 'sitemap.xml')) ? readFileSync(join(out, 'sitemap.xml'), 'utf-8') : '';
    expect('sitemap lists the tab and its API reference', sitemap.includes('/shop/quickstart/') && sitemap.includes('/shop/api/'));
    const llms = existsSync(join(out, 'llms.txt')) ? readFileSync(join(out, 'llms.txt'), 'utf-8') : '';
    // In a hub a product's pages are listed in its own llms.txt, which the
    // site's llms.txt links (checked with the Markdown copies below).
    expect("llms.txt links the tab's own index", llms.includes('/shop/llms.txt'));
    const home = readFileSync(join(out, 'index.html'), 'utf-8');
    expect('the home title is the site name, not repeated', home.includes('<title>Example Hub</title>'), home.match(/<title>[^<]*<\/title>/)?.[0]);
    const themeStyle = home.match(/<style data-clearify-theme>([^<]*)<\/style>/)?.[1] ?? '';
    expect('theme.primaryColor is applied to the accents', themeStyle.includes('--clearify-primary: #52ffa5;'), themeStyle);
    const ink = themeStyle.match(/--clearify-on-primary: (#[0-9a-f]{6})/)?.[1];
    expect('text on a mint fill is a dark ink', !!ink && ink !== '#ffffff', ink);
    const logoSrc = home.match(/<img src="(\/_clearify\/logo-[0-9a-f]{8}\.svg)"/)?.[1];
    expect('the logo is referenced at its shipped path', !!logoSrc, home.match(/<img[^>]*>/)?.[0]);
    expect('the logo file is in the output', !!logoSrc && readFileSync(join(out, logoSrc), 'utf-8').includes('example-mark'));
    // Site chrome: favicon from the logo, no theme toggle in a fixed mode, SVG project icons, 404.html.
    const favicon = home.match(/<link rel="icon"[^>]*>/g) ?? [];
    expect('React resource hints sit in the head, not inside the page root', !/<div id="root"[^>]*><link/.test(home) && home.includes(`<link rel="preload" as="image" href="${logoSrc}"/>`));
    expect('the favicon defaults to the logo', favicon.length === 1 && favicon[0] === `<link rel="icon" type="image/svg+xml" href="${logoSrc}" />`, favicon.join(' '));
    expect('a dark-only site paints dark before any script', home.includes('<html lang="en" class="dark" style="color-scheme: dark">'));
    expect('the logo has a fixed height, so a viewBox-only SVG cannot stretch', /<img src="\/_clearify\/logo-[0-9a-f]{8}\.svg" alt="Example Hub" style="height:28px;width:auto;max-width:160px/.test(home), home.match(/<img[^>]*>/)?.[0]);
    expect('a dark-only site shows no theme toggle', !home.includes('Switch to light mode') && !home.includes('Switch to dark mode'));
    const iconSrc = home.match(/mask-image:\s*url\(&quot;(\/_clearify\/icon-[0-9a-f]{8}\.svg)&quot;\)/)?.[1];
    expect('an SVG project icon is drawn as a mask at its shipped path', !!iconSrc, home.match(/data-clearify-icon[^>]*>/)?.[0]);
    expect('the project icon file is in the output', !!iconSrc && readFileSync(join(out, iconSrc), 'utf-8').includes('ledger-icon'));
    const notFound = existsSync(join(out, '404.html')) ? readFileSync(join(out, '404.html'), 'utf-8') : '';
    expect('the build writes 404.html with the site chrome', notFound.includes('This page could not be found.') && notFound.includes('Search the docs') && notFound.includes('clearify-header'));
    expect('404.html is titled, kept out of search engines and has no canonical address', notFound.includes('<title>Page not found | Example Hub</title>') && notFound.includes('<meta name="robots" content="noindex" />') && !notFound.includes('rel="canonical"') && !notFound.includes('og:url'));
    const grid = home.slice(home.indexOf('</aside>'));
    expect('project groups follow hub.groups', grid.indexOf('>Apps<') > -1 && grid.indexOf('>Apps<') < grid.indexOf('>Libraries and tools<'));
    // Product switcher: a closed disclosure in the header and in the sidebar,
    // its links in the pre-rendered page; only built tabs are products.
    const switcherPanel = (html, variant) => {
      const at = html.indexOf(`clearify-product-switcher--${variant}`);
      return at === -1 ? '' : html.slice(at, html.indexOf('</nav>', at));
    };
    const homeSwitcher = switcherPanel(home, 'header');
    expect('the header has a closed product switcher', homeSwitcher.includes('aria-expanded="false"') && /<nav id="[^"]+" aria-label="Products" hidden=""/.test(homeSwitcher), homeSwitcher.slice(0, 400));
    expect('the switcher links each built tab under its group, not a card', homeSwitcher.includes('>Libraries and tools<') && homeSwitcher.includes('href="/shop"') && !homeSwitcher.includes('Ledger'));
    expect('the sidebar carries the same switcher for narrow screens', switcherPanel(home, 'sidebar').includes('href="/shop"'));
    expect('on the hub home only the hub itself is current', (homeSwitcher.match(/aria-current=/g) ?? []).length === 1 && /aria-current="page" href="\/"/.test(homeSwitcher));
    const shopHome = readFileSync(join(out, 'shop', 'index.html'), 'utf-8');
    const shopSwitcher = switcherPanel(shopHome, 'header');
    expect('on a product page the switcher names and marks it', shopSwitcher.includes('clearify-product-switcher-name">Example Shop<') && /aria-current="page" href="\/shop"/.test(shopSwitcher), shopSwitcher.slice(0, 600));
    const sidebarOf = (html) => html.slice(html.indexOf('<aside'), html.indexOf('</aside>'));
    const shopSidebar = sidebarOf(shopHome);
    expect('a product sidebar ends in an API reference link, not an API pill', shopSidebar.includes('href="/shop/api"') && shopSidebar.includes('>API reference<') && !shopSidebar.includes('>Example Shop API<'), shopSidebar.slice(-1200));
    expect('a product sidebar leaves out the hub pages', !shopSidebar.includes('href="/get-started"'));
    expect('a product guide page does not list every operation', !shopSidebar.includes('List orders'));
    const apiSidebar = sidebarOf(api);
    expect('the API page opens its entry with the overview and tags', apiSidebar.includes('>API reference<') && apiSidebar.includes('>Overview<') && apiSidebar.includes('>Orders<'), apiSidebar.slice(-1500));
    expect('the API page keeps its product in the switcher', switcherPanel(api, 'header').includes('clearify-product-switcher-name">Example Shop<'));
    const homeSidebar = sidebarOf(home);
    expect('the hub home sidebar shows the hub pages, not a product', homeSidebar.includes('href="/get-started"') && !homeSidebar.includes('href="/shop/api"'));
    const started = readFileSync(join(out, 'get-started', 'index.html'), 'utf-8');
    expect('module: links resolve to the product pages, anchors kept', started.includes('href="/shop/quickstart"') && started.includes('href="/shop#orders"'), started.match(/<a href="[^"]*">(the shop quickstart|its orders)/g)?.join(' '));
    const builtCheck = spawnSync(process.execPath, [cli, 'check', '--built'], { cwd: ok.root, encoding: 'utf-8' });
    expect('clearify check --built passes on the hub build, anchors included', builtCheck.status === 0 && /none broken/.test(builtCheck.stdout), builtCheck.stdout + builtCheck.stderr);

    // Markdown for readers and agents: a copy of every page at <route>.md whose
    // links work outside the site, and llms files per product.
    {
      const md = existsSync(join(out, 'shop', 'quickstart.md')) ? readFileSync(join(out, 'shop', 'quickstart.md'), 'utf-8') : '';
      const asset = (name) => md.match(new RegExp(`\\(https://hub\\.example\\.org(/assets/${name}-[\\w-]+\\.svg)\\)`))?.[1];
      const shotFile = asset('create');
      const dotFile = asset('dot');
      expect(
        'a page has a Markdown copy at <route>.md with absolute links and images',
        md.startsWith('# Quickstart\n') && md.includes('[the overview](https://hub.example.org/shop#orders)') && !!shotFile && existsSync(join(out, shotFile.slice(1))) && !!dotFile && readFileSync(join(out, dotFile.slice(1)), 'utf-8').includes('id="dot"'),
        md,
      );
      expect('the hub home has a copy at /index.md', existsSync(join(out, 'index.md')));
      const quickHtml = readFileSync(join(out, 'shop', 'quickstart', 'index.html'), 'utf-8');
      expect('each page links its Markdown copy', quickHtml.includes('href="/shop/quickstart.md"') && quickHtml.includes('View as Markdown'));
      const shopLlms = existsSync(join(out, 'shop', 'llms.txt')) ? readFileSync(join(out, 'shop', 'llms.txt'), 'utf-8') : '';
      const shopFull = existsSync(join(out, 'shop', 'llms-full.txt')) ? readFileSync(join(out, 'shop', 'llms-full.txt'), 'utf-8') : '';
      expect(
        'a product has its own llms.txt and llms-full.txt, linking the copies',
        shopLlms.startsWith('# Example Shop\n') && shopLlms.includes('(https://hub.example.org/shop/quickstart.md)') && !shopLlms.includes('Get started') && shopFull.includes('Source: https://hub.example.org/shop/quickstart') && !shopFull.includes('./index.md'),
        shopLlms,
      );
      const rootLlms = readFileSync(join(out, 'llms.txt'), 'utf-8');
      expect(
        "the hub's llms.txt lists its own pages and each product's index",
        rootLlms.includes('## Products') && rootLlms.includes('[Example Shop](https://hub.example.org/shop/llms.txt)') && rootLlms.includes('/get-started.md') && !rootLlms.includes('/shop/quickstart.md'),
        rootLlms,
      );
      expect("the hub's llms-full.txt still holds every page", readFileSync(join(out, 'llms-full.txt'), 'utf-8').includes('Source: https://hub.example.org/shop/quickstart'));
    }
    const overviewHtml = readFileSync(join(out, 'shop', 'index.html'), 'utf-8');
    expect(
      'an overview page renders the template with resolved links, before its Markdown',
      /<h1>Example Shop<\/h1><p class="clearify-overview-summary">Orders and carts for an online shop\.<\/p>/.test(overviewHtml) &&
        overviewHtml.includes('Developers who add a shop to their site.') &&
        /class="clearify-overview-action clearify-overview-action--primary" href="\/shop\/quickstart"|href="\/shop\/quickstart"[^>]*class="clearify-overview-action clearify-overview-action--primary"/.test(overviewHtml) &&
        overviewHtml.includes('href="/shop/api"') &&
        overviewHtml.includes('href="/shop#orders"') &&
        overviewHtml.includes('href="/shop#paging"') &&
        overviewHtml.includes('<h2 id="features">Features</h2>') &&
        overviewHtml.includes('<h2 id="get-access">Get access</h2>') &&
        overviewHtml.indexOf('id="get-access"') < overviewHtml.indexOf('id="orders"'),
      overviewHtml.match(/<div class="clearify-overview">[\s\S]{0,1500}/)?.[0],
    );
    expect('an overview page has one h1', (overviewHtml.match(/<h1[ >]/g) ?? []).length === 1);
    const reference = readFileSync(join(out, 'reference', 'index.html'), 'utf-8');
    expect('an empty HTML anchor in a Markdown table is kept', reference.includes('<a id="property-actions"></a>') && reference.includes('href="#property-actions"'), reference.match(/<td>.{0,120}/)?.[0]);
    const hubHome = readFileSync(join(out, 'index.html'), 'utf-8');
    expect('a project group heading has the id a Markdown heading would', hubHome.includes('id="libraries-and-tools"'));
    expect('the page title joins page and site', started.includes('<title>Get started | Example Hub</title>'));
    expect('a Markdown table scrolls inside its own frame', started.includes('<div class="clearify-table-wrap" tabindex="0" role="region" aria-label="Table: Option, Meaning"><table>'));
    expect('headings have ids in the pre-rendered HTML, repeated ones numbered', started.includes('id="install-pnpm"') && started.includes('id="install-pnpm-1"'));
    expect('the breadcrumb uses the page title', />Get started</.test(started.replace(/<title>[^<]*<\/title>/, '')) && !started.includes('>Get Started<'));

    // Search: the index is split per product and loaded only when search opens.
    const assets = readdirSync(join(out, 'assets')).filter((f) => f.endsWith('.js'));
    // A shard is a list of records: its text sits beside a "kind" of section.
    const holding = (text) => assets.filter((f) => {
      const js = readFileSync(join(out, 'assets', f), 'utf-8');
      return js.includes(text) && /kind\\?"?:\\?"section/.test(js);
    });
    const entry = hubHome.match(/<script type="module" crossorigin src="\/assets\/([^"]+\.js)"/)?.[1];
    const shopShards = holding('Lists come in pages.');
    const hubShards = holding('Again. Then read the shop quickstart');
    expect(
      'each product has its own search shard, and the page script has none',
      !!entry && shopShards.length === 1 && hubShards.length === 1 && shopShards[0] !== hubShards[0] && !shopShards.includes(entry) && !hubShards.includes(entry),
      JSON.stringify({ entry, shopShards, hubShards }),
    );
    // The feedback endpoint: records each answer; `feedbackFails` refuses one.
    const feedback = [];
    let feedbackFails = 0;
    let commentDelay = 0;
    const server = createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/feedback') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          if (feedbackFails > 0) {
            feedbackFails--;
            res.statusCode = 503;
            res.end();
            return;
          }
          const parsed = JSON.parse(body);
          feedback.push({ type: req.headers['content-type'], body: parsed });
          setTimeout(() => {
            res.statusCode = 204;
            res.end();
          }, parsed.comment ? commentDelay : 0);
        });
        return;
      }
      const clean = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\.\.+/g, '');
      let file = join(out, clean);
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      res.end(readFileSync(file));
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage();
      // A short window, so every target below starts out of view.
      await page.setViewport({ width: 1024, height: 520 });
      /** Where an element sits: in view and not under the sticky header. */
      const placed = (id) =>
        page.waitForFunction(
          (id) => {
            const el = document.getElementById(id);
            const header = document.querySelector('.clearify-header')?.getBoundingClientRect().bottom ?? 0;
            if (!el) return false;
            const top = el.getBoundingClientRect().top;
            return top >= header - 1 && top < innerHeight - 40 && scrollY > 0 ? { placed: true, top, header, scrollY } : false;
          },
          { timeout: 5000 },
          id,
        ).then((h) => h.jsonValue(), () => page.evaluate((id) => ({ placed: false, missing: !document.getElementById(id), top: document.getElementById(id)?.getBoundingClientRect().top, header: document.querySelector('.clearify-header')?.getBoundingClientRect().bottom, scrollY, innerHeight }), id));
      const requested = [];
      page.on('request', (r) => requested.push(new URL(r.url()).pathname.replace('/assets/', '')));
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${origin}/shop/quickstart/`, { waitUntil: 'networkidle0' });
      expect('no search shard is fetched before search opens', !requested.some((f) => shopShards.includes(f) || hubShards.includes(f)), JSON.stringify(requested));

      // The first fetch of the shop's part fails (offline): the dialog says so,
      // and "Try again" loads it.
      await page.setRequestInterception(true);
      let failOnce = true;
      page.on('request', (r) => {
        const name = new URL(r.url()).pathname.replace('/assets/', '');
        if (failOnce && shopShards.includes(name)) { failOnce = false; r.abort(); } else r.continue();
      });
      const options = () => page.$$eval('[role="option"]', (els) => els.map((e) => e.textContent));
      // Keys go to the search field once it has focus.
      const typeInSearch = async (text) => {
        await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox', { timeout: 5000 });
        await page.keyboard.type(text);
      };
      const pressed = () => page.$$eval('.clearify-search-scope[aria-pressed="true"]', (els) => els.map((e) => e.textContent));
      await page.keyboard.press('/');
      await page.waitForSelector('[role="dialog"] input[role="combobox"]');
      await page.waitForSelector('.clearify-search-scope[aria-pressed="true"]', { timeout: 5000 });
      const scopes = await page.$$eval('.clearify-search-scope', (els) => els.map((e) => e.textContent));
      expect('the product facet lists every product and starts in the one being read', JSON.stringify(scopes) === JSON.stringify(['All products', 'Example Hub', 'Example Shop']) && JSON.stringify(await pressed()) === '["Example Shop"]', JSON.stringify({ scopes, pressed: await pressed() }));
      await page.waitForFunction(() => document.querySelector('.clearify-search-note')?.textContent?.includes('could not load'), { timeout: 5000 }).catch(() => {});
      const failedNote = await page.$eval('.clearify-search-note', (e) => e.textContent).catch(() => '');
      expect('a part that fails to load says so and offers to try again', failedNote.includes('Search could not load.') && failedNote.includes('Try again'), failedNote);
      await page.click('.clearify-search-note button');
      await page.waitForFunction(() => !document.querySelector('.clearify-search-note'), { timeout: 5000 }).catch(() => {});
      expect('trying again loads the part', (await page.$('.clearify-search-note')) === null);
      await typeInSearch('pagi');
      await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length > 0, { timeout: 5000 });
      const paging = await options();
      expect('a word prefix finds a section of a page', (paging[0] ?? '').startsWith('Paging'), JSON.stringify(paging));
      expect('only the shop shard is fetched while searching the shop', requested.some((f) => shopShards.includes(f)) && !requested.some((f) => hubShards.includes(f)));

      for (let i = 0; i < 'pagi'.length; i++) await page.keyboard.press('Backspace');
      await typeInSearch('pnpm');
      await page.waitForFunction(() => document.querySelector('.clearify-search-note')?.textContent?.includes('No results'), { timeout: 5000 });
      { const note = await page.$eval('.clearify-search-note', (e) => e.textContent); expect('no results says so, in the product searched', note.includes('No results for "pnpm" in Example Shop.'), note); }
      await page.click('.clearify-search-note button');
      await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length > 0, { timeout: 5000 });
      const pnpm = await options();
      expect('searching all products finds the hub\'s own page', (pnpm[0] ?? '').startsWith('Install pnpm') && JSON.stringify(await pressed()) === '["All products"]', JSON.stringify(pnpm));
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => location.pathname.startsWith('/get-started'), { timeout: 5000 });
      expect('choosing a section opens its page at the anchor', (await page.evaluate(() => location.pathname + location.hash)) === '/get-started#install-pnpm' && (await page.$('[role="dialog"]')) === null);
      { const at = await placed('install-pnpm'); expect('the section is scrolled into view below the header', at.placed === true, JSON.stringify(at) + ' ids ' + JSON.stringify(await page.$$eval('h2', (hs) => hs.map((h) => h.id)))); }

      await page.keyboard.down('Control');
      await page.keyboard.press('k');
      await page.keyboard.up('Control');
      await page.waitForSelector('input[role="combobox"]');
      await typeInSearch('list orders');
      await page.waitForFunction(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent.includes('/orders')), { timeout: 5000 });
      const ops = await options();
      const at = ops.findIndex((o) => o.startsWith('GET/orders'));
      expect('an API operation is found by its summary', at !== -1, JSON.stringify(ops));
      for (let i = 0; i < at; i++) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => location.pathname.startsWith('/shop/api'), { timeout: 5000 });
      { const where = await page.evaluate(() => location.pathname + location.hash); const card = await page.waitForSelector('[id="tag/Orders/get/orders"]', { timeout: 5000 }).catch(() => null); expect('choosing an operation opens the reference at its card', where === '/shop/api#tag/Orders/get/orders' && card !== null, where + ' card ' + (card !== null)); }
      { const at = await placed('tag/Orders/get/orders'); expect('the operation card is scrolled into view below the header', at.placed === true, JSON.stringify(at)); }
      // The reference's sidebar links to an operation the same way.
      await page.evaluate(() => scrollTo(0, 0));
      await page.click('a[href="/shop/api#tag/Accounts/get/accounts/f"]');
      { const at = await placed('tag/Accounts/get/accounts/f'); expect('a sidebar operation link scrolls to its card', at.placed === true, JSON.stringify(at)); }

      // An operation address opened directly (a shared link): the card stays
      // below the header once the page has settled. Live, the browser's own
      // smooth jump to the anchor (and the sidebar revealing its active link)
      // kept scrolling after the card was placed and left it 292 px too far;
      // the scroll below stands in for that late scroll.
      const openAt = async (id) => {
        const direct = await browser.newPage();
        direct.on('pageerror', (e) => errors.push(e.message));
        await direct.setViewport({ width: 1024, height: 520 });
        await direct.goto(`${origin}/shop/api#${id}`, { waitUntil: 'domcontentloaded' });
        await direct.waitForFunction((id) => { const el = document.getElementById(id); const header = document.querySelector('.clearify-header')?.getBoundingClientRect().bottom ?? 0; return el && scrollY > 0 && Math.abs(el.getBoundingClientRect().top - header - 24) < 30 && document.activeElement === el; }, { timeout: 8000 }, id).catch(() => {});
        return direct;
      };
      const cardTop = (p, id) => p.evaluate((id) => ({ top: document.getElementById(id)?.getBoundingClientRect().top, header: document.querySelector('.clearify-header')?.getBoundingClientRect().bottom ?? 0, scrollY }), id);
      {
        const id = 'tag/Accounts/get/accounts/a';
        const direct = await openAt(id);
        // Live, the late scroll came 130 ms and more after the card was placed.
      await new Promise((r) => setTimeout(r, 300));
      await direct.evaluate(() => scrollBy({ top: 292, behavior: 'instant' }));
        await new Promise((r) => setTimeout(r, 1200));
        const at = await cardTop(direct, id);
        expect('an operation address opened directly keeps its card below the header after a late scroll', typeof at.top === 'number' && at.top >= at.header - 1 && at.top <= at.header + 40, JSON.stringify(at));
        await direct.close();
      }
      {
        const id = 'tag/Accounts/get/accounts/a';
        const direct = await openAt(id);
        await direct.mouse.move(600, 300);
        await direct.mouse.wheel({ deltaY: 400 });
        await new Promise((r) => setTimeout(r, 1200));
        const at = await cardTop(direct, id);
        expect("the reader's own scrolling is not pulled back to the anchor", typeof at.top === 'number' && at.top < at.header - 200, JSON.stringify(at));
        await direct.close();
      }

      // On a phone nothing in an operation card is wider than the card: long
      // values wrap, and code scrolls inside its own box.
      for (const width of [390, 1024]) {
        const narrow = await browser.newPage();
        await narrow.setViewport({ width, height: 844 });
        await narrow.goto(`${origin}/shop/api/`, { waitUntil: 'networkidle0' });
        const fit = await narrow.evaluate(() => {
          const wide = [];
          for (const card of document.querySelectorAll('.clearify-operation-card')) {
            const edge = card.getBoundingClientRect().right;
            for (const el of card.querySelectorAll('*')) {
              // Inside a box that scrolls on its own (code, the example tabs) is fine.
            let scroller = el.parentElement;
            while (scroller && scroller !== card && !/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
            if (scroller && scroller !== card) continue;
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.right > edge + 0.5) wide.push(`${card.id} ${el.tagName}.${el.getAttribute('class') ?? ''} +${Math.round(r.right - edge)}`);
            }
          }
          const code = [...document.querySelectorAll('.clearify-oa-code')];
          return { cards: document.querySelectorAll('.clearify-operation-card').length, wide: wide.slice(0, 5), page: document.documentElement.scrollWidth, scrolls: code.filter((p) => p.scrollWidth > p.clientWidth && getComputedStyle(p).overflowX === 'auto').length };
        });
        expect(`at ${width} px no operation card content is wider than its card`, fit.cards > 0 && fit.wide.length === 0 && fit.page <= width, JSON.stringify(fit));
        if (width === 390) expect('at 390 px a long code example scrolls inside its own box', fit.scrolls > 0, JSON.stringify(fit));
        await narrow.close();
      }
      expect('search raised no page error', errors.length === 0, errors.join('; '));

      // Tabs: a choice shows in every group that offers it, is remembered,
      // and keeps the clicked tab in place; keys move between tabs.
      {
        const tabs = await browser.newPage();
        await tabs.setViewport({ width: 1024, height: 700 });
        const tabErrors = [];
        tabs.on('pageerror', (e) => tabErrors.push(e.message));
        // The one send the endpoint refuses on purpose logs a 503: not an error of the page.
        tabs.on('console', (m) => m.type() === 'error' && !/status of 503/.test(m.text()) && tabErrors.push(m.text()));
        await tabs.goto(`${origin}/install/`, { waitUntil: 'networkidle0' });
        const panels = () => tabs.evaluate(() => [...document.querySelectorAll('.clearify-tabs-panel')].map((p) => (p.querySelector('p, code')?.textContent ?? '').trim().split(/\s/)[0]));
        const ssr = readFileSync(join(out, 'install', 'index.html'), 'utf-8');
        expect(
          'tabs are pre-rendered with tab roles and the first tab active',
          (ssr.match(/role="tablist"/g) ?? []).length === 5 && ssr.includes('aria-selected="true"') && ssr.includes('npm-first') && !ssr.includes('pnpm-first') && !/<style>[^<]*clearify-tab/.test(ssr),
        );
        expect('the page starts on the first tab of each group', JSON.stringify(await panels()) === JSON.stringify(['npm-first', 'js-lang', 'npm-alone', 'pnpm-second', 'pnpm']), JSON.stringify(await panels()));
        // Choose pnpm in the last tab group; the first group above changes height too.
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[1].click());
        await tabs.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        expect(
          'choosing npm in one group shows npm in every synced group that has it, not in one that opts out',
          JSON.stringify(await panels()) === JSON.stringify(['npm-first', 'js-lang', 'npm-alone', 'npm-second', 'pnpm']),
          JSON.stringify(await panels()),
        );
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[0].querySelectorAll('[role=tab]')[1].click());
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[1].querySelectorAll('[role=tab]')[1].click());
        expect(
          'a package manager and a language choice both hold',
          JSON.stringify(await panels()) === JSON.stringify(['pnpm-first', 'ts-lang', 'npm-alone', 'pnpm-second', 'pnpm']),
          JSON.stringify(await panels()),
        );
        // The clicked tab stays where the reader saw it while the first group
        // above it shrinks (its pnpm panel is the tall one).
        // Chrome's scroll anchoring would hide a missing correction; Safari has
        // none, so turn it off to test Clearify's own.
        await tabs.evaluate(() => {
          document.documentElement.style.overflowAnchor = 'none';
          document.body.style.overflowAnchor = 'none';
          document.querySelectorAll('.clearify-tabs')[3].scrollIntoView({ block: 'center' });
        });
        const heightBefore = await tabs.evaluate(() => document.querySelector('.clearify-tabs').offsetHeight);
        const lastTab = () => tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[1].getBoundingClientRect().top);
        const was = await lastTab();
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[1].click());
        await tabs.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const heightAfter = await tabs.evaluate(() => document.querySelector('.clearify-tabs').offsetHeight);
        expect('the clicked tab keeps its place on screen while a group above shrinks', heightBefore - heightAfter > 40 && Math.abs((await lastTab()) - was) < 2, JSON.stringify({ was, now: await lastTab(), heightBefore, heightAfter }));
        // The same with the keyboard: ArrowLeft picks pnpm, the first group grows.
        const wasKey = await lastTab();
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[1].focus({ preventScroll: true }));
        await tabs.keyboard.press('ArrowLeft');
        await tabs.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const keyTab = () => tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[0].getBoundingClientRect().top);
        expect('a tab chosen with the keyboard keeps its place too', Math.abs((await keyTab()) - wasKey) < 2, JSON.stringify({ wasKey, now: await keyTab() }));
        await tabs.evaluate(() => document.querySelectorAll('.clearify-tabs')[3].querySelectorAll('[role=tab]')[1].click());
        await tabs.reload({ waitUntil: 'networkidle0' });
        expect(
          'the choices are remembered on the next visit',
          JSON.stringify(await panels()) === JSON.stringify(['npm-first', 'ts-lang', 'npm-alone', 'npm-second', 'pnpm']),
          JSON.stringify(await panels()),
        );
        // Keyboard: arrow keys move and select, focus follows; End and Home.
        await tabs.focus('.clearify-tabs [role=tab][aria-selected=true]');
        await tabs.keyboard.press('ArrowRight');
        const afterRight = await tabs.evaluate(() => ({ focused: document.activeElement?.textContent, selected: document.querySelector('.clearify-tabs [aria-selected=true]')?.textContent, tabindex: [...document.querySelectorAll('.clearify-tabs')[0].querySelectorAll('[role=tab]')].map((t) => t.tabIndex) }));
        await tabs.keyboard.press('End');
        const afterEnd = await tabs.evaluate(() => document.activeElement?.textContent);
        await tabs.keyboard.press('ArrowRight');
        const wrapped = await tabs.evaluate(() => document.activeElement?.textContent);
        expect(
          'arrow keys, End and Home move between tabs with one tab stop per group',
          afterRight.focused === 'pnpm' && afterRight.selected === 'pnpm' && JSON.stringify(afterRight.tabindex) === '[-1,0,-1]' && afterEnd === 'yarn' && wrapped === 'npm',
          JSON.stringify({ afterRight, afterEnd, wrapped }),
        );
        const wired = await tabs.evaluate(() => {
          const g = document.querySelector('.clearify-tabs');
          const tab = g.querySelector('[aria-selected=true]');
          const panel = g.querySelector('[role=tabpanel]');
          return tab.getAttribute('aria-controls') === panel.id && panel.getAttribute('aria-labelledby') === tab.id;
        });
        expect('each panel is labelled by its tab', wired);
        const dangling = await tabs.evaluate(() => [...document.querySelectorAll('[role=tab][aria-controls]')].filter((t) => !document.getElementById(t.getAttribute('aria-controls'))).length);
        expect('every aria-controls names a panel on the page', dangling === 0, String(dangling));
        const beforeAlt = await tabs.evaluate(() => document.activeElement?.textContent);
        await tabs.keyboard.down('Alt');
        await tabs.keyboard.press('ArrowLeft');
        await tabs.keyboard.up('Alt');
        expect('Alt with an arrow key is left to the browser', (await tabs.evaluate(() => document.activeElement?.textContent)) === beforeAlt, beforeAlt);
        // A long row of tabs scrolls inside the group on a phone.
        await tabs.setViewport({ width: 390, height: 700 });
        expect('at 390 px the tabs do not widen the page', (await tabs.evaluate(() => document.documentElement.scrollWidth)) <= 390);
        expect('tabs raised no page or hydration error', tabErrors.length === 0, tabErrors.join('; '));

        // Lists keep their markers, and a page with a linked card and a
        // diagram hydrates without an error.
        {
          const blocksHtml = readFileSync(join(out, 'blocks', 'index.html'), 'utf-8');
          const card = blocksHtml.slice(blocksHtml.indexOf('clearify-project-card'), blocksHtml.indexOf('clearify-project-card') + 4000);
          expect('a linked card holds no link inside a link', !/<a [^>]*>(?:(?!<\/a>)[\s\S])*<a /.test(card) && card.includes('href="https://github.com/example/shop"') && card.includes('href="/shop"'));
          const blockErrors = [];
          const onError = (e) => blockErrors.push(e.message ?? e.text());
          tabs.on('pageerror', onError);
          for (const width of [1024, 390]) {
            await tabs.setViewport({ width, height: 700 });
            await tabs.goto(`${origin}/blocks/`, { waitUntil: 'networkidle0' });
            const markers = await tabs.evaluate(() => [...document.querySelectorAll('.clearify-prose ul, .clearify-prose ol')].map((l) => getComputedStyle(l).listStyleType));
            expect(`at ${width} px bullet and numbered lists show their markers`, JSON.stringify(markers) === '["disc","circle","decimal"]', JSON.stringify(markers));
          }
          await new Promise((r) => setTimeout(r, 500));
          expect('a page with a linked card and a diagram hydrates without an error', blockErrors.length === 0, blockErrors.join('; '));
          const box = await tabs.evaluate(() => {
            const r = document.querySelector('.clearify-project-card').getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.bottom - 8 };
          });
          // Duplicate and blank labels still select the clicked tab, even with
          // npm remembered.
          const dup = async (i) => {
            await tabs.evaluate((i) => document.querySelectorAll('.clearify-tabs')[0].querySelectorAll('[role=tab]')[i].click(), i);
            return tabs.evaluate(() => document.querySelector('.clearify-tabs-panel').textContent.trim());
          };
          const picks = [await dup(1), await dup(2), await dup(0)];
          expect('a tab with a repeated or blank label can be selected', JSON.stringify(picks) === '["dup-b","blank-c","dup-a"]', JSON.stringify(picks));
          const extra = await tabs.evaluate(() => {
            const r = document.querySelector('.clearify-project-card-children').getBoundingClientRect();
            return { x: r.left + 10, y: r.top + r.height / 2 };
          });
          await tabs.mouse.click(extra.x, extra.y);
          await tabs.waitForFunction(() => location.pathname.startsWith('/shop'), { timeout: 5000 }).catch(() => {});
          expect("clicking a card's own text opens its page too", (await tabs.evaluate(() => location.pathname)).startsWith('/shop'), await tabs.evaluate(() => location.pathname));
          await tabs.goto(`${origin}/blocks/`, { waitUntil: 'networkidle0' });
          await tabs.mouse.click(box.x, box.y);
          await tabs.waitForFunction(() => location.pathname.startsWith('/shop'), { timeout: 5000 }).catch(() => {});
          expect('clicking anywhere on a linked card opens its page', (await tabs.evaluate(() => location.pathname)).startsWith('/shop'), await tabs.evaluate(() => location.pathname));
          tabs.off('pageerror', onError);
          await tabs.setViewport({ width: 1024, height: 700 });
        }

        // "Was this page helpful?": off the page's headings, answer, comment,
        // change of answer, and a failed send that can be retried.
        await tabs.setViewport({ width: 1024, height: 700 });
        await tabs.goto(`${origin}/install/`, { waitUntil: 'networkidle0' });
        const fb = () => tabs.evaluate(() => ({
          pressed: [...document.querySelectorAll('.clearify-feedback-answer')].map((b) => b.getAttribute('aria-pressed')),
          status: document.querySelector('.clearify-feedback-status')?.textContent ?? '',
          error: document.querySelector('.clearify-feedback-error')?.textContent ?? '',
          form: !!document.querySelector('.clearify-feedback-form'),
        }));
        const toc = await tabs.evaluate(() => [...document.querySelectorAll('.clearify-prose h2, .clearify-prose h3')].map((h) => h.textContent));
        expect('the feedback question is on the page and not in its headings', ssr.includes('Was this page helpful?') && !toc.some((t) => /helpful/i.test(t)), JSON.stringify(toc));
        const answer = (label) => tabs.evaluate((label) => [...document.querySelectorAll('.clearify-feedback-answer')].find((b) => b.textContent === label).click(), label);
        const settle = () => tabs.waitForFunction(() => !document.querySelector('.clearify-feedback-answer:disabled'), { timeout: 5000 });
        await answer('No');
        await settle();
        await tabs.waitForFunction(() => document.querySelector('.clearify-feedback-form'), { timeout: 5000 });
        await tabs.type('.clearify-feedback-comment', 'Step 3 fails on Windows.');
        await tabs.click('.clearify-feedback-send');
        await tabs.waitForFunction(() => /comment was sent/.test(document.querySelector('.clearify-feedback-status')?.textContent ?? ''), { timeout: 5000 });
        expect(
          'an answer and a comment reach the endpoint as JSON',
          feedback.length === 2 && feedback.every((f) => f.type === 'application/json') && JSON.stringify(feedback[0].body) === JSON.stringify({ page: '/install', title: 'Install', helpful: false }) && feedback[1].body.comment === 'Step 3 fails on Windows.' && feedback[1].body.helpful === false,
          JSON.stringify(feedback),
        );
        await answer('Yes');
        await settle();
        const changed = await fb();
        expect('changing the answer sends it again and asks for a new comment', feedback.length === 3 && feedback[2].body.helpful === true && JSON.stringify(changed.pressed) === '["true","false"]' && changed.form, JSON.stringify({ changed, feedback }));
        feedbackFails = 1;
        await answer('No');
        await settle();
        const failed = await fb();
        await tabs.evaluate(() => document.querySelector('.clearify-feedback-retry').click());
        await settle();
        const retried = await fb();
        expect(
          'a refused answer says so and "Try again" sends it',
          /Could not send your answer/.test(failed.error) && !failed.form && retried.error === '' && /Thanks/.test(retried.status) && feedback.length === 4 && feedback[3].body.helpful === false,
          JSON.stringify({ failed, retried, n: feedback.length }),
        );
        // A comment still on its way when the reader changes the answer: the
        // late reply does not end the new answer's round, and the form is empty.
        await answer('Yes');
        await settle();
        await tabs.waitForFunction(() => document.querySelector('.clearify-feedback-form'), { timeout: 5000 });
        await tabs.type('.clearify-feedback-comment', 'Clear steps.');
        commentDelay = 800;
        await tabs.click('.clearify-feedback-send');
        await answer('No');
        await settle();
        await new Promise((r) => setTimeout(r, 1200));
        commentDelay = 0;
        const late = await tabs.evaluate(() => ({
          form: !!document.querySelector('.clearify-feedback-form'),
          text: document.querySelector('.clearify-feedback-comment')?.value,
          label: document.querySelector('.clearify-feedback-label')?.textContent,
          status: document.querySelector('.clearify-feedback-status')?.textContent,
        }));
        expect(
          'a late comment reply does not close the form of a changed answer',
          late.form && late.text === '' && /missing or wrong/.test(late.label) && !/comment was sent/.test(late.status),
          JSON.stringify(late),
        );
        await tabs.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
        await tabs.waitForFunction(() => location.pathname === '/' && document.querySelector('.clearify-feedback'), { timeout: 5000 });
        expect('another page asks afresh', JSON.stringify((await fb()).pressed) === '["false","false"]', JSON.stringify(await fb()));
        expect('feedback raised no page error', tabErrors.length === 0, tabErrors.join('; '));
        await tabs.close();
      }
    } finally {
      await browser.close();
      server.close();
    }

  }

  if (runCanary) {
    // The hub canary on this hub, committed to git (no baseline: no network).
    const canary = join(dirname(cli), '..', 'scripts', 'hub-canary.mjs');
    write(join(ok.root, '.gitignore'), 'docs-dist\nnode_modules\n');
    const gitIn = (dir, ...args) =>
      execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, stdio: 'pipe' });
    gitIn(ok.root, 'init', '-q', '-b', 'main');
    gitIn(ok.root, 'add', '-A');
    gitIn(ok.root, 'commit', '-q', '-m', 'hub');
    // An installed node_modules in the hub checkout: the canary must write nothing into it.
    write(join(ok.root, 'node_modules', 'example-pkg', 'index.js'), '');
    // The fixture's own build above filled node_modules/.cache; start clean.
    rmSync(join(ok.root, 'node_modules', '.cache'), { recursive: true, force: true });
    if (part !== 'baseline') {
      const canaryOk = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline', 'none'], { encoding: 'utf-8' });
      expect('the hub canary passes on a hub the candidate builds', canaryOk.status === 0 && canaryOk.stdout.includes('hub canary: passed'), `${canaryOk.stdout}\n${canaryOk.stderr}`.slice(-1500));
      // --prebuild runs what the hub's CI runs before the build (a generated page).
      const pagesOf = (out) => Number(out.match(/info {2}(\d+) pages;/)?.[1] ?? NaN);
      const canaryPre = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline', 'none', '--prebuild', "printf -- '---\\ntitle: Generated\\n---\\n# Generated\\n' > docs/generated.md"], { encoding: 'utf-8' });
      expect('the canary runs --prebuild in its snapshot before the build', canaryPre.status === 0 && pagesOf(canaryPre.stdout) === pagesOf(canaryOk.stdout) + 1, `${canaryPre.stdout}\n${canaryPre.stderr}`.slice(-1500));
      const canaryPreFail = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline', 'none', '--prebuild', 'echo generator broke; exit 3'], { encoding: 'utf-8' });
      expect('a failing --prebuild fails the canary, with its output', canaryPreFail.status !== 0 && `${canaryPreFail.stdout}${canaryPreFail.stderr}`.includes('the prebuild command failed in the candidate snapshot') && `${canaryPreFail.stdout}${canaryPreFail.stderr}`.includes('generator broke'), `${canaryPreFail.stdout}\n${canaryPreFail.stderr}`.slice(-1500));
      const canaryPreLoud = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline', 'none', '--prebuild', "head -c 2000000 /dev/zero | tr '\\0' x"], { encoding: 'utf-8' });
      expect('a --prebuild with more than 1 MiB of output runs to its end', canaryPreLoud.status === 0, `${canaryPreLoud.stdout}\n${canaryPreLoud.stderr}`.slice(-1500));
      expect('the canary writes no cache into the hub checkout', !existsSync(join(ok.root, 'node_modules', '.cache')));
    }

    if (part !== 'canary') {
      // A baseline that builds one page more: the canary reports it as dropped.
      const fakeBaseline = join(work, 'baseline-cli.mjs');
      write(
        fakeBaseline,
        `import { spawnSync } from 'node:child_process';\nimport { mkdirSync, writeFileSync } from 'node:fs';\n` +
          `const r = spawnSync(process.execPath, [${JSON.stringify(cli)}, ...process.argv.slice(2)], { stdio: 'inherit' });\n` +
          `mkdirSync('docs-dist/retired', { recursive: true });\nwriteFileSync('docs-dist/retired/index.html', '');\nprocess.exit(r.status ?? 1);\n`,
      );
      const dropped = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline-cli', fakeBaseline], { encoding: 'utf-8' });
      expect('the canary fails on a page the baseline builds and the candidate drops', dropped.status === 1 && dropped.stdout.includes('- /retired') && /hub canary: FAILED, \d+ pages, compared with .*: 0 added, 1 dropped/.test(dropped.stdout), dropped.stdout.slice(-1500));
      const allowed = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline-cli', fakeBaseline, '--allow-removed', 'the retired page moved'], { encoding: 'utf-8' });
      expect('--allow-removed accepts dropped pages with a reason', allowed.status === 0 && allowed.stdout.includes('dropped pages accepted: the retired page moved'), allowed.stdout.slice(-1500));
      const broken = JSON.parse(readFileSync(join(ok.root, 'clearify.config.mjs'), 'utf-8').replace(/^export default /, '').replace(/;\s*$/, ''));
      broken.hub.projects[0] = { ...broken.hub.projects[0], source: { ...broken.hub.projects[0].source, path: 'docs/missing' } };
      write(join(ok.root, 'clearify.config.mjs'), `export default ${JSON.stringify(broken)};\n`);
      gitIn(ok.root, 'commit', '-q', '-am', 'break the tab');
      const canaryBroken = spawnSync(process.execPath, [canary, '--hub', ok.root, '--baseline', 'none'], { encoding: 'utf-8' });
      expect('the hub canary fails when the candidate cannot build the hub', canaryBroken.status === 1 && canaryBroken.stdout.includes('the candidate cannot build the hub'), canaryBroken.stdout.slice(-1500));
      gitIn(ok.root, 'reset', '-q', '--hard', 'HEAD~1');

      const check = spawnSync(process.execPath, [cli, 'check', '--public'], { cwd: ok.root, encoding: 'utf-8' });
      expect('check --public accepts the pre-rendered tab pages and API reference', check.status === 0, `${check.stdout}\n${check.stderr}`.slice(-1200));
      // A page outside every section and hub tab must still be reported: the wider
      // scan may not hide a stray page.
      write(join(out, 'stray-page', 'index.html'), '<html><body>stray</body></html>');
      write(join(out, 'shop-extra', 'index.html'), '<html><body>stray beside a tab</body></html>');
      const stray = spawnSync(process.execPath, [cli, 'check', '--public'], { cwd: ok.root, encoding: 'utf-8' });
      const strayOut = `${stray.stdout}\n${stray.stderr}`;
      expect('check --public still fails on a page outside every section and hub tab', stray.status !== 0 && strayOut.includes('/stray-page'), strayOut.slice(-1200));
      expect('a stray page whose path only starts like a tab path is reported too', strayOut.includes('/shop-extra'), strayOut.slice(-1200));

    }
  }

  if (runSite) {
    const missing = { ...shop, name: 'Missing Module', source: { ...shop.source, path: 'docs/nowhere' }, placement: { kind: 'tab', basePath: '/missing' }, openapi: undefined };
    const fails = hub('missing', [shop, missing]);
    expect('a tab with a missing docs path fails the build', fails.code !== 0 && /Hub tab "Missing Module"/.test(fails.out), `exit ${fails.code}`);
    expect('the failed build names the fix', /required": false/.test(fails.out));
    const failsCheck = spawnSync(process.execPath, [cli, 'check', '--public'], { cwd: fails.root, encoding: 'utf-8' });
    expect('check --public on the same hub exits non-zero with the reason', failsCheck.status !== 0 && /Check failed: Hub tab "Missing Module"/.test(`${failsCheck.stdout}${failsCheck.stderr}`));

    const siteSpec = hub('site-spec', [shop], { openapi: { spec: './missing-openapi.json' } });
    expect("a site's own openapi.spec that is missing fails the build", siteSpec.code !== 0 && /OpenAPI spec of openapi\.spec .* not found/.test(siteSpec.out), siteSpec.out.slice(-800));

    const optional = hub('optional', [shop, { ...missing, required: false }]);
    expect('the same tab with required: false is left out and the build passes', optional.code === 0 && /left out \(required: false\)/.test(optional.out), optional.out.slice(-800));
    expect('the left-out tab has no pages', !existsSync(join(optional.root, 'docs-dist', 'missing')));
  }
} finally {
  // KEEP_E2E=1 keeps the built hubs, to serve one for a browser check.
  if (!process.env.KEEP_E2E) rmSync(work, { recursive: true, force: true });
}

if (failed) process.exit(1);
console.log(`hub build e2e${part === 'all' ? '' : ` (${part})`}: all checks passed`);
