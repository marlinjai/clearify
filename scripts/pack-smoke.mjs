#!/usr/bin/env node
// Release smoke test: packs Clearify as npm would publish it, installs the
// tarball into a fresh site outside this repository, and builds that site.
// A file the package needs but does not ship (package.json "files") fails
// here instead of in every site after the release (2.8.0 broke this way).
// Run after `pnpm build`; the release workflow runs it before publishing.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'clearify-pack-smoke-'));
let failed = false;

function expect(label, ok, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`);
  if (!ok) failed = true;
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

try {
  execFileSync('npm', ['pack', '--pack-destination', work], { cwd: repo, stdio: 'pipe' });
  const tarball = readdirSync(work).find((f) => f.endsWith('.tgz'));
  if (!tarball) throw new Error('npm pack wrote no tarball');

  // An invented site that uses the features whose source ships as TSX: the
  // theme with a primary colour, the admin panel's modules, headings, a logo.
  const site = join(work, 'site');
  write(join(site, 'package.json'), JSON.stringify({ name: 'example-site', private: true, type: 'module' }));
  write(join(site, 'assets', 'mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  write(join(site, 'docs', 'index.md'), '---\ntitle: Example Docs\n---\n# Example Docs\n\n## Install\n\nText.\n');
  write(
    join(site, 'clearify.config.mjs'),
    `export default ${JSON.stringify({
      name: 'Example Docs',
      siteUrl: 'https://docs.example.org',
      docsDir: './docs',
      theme: { primaryColor: '#52FFA5', mode: 'dark' },
      logo: { light: './assets/mark.svg' },
    })};\n`,
  );

  const install = spawnSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', join(work, tarball)], {
    cwd: site,
    encoding: 'utf-8',
  });
  expect('the packed tarball installs', install.status === 0, `${install.stdout}\n${install.stderr}`.slice(-2000));

  if (install.status === 0) {
    const bin = join(site, 'node_modules', '.bin', 'clearify');
    const build = spawnSync(bin, ['build'], { cwd: site, encoding: 'utf-8' });
    expect('a fresh site builds with the packed package', build.status === 0, `${build.stdout}\n${build.stderr}`.slice(-3000));
    const html = join(site, 'docs-dist', 'index.html');
    expect('the site is pre-rendered', existsSync(html) && readFileSync(html, 'utf-8').includes('id="install"'));
  }
} catch (err) {
  expect('pack smoke test ran', false, err instanceof Error ? err.message : String(err));
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(failed ? 'pack smoke: FAILED' : 'pack smoke: all checks passed');
process.exit(failed ? 1 : 0);
