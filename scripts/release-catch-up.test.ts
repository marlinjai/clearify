import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve(__dirname, 'release-catch-up.sh');

// Inside a git hook GIT_DIR points at the real repository: never pass it on.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

let root: string;
let main: string;
let checkout: string;

function git(cwd: string, ...args: string[]): string {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];
  return execFileSync('git', [...identity, ...args], { cwd, env, encoding: 'utf8' }).trim();
}

function commit(files: Record<string, string>): string {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(main, path)), { recursive: true });
    writeFileSync(join(main, path), text);
  }
  git(main, 'add', '-A');
  git(main, 'commit', '-q', '-m', 'change');
  return git(main, 'rev-parse', 'HEAD');
}

function catchUp() {
  const run = spawnSync('bash', [SCRIPT], { cwd: checkout, env, encoding: 'utf8' });
  return { code: run.status, out: run.stdout + run.stderr, head: git(checkout, 'rev-parse', 'HEAD') };
}

describe('release-catch-up.sh', () => {
  let tested: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'release-catch-up-'));
    main = join(root, 'main');
    checkout = join(root, 'checkout');
    git(root, 'init', '-q', '-b', 'main', main);
    tested = commit({ 'src/a.ts': '1', 'ROADMAP.md': '1' });
    git(root, 'clone', '-q', main, checkout);
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('stays on the tested commit when main has not moved', () => {
    expect(catchUp()).toMatchObject({ code: 0, head: tested });
  });

  it('moves on when only the roadmap was exported meanwhile', () => {
    commit({ 'ROADMAP.md': '2' });
    const newest = commit({ 'ROADMAP.md': '3' });
    expect(catchUp()).toMatchObject({ code: 0, head: newest });
  });

  it('never picks up code that was not tested', () => {
    commit({ 'src/a.ts': '2' });
    commit({ 'ROADMAP.md': '2' });
    const result = catchUp();
    expect(result).toMatchObject({ code: 0, head: tested });
    expect(result.out).toContain('its own release run publishes this version');
  });

  it('does not take a roadmap of another folder for the exported one', () => {
    commit({ 'src/ROADMAP.md': '2' });
    expect(catchUp().head).toBe(tested);
  });

  it('fails when main was rewritten without the tested commit', () => {
    git(main, 'commit', '-q', '--amend', '-m', 'rewritten');
    expect(catchUp()).toMatchObject({ code: 1, head: tested });
  });
});
