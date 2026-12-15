#!/usr/bin/env node
// End-to-end proof of `clearify check --public`, run by `pnpm verify` after
// `pnpm build`. Builds a throwaway site with one invented name seeded into its
// public section and another into a draft section, then asserts:
//   1. the check fails and names the public entry, in pages, scripts and llms files;
//   2. the draft section's name never reaches the output, so a list holding only
//      that name passes;
//   3. the output never prints a term.
// Every name here is invented.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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
  writeFileSync(join(root, 'docs', 'public', 'index.md'), '---\ntitle: Home\n---\n# Home\n\nWe build for Zorblax Trading.\n');
  writeFileSync(join(root, 'docs', 'public', 'guide.md'), '---\ntitle: Guide\n---\n# Guide\n\nNothing to see.\n');
  writeFileSync(join(root, 'docs', 'internal', 'notes.md'), '---\ntitle: Notes\n---\n# Notes\n\nQuuxcorp is the pilot.\n');
  writeFileSync(
    join(root, 'clearify.config.mjs'),
    "export default { name: 'E2E', siteUrl: 'https://docs.example.com', sections: [" +
      "{ label: 'Docs', docsDir: './docs/public' }," +
      "{ label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true }] };\n",
  );
  writeFileSync(join(root, 'both.txt'), 'client:zörblax\nclient:QUUXCORP\n');
  writeFileSync(join(root, 'draft-only.txt'), 'client:quuxcorp\n');
  writeFileSync(join(root, 'empty.txt'), '# nothing\n');

  const build = run(['build']);
  expect('the site builds', build.code === 0, build.out.slice(-2000));

  const both = run(['check', '--public', '--deny-file', 'both.txt']);
  expect('a public page with a blocked name fails the check', both.code === 1, both.out);
  expect('the public name is found in a page', /index\.html:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the public name is found in llms-full.txt', /llms-full\.txt:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the public name is found in a script', /assets\/[^ ]+\.js:\d+ {2}entry #1 \(client\)/.test(both.out), both.out);
  expect('the draft section name is never in the output', !both.out.includes('entry #2'), both.out);
  expect('no term is printed', !/zorblax|zörblax|quuxcorp/i.test(both.out), both.out);
  expect('every page comes from a public section', both.out.includes('every page in ./docs-dist comes from a public section'), both.out);

  const draftOnly = run(['check', '--public', '--deny-file', 'draft-only.txt']);
  expect('a name that lives only in a draft section passes', draftOnly.code === 0, draftOnly.out);

  const empty = run(['check', '--public', '--deny-file', 'empty.txt']);
  expect('an empty deny list fails instead of passing silently', empty.code === 1, empty.out);

  const missing = run(['check', '--public', '--deny-file', 'nope.txt']);
  expect('a missing deny file fails', missing.code === 1, missing.out);

  const stray = join(root, 'docs-dist', 'internal', 'notes');
  mkdirSync(stray, { recursive: true });
  writeFileSync(join(stray, 'index.html'), '<h1>Notes</h1>');
  const strayRun = run(['check', '--public']);
  expect('a page from a draft section in the output fails', strayRun.code === 1 && strayRun.out.includes('/internal/notes'), strayRun.out);
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failed) {
  console.error('\ncheck --public end-to-end: FAILED');
  process.exit(1);
}
console.log('\ncheck --public end-to-end: passed');
