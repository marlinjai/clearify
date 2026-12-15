#!/usr/bin/env node
// Hub canary: builds a real hub with this checkout's Clearify (the release
// candidate) and with the published release, then compares the pages each
// produced. Run it before merging a change that alters what a hub builds or
// refuses (see "Hub canary" in AGENTS.md); it fails when the candidate cannot
// build the hub, when `check --public` fails, or when a page the published
// release builds is missing.
//
//   pnpm build && pnpm hub-canary --hub <hub checkout> [--ref <git ref>]
//     [--baseline <npm version or tag, default latest; "none" to skip>]
//     [--allow-removed '<why the missing pages are intended>'] [--keep]
//
// The hub is read with `git archive`, so only committed files of --ref count
// (default HEAD; use origin/main after a fetch for what the hub deploys).
// Its git sources are cloned with your own git credentials, into a fresh cache
// per build, so neither a stale cache nor another build hides a refusal.
import { mkdtempSync, mkdirSync, rmSync, existsSync, readdirSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'bin', 'clearify.js');

function parseArgs(argv) {
  const opts = { ref: 'HEAD', baseline: 'latest', keep: false };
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

function run(label, command, args, cwd) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf-8', env: { ...process.env, CI: '1' } });
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  return { ok: r.status === 0, out, label };
}

/** A copy of the hub at `ref`, with a fresh clone cache for each build. */
function snapshot(hub, ref, work, name) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  const archive = execFileSync('git', ['-C', hub, 'archive', '--format=tar', ref], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', dir], { input: archive });
  const dataPath = join(dir, 'clearify.data.json');
  if (existsSync(dataPath)) {
    const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
    if (data.hub) {
      data.hub.cacheDir = join(work, `${name}-clones`);
      writeFileSync(dataPath, JSON.stringify(data, null, 2));
    }
  }
  if (existsSync(join(hub, 'node_modules'))) symlinkSync(join(hub, 'node_modules'), join(dir, 'node_modules'));
  else if (existsSync(join(dir, 'package.json'))) {
    const install = run('install', 'pnpm', ['install', '--frozen-lockfile'], dir);
    if (!install.ok) throw new Error(`pnpm install failed in the hub snapshot:\n${install.out.slice(-2000)}`);
  }
  return dir;
}

function warnings(out) {
  return out.split('\n').filter((l) => /⚠|warn/i.test(l)).map((l) => l.trim());
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const hub = resolve(opts.hub);
  if (!existsSync(join(cli, '..', '..', 'dist', 'node', 'cli', 'index.js'))) {
    throw new Error('run `pnpm build` first: the canary uses this checkout\'s dist/');
  }
  const work = mkdtempSync(join(tmpdir(), 'clearify-hub-canary-'));
  let failed = false;
  const fail = (msg) => {
    console.log(`FAIL  ${msg}`);
    failed = true;
  };
  try {
    console.log(`hub canary: ${hub} at ${opts.ref}`);

    const candidateDir = snapshot(hub, opts.ref, work, 'candidate');
    const build = run('candidate build', process.execPath, [cli, 'build'], candidateDir);
    if (!build.ok) {
      fail(`the candidate cannot build the hub:\n${build.out.slice(-3000)}`);
      return failed;
    }
    console.log('pass  the candidate builds the hub');
    const check = run('check --public', process.execPath, [cli, 'check', '--public'], candidateDir);
    if (check.ok) console.log('pass  check --public');
    else fail(`check --public fails on the candidate build:\n${check.out.slice(-3000)}`);
    const candidateRoutes = routesOf(join(candidateDir, 'docs-dist'));
    const candidateWarnings = warnings(build.out);
    console.log(`info  ${candidateRoutes.size} pages; ${candidateWarnings.length} warnings`);
    for (const w of candidateWarnings) console.log(`      ${w}`);

    if (opts.baseline !== 'none') {
      const baselineDir = snapshot(hub, opts.ref, work, 'baseline');
      const pkg = `@marlinjai/clearify@${opts.baseline}`;
      const base = run('baseline build', 'npm', ['exec', '--yes', `--package=${pkg}`, '--', 'clearify', 'build'], baselineDir);
      if (!base.ok) {
        const reason = base.out.split('\n').find((l) => /Build failed|Error/.test(l))?.trim() ?? base.out.slice(-800);
        console.log(`info  the published ${pkg} cannot build this hub, so there is nothing to compare (the candidate can): ${reason}`);
      } else {
        const baselineRoutes = routesOf(join(baselineDir, 'docs-dist'));
        const removed = [...baselineRoutes].filter((r) => !candidateRoutes.has(r)).sort();
        const added = [...candidateRoutes].filter((r) => !baselineRoutes.has(r)).sort();
        console.log(`info  ${pkg} builds ${baselineRoutes.size} pages; the candidate adds ${added.length} and drops ${removed.length}`);
        for (const r of added) console.log(`      + ${r}`);
        for (const r of removed) console.log(`      - ${r}`);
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
    return failed;
  } finally {
    if (opts.keep) console.log(`kept ${work}`);
    else rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (failed) => {
      console.log(failed ? 'hub canary: FAILED' : 'hub canary: passed');
      process.exit(failed ? 1 : 0);
    },
    (err) => {
      console.error(`hub canary: ${err.message}`);
      process.exit(2);
    },
  );
}
