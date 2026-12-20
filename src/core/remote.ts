import { execSync, execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import type { RemoteGitSource, SectionConfig } from '../types/index.js';

interface ResolvedRemote {
  localPath: string;
  resolvedCommit: string;
  cached: boolean;
}

/**
 * Generate a filesystem-safe slug from a repo URL + ref.
 * e.g. "git@github.com:marlinjai/brain-core.git" + "main" → "marlinjai-brain-core--main"
 */
function repoSlug(repo: string, ref: string): string {
  return repo
    .replace(/^(https?:\/\/|git@)/, '')
    .replace(/\.git$/, '')
    .replace(/[/:@]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    + '--' + ref;
}

/**
 * Check whether a ref looks like a pinned SHA (40-char hex) or a semver tag.
 */
function isPinnedRef(ref: string): boolean {
  return /^[0-9a-f]{40}$/i.test(ref) || /^v?\d+\.\d+/.test(ref);
}

/** The root config files a hub reads beside the docs folder. */
const ROOT_FILES = ['/clearify.config.ts', '/clearify.config.js', '/clearify.config.mjs', '/clearify.data.json', '/package.json'];

/** Sparse-checkout patterns (non-cone) for a docs folder such as `docs/public`. */
export function sparsePatterns(path: string): string[] {
  const folder = path.replace(/^\.?\/+/, '').replace(/\/+$/, '');
  if (!folder || folder === '.') return ['/*'];
  return [`/${folder}/`, ...ROOT_FILES];
}

/**
 * Clone or update a git repo into the cache directory.
 */
export async function resolveRemoteSource(
  source: RemoteGitSource,
  cacheDir: string,
): Promise<ResolvedRemote> {
  const ref = source.ref ?? 'main';
  const sparse = source.sparse !== false;
  // One cache folder per checkout shape: a sparse clone of docs/public never
  // reuses a folder that a full clone (or an older cone-mode clone) filled.
  const shape = sparse && source.path ? `sparse:${sparsePatterns(source.path).join(',')}` : 'full';
  const slug = `${repoSlug(source.repo, ref)}--${createHash('sha256').update(shape).digest('hex').slice(0, 8)}`;
  const localPath = resolve(cacheDir, slug);

  mkdirSync(cacheDir, { recursive: true });

  if (existsSync(resolve(localPath, '.git'))) {
    // Cache exists — check if we need to update
    if (!isPinnedRef(ref)) {
      try {
        execSync(`git -C ${JSON.stringify(localPath)} fetch origin ${ref} --depth 1`, {
          stdio: 'pipe',
          timeout: 30_000,
        });
        execSync(`git -C ${JSON.stringify(localPath)} checkout FETCH_HEAD`, {
          stdio: 'pipe',
        });
      } catch (err) {
        console.warn(
          `  ⚠ Failed to update remote "${source.repo}" (ref: ${ref}), using stale cache.`,
          err instanceof Error ? err.message : '',
        );
      }
    }

    const commit = getHeadCommit(localPath);
    return { localPath, resolvedCommit: commit, cached: true };
  }

  // Fresh clone
  try {
    if (sparse && source.path) {
      // Without file contents (`--filter=blob:none`): the checkout below
      // fetches only the docs folder's files. A full clone of a large
      // repository's latest commit can take longer than the time limit on a
      // slow connection (63 s against 16 s, measured on a 24 MB repository).
      execSync(
        `git clone --no-checkout --depth 1 --filter=blob:none --branch ${ref} ${source.repo} ${JSON.stringify(localPath)}`,
        { stdio: 'pipe', timeout: 60_000 },
      );
      // Non-cone patterns: only the docs folder and the root config files are
      // checked out. Cone mode would also check out every file in the docs
      // folder's parent folders (docs/*.md beside docs/public).
      execFileSync('git', ['-C', localPath, 'sparse-checkout', 'set', '--no-cone', ...sparsePatterns(source.path)], {
        stdio: 'pipe',
      });
      execSync(`git -C ${JSON.stringify(localPath)} checkout`, { stdio: 'pipe', timeout: 60_000 });
    } else {
      execSync(
        `git clone --depth 1 --branch ${ref} ${source.repo} ${JSON.stringify(localPath)}`,
        { stdio: 'pipe', timeout: 60_000 },
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to clone remote repo "${source.repo}" (ref: ${ref}): ${msg}`,
    );
  }

  const commit = getHeadCommit(localPath);
  return { localPath, resolvedCommit: commit, cached: false };
}

function getHeadCommit(repoPath: string): string {
  try {
    return execSync(`git -C ${JSON.stringify(repoPath)} rev-parse HEAD`, {
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();
  } catch {
    return 'unknown';
  }
}

/**
 * For each section with a `git` source, clone/update the repo and rewrite
 * `docsDir` to the absolute path inside the cached clone.
 */
export async function resolveRemoteSections(
  sections: SectionConfig[],
  cacheDir: string,
): Promise<SectionConfig[]> {
  const results: SectionConfig[] = [];

  for (const section of sections) {
    if (!section.git) {
      results.push(section);
      continue;
    }

    const { localPath, cached } = await resolveRemoteSource(section.git, cacheDir);
    const absoluteDocsDir = resolve(localPath, section.docsDir);

    if (!existsSync(absoluteDocsDir)) {
      throw new Error(
        `Remote section "${section.label}": docs directory "${section.docsDir}" not found in cloned repo "${section.git.repo}".`,
      );
    }

    console.log(
      `  Remote section "${section.label}": ${cached ? 'cached' : 'cloned'} → ${absoluteDocsDir}`,
    );

    results.push({
      ...section,
      docsDir: absoluteDocsDir,
      git: undefined, // Already resolved — docsDir is now absolute
    });
  }

  return results;
}
