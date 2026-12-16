#!/usr/bin/env node
// Hub canary: builds a real hub with this checkout's Clearify (the release
// candidate) and with the published release, then compares the pages each
// produced. Run it before merging a change that alters what a hub builds or
// refuses (see "Hub canary" in AGENTS.md); it fails when the candidate cannot
// build the hub, when `check --public` fails, or when a page the published
// release builds is missing.
//
//   pnpm build && pnpm hub-canary --hub <hub checkout> [--ref <git ref>]
//     [--baseline installed | <npm version or tag> | none]  (default installed:
//      the Clearify the hub's lockfile pins at --ref, the one its deploy runs)
//     [--allow-removed '<why the missing pages are intended>'] [--keep]
//
// The hub is read with `git archive`, so only committed files of --ref count
// (default HEAD; use origin/main after a fetch for what the hub deploys; files
// marked export-ignore in its .gitattributes are left out). Its git sources
// are cloned with your own git credentials into a fresh cache per build
// (CLEARIFY_HUB_CACHE_DIR), so neither a stale cache nor the other build hides
// a refusal. Nothing is written into the hub checkout: each snapshot installs
// its own packages from the hub's lockfile at that ref (pnpm install, scripts
// skipped), so the baseline is exactly the Clearify the hub deploys.
//
//   --baseline-cli <path> builds the baseline with a Clearify CLI file instead
//   of an npm release (used by the tests).
import { mkdtempSync, mkdirSync, rmSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative, sep, isAbsolute } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'bin', 'clearify.js');

function parseArgs(argv) {
  const opts = { ref: 'HEAD', baseline: 'installed', keep: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--hub') opts.hub = value();
    else if (a === '--ref') opts.ref = value();
    else if (a === '--baseline') opts.baseline = value();
    else if (a === '--baseline-cli') opts.baselineCli = resolve(value());
    else if (a === '--allow-removed') opts.allowRemoved = value();
    else if (a === '--keep') opts.keep = true;
    else throw new Error(`unknown argument ${a}`);
  }
  opts.hub ??= process.env.CLEARIFY_HUB_CANARY;
  if (!opts.hub) throw new Error('name the hub checkout with --hub <dir> (or CLEARIFY_HUB_CANARY)');
  return opts;
}

/** Every pre-rendered route of a build output, as "/path". */
export function routesOf(outDir) {
  const routes = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'index.html') {
        const rel = relative(outDir, dir).split(sep).join('/');
        routes.add(rel ? `/${rel}` : '/');
      }
    }
  };
  walk(outDir);
  return routes;
}

function run(label, command, args, cwd, env = {}) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf-8', env: { ...process.env, CI: '1', ...env } });
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  return { ok: r.status === 0, out, label };
}

/** A copy of the hub at `ref`, with its own node_modules folder. */
function snapshot(hub, ref, work, name) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  const archive = execFileSync('git', ['-C', hub, 'archive', '--format=tar', ref], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', dir], { input: archive });
  if (existsSync(join(dir, 'package.json'))) {
    // Install from the hub's lockfile at this ref, so the baseline is the
    // Clearify the hub's deploy runs and the build's packages match it.
    const frozen = existsSync(join(dir, 'pnpm-lock.yaml')) ? ['--frozen-lockfile'] : [];
    const install = run('install', 'pnpm', ['install', '--ignore-scripts', ...frozen], dir);
    if (!install.ok) throw new Error(`pnpm install failed in the hub snapshot:\n${install.out.slice(-2000)}`);
  }
  return { dir, env: { CLEARIFY_HUB_CACHE_DIR: join(work, `${name}-clones`) } };
}

/** The output folder a build reported ("Output in docs-dist/"). */
/**
 * Internal links and sources in the built HTML that name no file of the
 * output: "/x" must be a file, or a folder with index.html. Relative ones are
 * read against the page's folder, as a browser does at "/x/". Fragments and
 * queries are ignored; external, protocol-relative and data addresses skipped.
 */
const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

/** The entities React writes into attribute values. */
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
    if (name[0] === '#') {
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

export function brokenLinksOf(outDir) {
  const broken = [];
  const exists = (urlPath) => {
    const rel = urlPath.replace(/^\/+/, '');
    const full = join(outDir, ...rel.split('/'));
    const inside = relative(outDir, full);
    if (inside.startsWith('..') || isAbsolute(inside)) return false;
    try {
      const stat = statSync(full);
      return stat.isFile() || existsSync(join(full, 'index.html'));
    } catch {
      return existsSync(`${full}.html`);
    }
  };
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) {
        const rel = relative(outDir, full).split(sep).join('/');
        // A page at /x/index.html is served at /x/, so links resolve from there.
        const folder = relative(outDir, dir).split(sep).join('/');
        const pageDir = folder ? `/${folder}/` : '/';
        const page = `/${rel}`;
        const html = readFileSync(full, 'utf-8').replace(/<script\b[\s\S]*?<\/script>/gi, '');
        for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
          const raw = decodeEntities(m[1]);
          if (!raw || raw.startsWith('#') || raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
          const path = raw.split(/[?#]/)[0];
          if (!path) continue;
          // Resolved still encoded, then decoded once (a file "c#.png" is
          // linked as "c%23.png").
          const target = new URL(path, `http://site${pageDir}`).pathname;
          let resolved = target;
          try {
            resolved = decodeURIComponent(target);
          } catch {
            // keep it
          }
          if (!exists(resolved)) broken.push({ page, link: raw });
        }
      }
    }
  };
  walk(outDir);
  return broken;
}

export function outDirOf(out, cwd) {
  const m = out.match(/Output in (.+?)\/?\s*$/m);
  if (!m) throw new Error(`the build did not say where it wrote its output:\n${out.slice(-800)}`);
  return resolve(cwd, m[1].trim());
}

export function warnings(out) {
  return out.split('\n').filter((l) => l.includes('⚠')).map((l) => l.trim());
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const hub = resolve(opts.hub);
  if (!existsSync(join(cli, '..', '..', 'dist', 'node', 'cli', 'index.js'))) {
    throw new Error('run `pnpm build` first: the canary uses this checkout\'s dist/');
  }
  const work = mkdtempSync(join(tmpdir(), 'clearify-hub-canary-'));
  let failed = false;
  let compared = 'not compared';
  const fail = (msg) => {
    console.log(`FAIL  ${msg}`);
    failed = true;
  };
  try {
    console.log(`hub canary: ${hub} at ${opts.ref}`);

    const candidate = snapshot(hub, opts.ref, work, 'candidate');
    const candidateDir = candidate.dir;
    const build = run('candidate build', process.execPath, [cli, 'build'], candidateDir, candidate.env);
    if (!build.ok) {
      fail(`the candidate cannot build the hub:\n${build.out.slice(-3000)}`);
      return { failed, compared };
    }
    console.log('pass  the candidate builds the hub');
    const check = run('check --public', process.execPath, [cli, 'check', '--public'], candidateDir, candidate.env);
    if (check.ok) console.log('pass  check --public');
    else fail(`check --public fails on the candidate build:\n${check.out.slice(-3000)}`);
    const candidateRoutes = routesOf(outDirOf(build.out, candidateDir));
    // Links that name no built page or file (generated references once linked
    // "classes/X.md", which answered 404). Judged against the baseline below:
    // only a broken link the pinned release does not also have fails, so the
    // hub's own content cannot block a Clearify release. Without a baseline
    // that builds there is nothing to compare, so every broken link fails.
    const broken = brokenLinksOf(outDirOf(build.out, candidateDir));
    const listLinks = (links) => {
      for (const { page, link } of links.slice(0, 30)) console.log(`      ${page} -> ${link}`);
      if (links.length > 30) console.log(`      ... and ${links.length - 30} more`);
    };
    const judgeLinks = (baselineBroken) => {
      const known = new Set((baselineBroken ?? []).map(({ page, link }) => `${page} ${link}`));
      const fresh = broken.filter(({ page, link }) => !known.has(`${page} ${link}`));
      const old = broken.filter(({ page, link }) => known.has(`${page} ${link}`));
      if (fresh.length === 0) console.log(`pass  no internal link is broken${baselineBroken ? ' that works with the baseline' : ''}`);
      else {
        fail(`${fresh.length} internal link(s) name no built page or file${baselineBroken ? ', and work with the baseline' : ''}:`);
        listLinks(fresh);
      }
      if (old.length > 0) {
        console.log(`info  ${old.length} internal link(s) are broken with the baseline too (fix them in the hub's content):`);
        listLinks(old);
      }
    };
    let linksJudged = false;
    const candidateWarnings = warnings(build.out);
    console.log(`info  ${candidateRoutes.size} pages; ${candidateWarnings.length} warnings`);
    for (const w of candidateWarnings) console.log(`      ${w}`);

    if (opts.baseline !== 'none' || opts.baselineCli) {
      const baseline = snapshot(hub, opts.ref, work, 'baseline');
      const baselineDir = baseline.dir;
      let baselineCli = opts.baselineCli;
      let pkg = baselineCli;
      if (!baselineCli && opts.baseline === 'installed') {
        // The Clearify the hub's lockfile installed into the snapshot, with
        // the hub's other packages (Puppeteer) beside it.
        const installed = join(baselineDir, 'node_modules', '@marlinjai', 'clearify');
        if (!existsSync(join(installed, 'bin', 'clearify.js'))) {
          throw new Error('the hub does not install @marlinjai/clearify at this ref; pass --baseline <version> or none');
        }
        baselineCli = join(installed, 'bin', 'clearify.js');
        pkg = `@marlinjai/clearify@${JSON.parse(readFileSync(join(installed, 'package.json'), 'utf-8')).version} (pinned by the hub)`;
      }
      if (!pkg) pkg = `@marlinjai/clearify@${opts.baseline}`;
      const base = baselineCli
        ? run('baseline build', process.execPath, [baselineCli, 'build'], baselineDir, baseline.env)
        : run('baseline build', 'npm', ['exec', '--yes', `--package=${pkg}`, '--', 'clearify', 'build'], baselineDir, baseline.env);
      if (!base.ok) {
        const reason = base.out.split('\n').find((l) => /Build failed|Error/.test(l))?.trim() ?? base.out.slice(-800);
        console.log(`NOTE  ${pkg} cannot build this hub, so no page was compared (the candidate can): ${reason}`);
        compared = `not compared: ${pkg} cannot build this hub`;
      } else {
        const baselineRoutes = routesOf(outDirOf(base.out, baselineDir));
        judgeLinks(brokenLinksOf(outDirOf(base.out, baselineDir)));
        linksJudged = true;
        const removed = [...baselineRoutes].filter((r) => !candidateRoutes.has(r)).sort();
        const added = [...candidateRoutes].filter((r) => !baselineRoutes.has(r)).sort();
        console.log(`info  ${pkg} builds ${baselineRoutes.size} pages; the candidate adds ${added.length} and drops ${removed.length}`);
        for (const r of added) console.log(`      + ${r}`);
        for (const r of removed) console.log(`      - ${r}`);
        compared = `compared with ${pkg}: ${added.length} added, ${removed.length} dropped`;
        if (removed.length > 0) {
          if (opts.allowRemoved) console.log(`pass  dropped pages accepted: ${opts.allowRemoved}`);
          else fail(`the candidate drops ${removed.length} page(s) that ${pkg} builds; pass --allow-removed '<why>' when that is intended`);
        } else console.log(`pass  no page of ${pkg} is missing`);
        const newWarnings = candidateWarnings.filter((w) => !warnings(base.out).includes(w));
        if (newWarnings.length > 0) {
          console.log(`info  warnings new against ${pkg}:`);
          for (const w of newWarnings) console.log(`      ${w}`);
        }
      }
    }
    if (!linksJudged) judgeLinks(undefined);
    return { failed, compared, pages: candidateRoutes.size };
  } finally {
    if (opts.keep) console.log(`kept ${work}`);
    else rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    ({ failed, compared, pages }) => {
      // The last line is the summary to paste after "Hub canary:".
      console.log(`hub canary: ${failed ? 'FAILED' : 'passed'}${pages === undefined ? '' : `, ${pages} pages`}, ${compared}`);
      process.exit(failed ? 1 : 0);
    },
    (err) => {
      console.error(`hub canary: ${err.message}`);
      process.exit(2);
    },
  );
}
