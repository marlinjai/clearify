#!/usr/bin/env node
// End-to-end proof of `clearify check --public`, run by `pnpm verify` after
// `pnpm build`. Builds a throwaway site with one invented name seeded into its
// public section and another into a draft section, then asserts:
//   1. the check fails and names the public entry, in pages, scripts and llms files;
//   2. the draft section's name never reaches the output, so a list holding only
//      that name passes;
//   3. the output never prints a term.
// Every name here is invented.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'clearify.js');
const root = mkdtempSync(join(tmpdir(), 'clearify-check-public-e2e-'));
let failed = false;

function run(args) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf-8' });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}

function isDir(f) {
  try { return statSync(f).isDirectory(); } catch { return false; }
}

function expect(label, ok, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`);
  if (!ok) failed = true;
}

try {
  mkdirSync(join(root, 'docs', 'public'), { recursive: true });
  mkdirSync(join(root, 'docs', 'internal'), { recursive: true });
  writeFileSync(join(root, 'docs', 'public', 'index.md'), '---\ntitle: Home\n---\n# Home\n\nWe build for Zorblax Trading. Read the [guide](./guide.md).\n');
  writeFileSync(join(root, 'docs', 'public', 'guide.md'), '---\ntitle: Guide\n---\n# Guide\n\nNothing to see.\n');
  writeFileSync(join(root, 'docs', 'public', 'blorptech-story.md'), '---\ntitle: A story\n---\n# A story\n\nAn anonymous story.\n');
  // A page of long unbreakable words, like a generated API reference has.
  writeFileSync(
    join(root, 'docs', 'public', 'long-words.md'),
    '---\ntitle: Long words\n---\n# createExampleShopSessionMiddlewareWithRetries\n\n' +
      '## TEMPLATE_LIST_ARCHIVE_OPERATIONS_FOR_EXAMPLE_SHOP\n\n' +
      'Call `shop.example.org/<company>/<host>/<call>/<another-long-segment>` with `acr_values=http://schemas.example.org/ac/classes/very/long/value` ' +
      'and the digest `sha256-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`.\n\n' +
      '- A list item with `averyveryveryverylongidentifierwithoutanybreakopportunityatall_inside_code`\n' +
      '- A link [https://shop.example.org/a/very/long/address/without/any/break/opportunity](https://shop.example.org/)\n\n' +
      '| Name | Value |\n|---|---|\n| `averyveryveryverylongidentifierwithoutanybreakopportunityinatable` | `another_long_unbreakable_value_in_a_table_cell` |\n',
  );
  // A table of prose with a long address, as a product overview has.
  writeFileSync(
    join(root, 'docs', 'public', 'parts.md'),
    '---\ntitle: Parts\n---\n# Parts\n\n| Part | For | Where |\n| --- | --- | --- |\n' +
      '| **The dashboard** | People who write and send mail | [app.example.com](https://app.example.com) |\n' +
      '| **The API** | Developers whose backend sends mail or keeps contacts in sync | `https://api.example.com/v1`, with `@example/sdk` |\n' +
      '| **The packages** | Developers who want the editor inside their own app | `@example/editor` on npm |\n',
  );
  writeFileSync(join(root, 'docs', 'internal', 'notes.md'), '---\ntitle: Notes\nsummary: Invented internal notes.\n---\n# Notes\n\nQuuxcorp is the pilot.\n');
  writeFileSync(
    join(root, 'clearify.config.mjs'),
    "export default { name: 'E2E', favicon: './brand/tab.png', siteUrl: 'https://public-e2e.example.org', internal: { siteUrl: 'https://internal.example.com' }, redirects: [{ from: '/roadmap', to: '/' }, { from: '/old/*', to: '/guide', status: 302 }], sections: [" +
      "{ label: 'Docs', docsDir: './docs/public' }," +
      "{ label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true }] };\n",
  );
  mkdirSync(join(root, 'brand'), { recursive: true });
  writeFileSync(join(root, 'brand', 'tab.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  writeFileSync(join(root, 'both.txt'), 'client:zörblax\nclient:QUUXCORP\n');
  writeFileSync(join(root, 'draft-only.txt'), 'client:quuxcorp\n');
  writeFileSync(join(root, 'empty.txt'), '# nothing\n');
  writeFileSync(join(root, 'path-and-regex.txt'), '\uFEFFclient:blorptech\r\nhost:re:public-e2e\\.example\\.org\r\n');

  // `clearify check` (links): a "./page.md" link resolves like a browser does.
  const links = run(['check']);
  expect('a relative ./page.md link is not reported as broken', links.code === 0 && links.out.includes('No broken links found'), links.out);
  writeFileSync(join(root, 'docs', 'public', 'guide.md'), '---\ntitle: Guide\n---\n# Guide\n\nSee [missing](./missing.md).\n');
  const broken = run(['check']);
  expect('a link to a missing page is reported', broken.code === 1 && broken.out.includes('./missing.md'), broken.out);
  writeFileSync(join(root, 'docs', 'public', 'guide.md'), '---\ntitle: Guide\n---\n# Guide\n\nNothing to see.\n');
  // A folder page links from its folder; a code block and a module: link are
  // not checked in the sources (module links are checked in the built site).
  mkdirSync(join(root, 'docs', 'public', 'sub'), { recursive: true });
  writeFileSync(join(root, 'docs', 'public', 'sub', 'index.md'), '---\ntitle: Sub\n---\n# Sub\n\nSee [the page](./page.md) and [storage](module:storage/quickstart).\n\n```md\n[an example](./not-a-page.md)\n```\n');
  writeFileSync(join(root, 'docs', 'public', 'sub', 'page.md'), '---\ntitle: Page\n---\n# Page\n');
  // A folder named "index" (TypeDoc writes reference/<package>/index/index.md):
  // its index.md links from that folder too.
  mkdirSync(join(root, 'docs', 'public', 'sub', 'index', 'classes'), { recursive: true });
  writeFileSync(join(root, 'docs', 'public', 'sub', 'index', 'index.md'), '---\ntitle: Package\n---\n# Package\n\n[Client](classes/Client.md)\n');
  writeFileSync(join(root, 'docs', 'public', 'sub', 'index', 'classes', 'Client.md'), '---\ntitle: Client\n---\n# Client\n');
  // A README.md in that folder is a page of its own (/sub/index/README), so its links start in the folder too.
  writeFileSync(join(root, 'docs', 'public', 'sub', 'index', 'README.md'), '---\ntitle: Package readme\n---\n# Package readme\n\n[Client](./classes/Client.md)\n');
  // README.md is a page of its own (/sub/README), so its links start in /sub
  // like any page's. A ```` fence holds a ``` line; a ```js line inside a
  // fence does not close it; a ~~~ fence holds ``` too.
  writeFileSync(
    join(root, 'docs', 'public', 'sub', 'README.md'),
    '---\ntitle: Readme\n---\n# Readme\n\n[the page](./page.md)\n\n````md\n```\n[a](./gone-1.md)\n```\n[b](./gone-2.md)\n````\n\n```\n```js\n[c](./gone-3.md)\n```\n\n~~~\n```\n[d](./gone-4.md)\n~~~\n',
  );
  const folder = run(['check']);
  expect('a folder page and a README link from their folder; code blocks and module: links are skipped', folder.code === 0 && folder.out.includes('No broken links found'), folder.out);
  // After a fence that closes, links are checked again.
  writeFileSync(join(root, 'docs', 'public', 'sub', 'page.md'), '---\ntitle: Page\n---\n# Page\n\n```\nx\n```\n\n[after](./after-the-fence.md)\n');
  const after = run(['check']);
  expect('a link after a closed code block is checked', after.code === 1 && after.out.includes('./after-the-fence.md'), after.out);
  // An overview page: the template's fields are required, and the body does
  // not repeat its title or sections.
  writeFileSync(
    join(root, 'docs', 'public', 'sub', 'index.md'),
    '---\ntitle: Sub\nlayout: overview\nsummary: What it is.\nquickstart: ./page.md\nreference: ./page.md\nfeatures:\n  - title: A thing\n---\nAn intro line.\n\n# Sub\n\n## Features\n',
  );
  const overview = run(['check', '--frontmatter']);
  expect(
    'clearify check names what an overview page misses or repeats',
    overview.code === 1 &&
      ['audience', 'access', 'features[0].href'].every((f) => new RegExp(`sub/index\\.md\\s+${f.replace(/[[\]]/g, '\\$&')}\\s+ERROR`).test(overview.out)) &&
      overview.out.includes('"# Sub": an overview page') &&
      overview.out.includes('"## Features" would share an id with the overview\'s own section') &&
      overview.out.includes('"An intro line.": an overview page\'s body starts with a ## section'),
    overview.out,
  );
  writeFileSync(join(root, 'docs', 'public', 'sub', 'index.md'), '---\ntitle: Sub\nlayout: hero\n---\n## Sub\n');
  const badLayout = run(['check', '--frontmatter']);
  expect('an unknown layout is an error', badLayout.code === 1 && badLayout.out.includes('invalid value "hero" (allowed: overview)'), badLayout.out);
  rmSync(join(root, 'docs', 'public', 'sub'), { recursive: true });

  const build = run(['build']);
  expect('the site builds', build.code === 0, build.out.slice(-2000));

  const homeHtml = readFileSync(join(root, 'docs-dist', 'index.html'), 'utf-8');
  const fav = homeHtml.match(/<link rel="icon" type="image\/png" href="(\/_clearify\/favicon-[0-9a-f]{8}\.png)" \/>/)?.[1];
  expect('the favicon option ships the file and replaces the default icon', !!fav && existsSync(join(root, 'docs-dist', fav)) && !homeHtml.includes('font-size=\'90\''), homeHtml.match(/<link rel="icon"[^>]*>/)?.[0]);
  expect('a site in auto mode sets its theme in <head> before the first paint', /<meta charset="UTF-8" \/>\s*<script>\(function\(\)\{var t=null;try\{t=localStorage\.getItem\('clearify-theme'\)/.test(homeHtml));
  expect('a site in auto mode keeps its theme toggle', homeHtml.includes('aria-label="Dark mode"'));
  expect('a site without a hub renders no product switcher', !homeHtml.includes('clearify-product-switcher'));
  expect('404.html is in the output and passes as a public page', existsSync(join(root, 'docs-dist', '404.html')));

  // At a phone width a page of long words does not scroll sideways, while a
  // table keeps scrolling inside its own frame.
  const dist = join(root, 'docs-dist');
  const server = createServer((req, res) => {
    const clean = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\.\.+/g, '');
    const file = isDir(join(dist, clean)) ? join(dist, clean, 'index.html') : join(dist, clean);
    if (!existsSync(file)) { res.statusCode = 404; res.end(); return; }
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream';
    res.setHeader('content-type', type);
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/long-words/`, { waitUntil: 'networkidle0' });
    const m = await page.evaluate(() => {
      const wrap = document.querySelector('.clearify-prose table')?.parentElement;
      return { page: document.documentElement.scrollWidth, h1: document.querySelector('.clearify-prose h1')?.textContent, tableScrolls: wrap ? wrap.scrollWidth > wrap.clientWidth : null };
    });
    expect('a page of long words fits a 390 pixel screen', m.page <= 390 && m.h1 === 'createExampleShopSessionMiddlewareWithRetries', JSON.stringify(m));
    expect('a wide table still scrolls in its own frame', m.tableScrolls === true, JSON.stringify(m));
    // A table of prose at 390: no column is squeezed to a word per line, the
    // table scrolls in its frame, and an edge shadow shows that it does.
    const tableAt = async (width) => {
      await page.setViewport({ width, height: 844 });
      await page.goto(`http://127.0.0.1:${server.address().port}/parts/`, { waitUntil: 'networkidle0' });
      return page.evaluate(() => {
        const wrap = document.querySelector('.clearify-table-wrap');
        const cells = [...wrap.querySelectorAll('th, td')].map((c) => c.getBoundingClientRect().width);
        return {
          page: document.documentElement.scrollWidth,
          scrolls: wrap.scrollWidth > wrap.clientWidth,
          narrowest: Math.round(Math.min(...cells)),
          // The "For" column: prose, which must not wrap a word per line.
          prose: Math.round(wrap.querySelector('tbody td:nth-child(2)').getBoundingClientRect().width),
          shadows: (getComputedStyle(wrap).backgroundImage.match(/gradient/g) || []).length,
        };
      });
    };
    const phone = await tableAt(390);
    expect('a prose table at 390: columns keep a readable width and the frame scrolls', phone.page <= 390 && phone.scrolls && phone.narrowest >= 90 && phone.prose >= 200, JSON.stringify(phone));
    expect('a scrolling table shows edge shadows', phone.shadows === 4, JSON.stringify(phone));
    const desk = await tableAt(1440);
    expect('the same table fits at 1440 without scrolling', !desk.scrolls, JSON.stringify(desk));
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/long-words/`, { waitUntil: 'networkidle0' });
    // Search on a site without products: one index, no product buttons.
    await page.keyboard.press('/');
    await page.waitForSelector('input[role="combobox"]');
    await page.keyboard.type('createExample');
    await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length > 0, { timeout: 5000 }).catch(() => {});
    const found = await page.$$eval('[role="option"]', (els) => els.map((e) => e.textContent));
    const scopes = await page.$$('.clearify-search-scope');
    expect('search on a site without products finds a page and shows no product buttons', found.some((t) => t.includes('createExampleShopSessionMiddlewareWithRetries')) && scopes.length === 0, JSON.stringify(found));
    const narrow = await page.evaluate(() => document.querySelector('[role="dialog"]').getBoundingClientRect().right <= 390);
    expect('the search dialog fits a 390 pixel screen', narrow);
  } finally {
    await browser.close();
    server.close();
  }

  const built = run(['check', '--built']);
  expect('check --built passes on a built site', built.code === 0 && built.out.includes('none broken'), built.out);
  const guideHtml = join(root, 'docs-dist', 'guide', 'index.html');
  const guideBefore = readFileSync(guideHtml, 'utf-8');
  writeFileSync(guideHtml, guideBefore.replace('</body>', '<a href="/#no-such-anchor">x</a><a href="/nowhere">y</a></body>'));
  const builtBroken = run(['check', '--built', 'docs-dist']);
  expect('check --built fails on a missing anchor and page, naming both', builtBroken.code === 1 && builtBroken.out.includes('/#no-such-anchor  (no such anchor on the page)') && builtBroken.out.includes('/nowhere  (no such page or file)'), builtBroken.out);
  writeFileSync(guideHtml, guideBefore);
  const builtNone = run(['check', '--built', 'no-such-dir']);
  expect('check --built without a build says to build first', builtNone.code === 1 && builtNone.out.includes('Run `clearify build` first'), builtNone.out);

  let redirects = '';
  try { redirects = readFileSync(join(root, 'docs-dist', '_redirects'), 'utf-8'); } catch {}
  expect('the build writes the configured redirects', redirects === '/roadmap / 301\n/old/* /guide 302\n', JSON.stringify(redirects));

  const both = run(['check', '--public', '--deny-file', 'both.txt']);
  expect('a public page with a blocked name fails the check', both.code === 1, both.out);
  expect('the public name is found in a page', /index\.html:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the public name is found in llms-full.txt', /llms-full\.txt:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the public name is found in a script', /assets\/[^ ]+\.js:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the draft section name is never in the output', !both.out.includes('entry #2'), both.out);
  expect('no term is printed', !/zorblax|zörblax|quuxcorp/i.test(both.out), both.out);
  expect('every page comes from a public section', both.out.includes('every page in ./docs-dist comes from a public section'), both.out);

  const pathRegex = run(['check', '--public', '--deny-file', 'path-and-regex.txt']);
  expect('a blocked name in a page path fails, redacted', pathRegex.code === 1 && /\[blocked\]\/index\.html \(file path\) {2}entry #1 \(client\)/.test(pathRegex.out), pathRegex.out);
  expect('a regular expression entry is found in the sitemap', /sitemap\.xml:\d+ {2}entry #2 \(host\)/.test(pathRegex.out), pathRegex.out);
  expect('neither the name nor the expression is printed', !/blorptech|public-e2e/i.test(pathRegex.out), pathRegex.out);

  const draftOnly = run(['check', '--public', '--deny-file', 'draft-only.txt']);
  expect('a name that lives only in a draft section passes', draftOnly.code === 0, draftOnly.out);

  const empty = run(['check', '--public', '--deny-file', 'empty.txt']);
  expect('an empty deny list fails instead of passing silently', empty.code === 1, empty.out);

  const missing = run(['check', '--public', '--deny-file', 'nope.txt']);
  expect('a missing deny file fails', missing.code === 1, missing.out);

  rmSync(join(root, 'docs-dist', 'index.html'));
  const noHome = run(['check', '--public', '--deny-file', 'draft-only.txt']);
  expect('an output folder without its home page fails', noHome.code === 1 && noHome.out.includes('has no index.html'), noHome.out);
  writeFileSync(join(root, 'docs-dist', 'index.html'), '<h1>Home</h1>');

  const stray = join(root, 'docs-dist', 'internal', 'notes');
  mkdirSync(stray, { recursive: true });
  writeFileSync(join(stray, 'index.html'), '<h1>Notes</h1>');
  const strayRun = run(['check', '--public']);
  expect('a page from a draft section in the output fails', strayRun.code === 1 && strayRun.out.includes('/internal/notes'), strayRun.out);

  // The internal build: drafts included, kept out of the public folder, noindex.
  rmSync(join(root, 'docs-dist', 'internal'), { recursive: true, force: true });
  const internalBuild = run(['build', '--internal']);
  expect('the internal build succeeds and warns it needs a sign-in', internalBuild.code === 0 && internalBuild.out.includes('behind a sign-in'), internalBuild.out.slice(-1500));
  const iDir = join(root, 'docs-dist-internal');
  const iNotes = join(iDir, 'internal', 'notes', 'index.html');
  expect('the internal build has the draft section page', existsSync(iNotes));
  const iHtml = existsSync(iNotes) ? readFileSync(iNotes, 'utf-8') : '';
  const iHome = existsSync(join(iDir, 'index.html')) ? readFileSync(join(iDir, 'index.html'), 'utf-8') : '';
  expect('every internal page is noindex', iHtml.includes('name="robots" content="noindex, nofollow"') && iHome.includes('noindex, nofollow'));
  expect('internal canonical links never point at the public site', !iHtml.includes('public-e2e.example.org') && iHtml.includes('https://internal.example.com/internal/notes'), iHtml.match(/<link rel="canonical"[^>]*>/)?.[0] ?? '');
  const jsText = (dir) => {
    const assets = join(dir, 'assets');
    return existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(assets, f), 'utf-8')).join('\n') : '';
  };
  expect('the internal scripts never name the public address', !jsText(iDir).includes('public-e2e.example.org'));
  expect('the public scripts never name the internal address', !jsText(join(root, 'docs-dist')).includes('internal.example.com'));
    expect('robots.txt disallows everything', existsSync(join(iDir, 'robots.txt')) && readFileSync(join(iDir, 'robots.txt'), 'utf-8').includes('Disallow: /'));
  expect('no sitemap and no llms files in the internal build', !existsSync(join(iDir, 'sitemap.xml')) && !existsSync(join(iDir, 'llms.txt')) && !existsSync(join(iDir, 'llms-full.txt')));
  expect('the internal build writes nothing into the public output', !existsSync(join(root, 'docs-dist', 'internal')));

  writeFileSync(
    join(root, 'clearify.config.mjs'),
    "export default { name: 'E2E', siteUrl: 'https://public-e2e.example.org', internal: { outDir: './docs-dist/internal-copy' } };\n",
  );
  const nested = run(['build', '--internal']);
  expect('an internal outDir inside the public outDir is refused', nested.code !== 0 && nested.out.includes('must not be, contain or sit inside outDir'), nested.out.slice(-800));
} finally {
  rmSync(root, { recursive: true, force: true });
}

// Links into the site's own API reference are not files, but they are not
// broken; an address that only starts like the reference's still is.
{
  const api = mkdtempSync(join(tmpdir(), 'clearify-api-links-e2e-'));
  try {
    mkdirSync(join(api, 'docs', 'public'), { recursive: true });
    writeFileSync(join(api, 'package.json'), '{"name":"example-shop","private":true}\n');
    writeFileSync(join(api, 'docs', 'public', 'openapi.json'), '{"openapi":"3.0.0","info":{"title":"Example Shop","version":"1"},"paths":{}}\n');
    writeFileSync(join(api, 'clearify.config.mjs'), "export default { name: 'Example Shop', generateLlmsTxt: false, openapi: { spec: './docs/public/openapi.json', basePath: '/shop/api-reference' } };\n");
    writeFileSync(
      join(api, 'docs', 'public', 'index.md'),
      '---\ntitle: Example Shop\n---\n# Example Shop\n\nSee the [API reference](/shop/api-reference), [an operation](/shop/api-reference/orders/list-orders), ' +
        'the [spec](/shop/api-reference/openapi.json) and [a wrong one](/shop/api-referencex).\n',
    );
    const r = spawnSync(process.execPath, [cli, 'check'], { cwd: api, encoding: 'utf-8' });
    const out = `${r.stdout}\n${r.stderr}`;
    expect('links into the site API reference are not reported broken', out.includes('Found 1 broken link') && !/\/shop\/api-reference(\/|\)|\s|$)/m.test(out.split('broken link')[1] ?? ''), out.slice(-1200));
    expect('an address that only starts like the reference is still broken', r.status !== 0 && out.includes('/shop/api-referencex'), out.slice(-1200));
  } finally {
    rmSync(api, { recursive: true, force: true });
  }
}

// A new project: `clearify init` and then `clearify build` must work as the
// quick start says, and init's --no-* options must be honoured.
for (const flags of [[], ['--no-internal', '--no-claude-rules']]) {
  const fresh = mkdtempSync(join(tmpdir(), 'clearify-init-e2e-'));
  const inFresh = (args) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: fresh, encoding: 'utf-8' });
    return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
  };
  const label = flags.length ? `init ${flags.join(' ')}` : 'init';
  try {
    writeFileSync(join(fresh, 'package.json'), '{"name":"example-shop","private":true}\n');
    const made = inFresh(['init', ...flags]);
    expect(`${label}: succeeds`, made.code === 0, made.out.slice(-800));
    const skipped = flags.length > 0;
    expect(`${label}: docs/internal ${skipped ? 'skipped' : 'created'}`, existsSync(join(fresh, 'docs', 'internal')) !== skipped);
    expect(`${label}: AI agent rules ${skipped ? 'skipped' : 'created'}`, existsSync(join(fresh, '.claude', 'rules', 'clearify-docs.md')) !== skipped);
    const built = inFresh(['build']);
    expect(`${label}: the scaffolded project builds`, built.code === 0 && existsSync(join(fresh, 'docs-dist', 'index.html')), built.out.slice(-800));
    if (!skipped) {
      // A frontmatter YAML cannot read: check reports it on its page, and the
      // build stops naming the file and line, never with a parser stack trace.
      writeFileSync(join(fresh, 'docs', 'public', 'broken.md'), '---\ntitle: Broken\nsummary: A shop at shop.example.com: orders.\n---\n\n# Broken\n');
      const checked = inFresh(['check']);
      expect('check reports a frontmatter YAML cannot read, on its page', checked.code !== 0 && /broken\.md[\s\S]*frontmatter is not valid YAML \(line 3\)/.test(checked.out) && !checked.out.includes('YAMLException'), checked.out.slice(-1200));
      const failedBuild = inFresh(['build']);
      expect('build stops on it with the file and line', failedBuild.code !== 0 && /broken\.md: the frontmatter is not valid YAML \(line 3\)/.test(failedBuild.out) && !failedBuild.out.includes('at generateError'), failedBuild.out.slice(-1200));
    }
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
}

if (failed) {
  console.error('\ncheck --public end-to-end: FAILED');
  process.exit(1);
}
console.log('\ncheck --public end-to-end: passed');
