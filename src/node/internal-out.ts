import { existsSync, realpathSync } from 'fs';
import { dirname, basename, join, relative, isAbsolute, resolve } from 'path';

/**
 * The real path of `p`: symbolic links resolved on the longest part that
 * exists, the rest appended. Lets two spellings of one folder compare equal
 * even before the folder is created.
 */
export function realPathOf(p: string): string {
  const abs = resolve(p);
  let existing = abs;
  const rest: string[] = [];
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) break;
    rest.unshift(basename(existing));
    existing = parent;
  }
  let real = existing;
  try {
    real = realpathSync.native(existing);
  } catch {
    // keep the resolved path
  }
  return rest.length ? join(real, ...rest) : real;
}

/** `a` equals `b` or lies inside it. */
function within(a: string, b: string, caseInsensitive: boolean): boolean {
  const [x, y] = caseInsensitive ? [a.toLowerCase(), b.toLowerCase()] : [a, b];
  const rel = relative(y, x);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/**
 * Why `internalOutDir` is unsafe, or null when it is fine. The internal build
 * empties its output folder and fills it with internal pages, so the folder
 * must not overlap the public output (a public deploy would carry the pages,
 * or a build would wipe the other), any docs source folder, or the project.
 */
export function internalOutDirProblem(opts: {
  userRoot: string;
  publicOutDir: string;
  internalOutDir: string;
  sourceDirs: string[];
  /** Default: true on macOS and Windows, whose usual file systems ignore case. */
  caseInsensitive?: boolean;
}): string | null {
  const ci = opts.caseInsensitive ?? (process.platform === 'darwin' || process.platform === 'win32');
  const internal = realPathOf(opts.internalOutDir);
  const pub = realPathOf(opts.publicOutDir);
  if (within(realPathOf(opts.userRoot), internal, ci)) {
    return 'internal.outDir must not be or contain the project folder, which the build would empty';
  }
  if (within(internal, pub, ci) || within(pub, internal, ci)) {
    return 'internal.outDir must not be, contain or sit inside outDir, or a public deploy of outDir would carry the internal pages';
  }
  for (const src of opts.sourceDirs) {
    const s = realPathOf(src);
    if (within(s, internal, ci) || within(internal, s, ci)) {
      return 'internal.outDir must not be, contain or sit inside a docs source folder, which the build would empty or publish';
    }
  }
  return null;
}
