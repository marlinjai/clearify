#!/usr/bin/env node
// End-to-end proof of `clearify check --public`, run by `pnpm verify` after
// `pnpm build`. Builds a throwaway site with one invented name seeded into its
// public section and another into a draft section, then asserts:
//   1. the check fails and names the public entry, in pages, scripts and llms files;
//   2. the draft section's name never reaches the output, so a list holding only
//      that name passes;
//   3. the output never prints a term.
// Every name here is invented.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'clearify.js');
const root = mkdtempSync(join(tmpdir(), 'clearify-check-public-e2e-'));
let failed = false;

function run(args) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf-8' });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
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

  const build = run(['build']);
  expect('the site builds', build.code === 0, build.out.slice(-2000));

  const homeHtml = readFileSync(join(root, 'docs-dist', 'index.html'), 'utf-8');
  const fav = homeHtml.match(/<link rel="icon" type="image\/png" href="(\/_clearify\/favicon-[0-9a-f]{8}\.png)" \/>/)?.[1];
  expect('the favicon option ships the file and replaces the default icon', !!fav && existsSync(join(root, 'docs-dist', fav)) && !homeHtml.includes('font-size=\'90\''), homeHtml.match(/<link rel="icon"[^>]*>/)?.[0]);
  expect('a site in auto mode sets its theme in <head> before the first paint', /<meta charset="UTF-8" \/>\s*<script>\(function\(\)\{var t=null;try\{t=localStorage\.getItem\('clearify-theme'\)/.test(homeHtml));
  expect('a site in auto mode keeps its theme toggle', homeHtml.includes('aria-label="Dark mode"'));
  expect('a site without a hub renders no product switcher', !homeHtml.includes('clearify-product-switcher'));
  expect('404.html is in the output and passes as a public page', existsSync(join(root, 'docs-dist', '404.html')));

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

if (failed) {
  console.error('\ncheck --public end-to-end: FAILED');
  process.exit(1);
}
console.log('\ncheck --public end-to-end: passed');
