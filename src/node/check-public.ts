import { resolve, relative, join, sep } from 'path';
import { readFileSync, readdirSync, lstatSync, existsSync, statSync } from 'fs';
import { loadUserConfig, resolveConfig, resolveSections, scanHubProjects, resolveApiSpecs } from '../core/config.js';
import { buildSectionData, resolveRootFiles } from '../core/navigation.js';
import type { ClearifyConfig, ResolvedSection } from '../types/index.js';

// `clearify check --public` proves a built site publishes only what was
// declared public, on the files that would actually be uploaded:
//
// 1. Every page in the output comes from a non-draft section (or a root file
//    the site opted into). A page from anywhere else fails the check.
// 2. With --deny-file, no emitted file (pages, search index, sitemap,
//    llms-full.txt, scripts) contains a blocked term.
//
// The deny list usually holds client and operator names, and CI logs of a
// public repository are public. So nothing here ever prints a term, a matched
// line, or a path segment that matches a term: a finding names the file (with
// any matching segment replaced by "[blocked]"), the line number, the entry
// number and its category.

export interface DenyEntry {
  /** 1-based number of the entry among the non-comment lines. */
  index: number;
  category: string;
  regex: RegExp;
  /** Plain terms match the folded text, regular expressions the raw text. */
  folded: boolean;
}

export interface DenyHit {
  index: number;
  category: string;
  line: number;
}

/** Lower-case, strip diacritics and expand ß, so "Ōpuntia" and "OPUNTIA" match "opuntia". */
export function fold(text: string): string {
  return text
    .replace(/ß/g, 'ss')
    .replace(/ẞ/g, 'SS')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

/**
 * Categories a deny entry may carry. Only these are printed: a line like
 * `acme:west` must not have its first word shown as a "category" in a public log.
 */
export const DENY_CATEGORIES = ['client', 'partner', 'operator', 'person', 'host', 'term'] as const;

/**
 * Parse a deny list. One entry per line, `<category>:<term>` for a plain term
 * or `<category>:re:<regex>` for a regular expression (case-insensitive), with
 * a category from DENY_CATEGORIES. A line without one of those prefixes is a
 * plain term in category `term`, colon included. Blank lines and lines starting
 * with `#` are ignored; a byte-order mark and Windows line ends are accepted.
 * A plain term matches across any run of white space, so a name wrapped onto
 * the next line is still found.
 */
export function parseDenyList(text: string): DenyEntry[] {
  const entries: DenyEntry[] = [];
  let index = 0;
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    index++;
    const colon = line.indexOf(':');
    const prefix = colon > 0 ? line.slice(0, colon).toLowerCase() : '';
    const hasCategory = (DENY_CATEGORIES as readonly string[]).includes(prefix);
    const category = hasCategory ? prefix : 'term';
    const body = hasCategory ? line.slice(colon + 1) : line;
    if (hasCategory && body.startsWith('re:')) {
      let regex: RegExp;
      try {
        regex = new RegExp(body.slice(3), 'giu');
      } catch {
        // The message must not echo the expression: it is part of the list.
        throw new Error(`deny list entry #${index} (${category}) is not a valid regular expression`);
      }
      entries.push({ index, category, regex, folded: false });
    } else {
      const words = fold(body).split(/\s+/).filter(Boolean);
      if (words.length === 0) throw new Error(`deny list entry #${index} (${category}) is empty`);
      entries.push({ index, category, regex: new RegExp(words.map(escapeRegExp).join('\\s+'), 'g'), folded: true });
    }
  }
  return entries;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Undo the encodings a built site wraps text in, line by line so line numbers
 * stay true: HTML entities, JSON and JavaScript escapes (`\\u00e9`, `\\n`).
 * An escaped line break becomes a space, never a real one.
 */
export function decodeEscapes(line: string): string {
  return line
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[nrt]/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#([0-9]+);/g, (_, d: string) => safeCodePoint(parseInt(d, 10)))
    .replace(/&(nbsp|amp|lt|gt|quot|apos);/g, (_, n: string) => NAMED_ENTITIES[n] ?? '');
}

const NAMED_ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function safeCodePoint(n: number): string {
  return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}

/** Every entry that matches and the line it starts on, without the matched text. */
export function findDenied(text: string, entries: DenyEntry[]): DenyHit[] {
  const rawLines = text.split('\n').map(decodeEscapes);
  const raw = rawLines.join('\n');
  let folded: string | undefined;
  let foldedStarts: number[] | undefined;
  const rawStarts = lineStarts(raw);
  const hits: DenyHit[] = [];
  for (const entry of entries) {
    let subject = raw;
    let starts = rawStarts;
    if (entry.folded) {
      folded ??= rawLines.map(fold).join('\n');
      foldedStarts ??= lineStarts(folded);
      subject = folded;
      starts = foldedStarts;
    }
    const seen = new Set<number>();
    entry.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = entry.regex.exec(subject)) !== null) {
      if (m[0] === '') entry.regex.lastIndex++;
      const line = lineOf(starts, m.index);
      if (!seen.has(line)) {
        seen.add(line);
        hits.push({ index: entry.index, category: entry.category, line });
      }
    }
  }
  return hits.sort((a, b) => a.line - b.line || a.index - b.index);
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

function lineOf(starts: number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** A path with every segment that matches an entry replaced by "[blocked]". */
export function redactPath(path: string, entries: DenyEntry[]): string {
  const redacted = path
    .split('/')
    .map((segment) => (findDenied(segment, entries).length > 0 ? '[blocked]' : segment))
    .join('/');
  // A term that spans a "/" matches no single segment: hide the whole path.
  return findDenied(redacted, entries).length > 0 ? '[blocked]' : redacted;
}

interface WalkResult {
  files: string[];
  /** Entries that are neither a plain file nor a folder (symbolic links, sockets), relative. */
  other: string[];
}

/** Every plain file under a folder. Symbolic links are listed, never followed. */
function walk(root: string, dir: string = root, acc: WalkResult = { files: [], other: [] }): WalkResult {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isDirectory()) walk(root, full, acc);
    else if (st.isFile()) acc.files.push(full);
    else acc.other.push(relative(root, full).split(sep).join('/'));
  }
  return acc;
}

function isBinary(buf: Buffer): boolean {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

/** The page routes a production build of this config may emit. */
export function publicRoutes(
  config: ClearifyConfig,
  sections: ResolvedSection[],
  userRoot: string,
): { routes: Set<string> } {
  const rootFiles = resolveRootFiles(config, userRoot);
  // The build writes 404.html, the page a static host shows for an unknown address.
  const routes = new Set<string>(['/', '/404.html']);
  for (const section of sections.filter((s) => !s.draft)) {
    for (const route of buildSectionData(section, rootFiles, config.navigation).routes) {
      routes.add(normalizeRoute(route.path));
    }
  }
  // The build pre-renders only each API reference's base path (its catch-all
  // route is cut to the base), so only that exact page is allowed.
  for (const apiSpec of resolveApiSpecs(config, userRoot)) {
    routes.add(normalizeRoute(apiSpec.basePath));
  }
  return { routes };
}

function normalizeRoute(route: string): string {
  const r = route.replace(/\/+$/, '');
  return r === '' ? '/' : r;
}

/**
 * Page routes in a built output folder. `a/b/index.html` is the page `/a/b`;
 * any other `.html` file is a page at its own path (`/a/404.html`), since a
 * static host serves it as one.
 */
export function builtRoutes(outDir: string, files: string[] = walk(outDir).files): string[] {
  return files
    .map((f) => relative(outDir, f).split(sep).join('/'))
    .filter((rel) => rel.endsWith('.html'))
    .map((rel) => {
      if (rel === 'index.html') return '/';
      if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'/index.html'.length)}`;
      return `/${rel}`;
    });
}

export interface PublicCheckResult {
  /** No root `index.html`: the build did not run, failed, or wrote somewhere else. */
  missingHome: boolean;
  strayRoutes: string[];
  deniedHits: { file: string; hits: DenyHit[] }[];
  /** Symbolic links and other non-file entries, redacted. Never followed, always a failure. */
  unsupported: string[];
  scannedFiles: number;
  binaryFiles: number;
}

/** A failure whose message holds only redacted paths, safe for a public log. */
export class PublicCheckError extends Error {}

/** Run both checks on an output folder. Paths in the result are already redacted. */
export function checkPublicOutput(opts: {
  outDir: string;
  routes: Set<string>;
  deny?: DenyEntry[];
}): PublicCheckResult {
  const deny = opts.deny ?? [];
  const relOf = (file: string) => relative(opts.outDir, file).split(sep).join('/');
  let walked: WalkResult;
  try {
    walked = walk(opts.outDir);
  } catch (err) {
    const path = (err as NodeJS.ErrnoException).path;
    const where = path ? redactPath(relOf(path), deny) : 'the output folder';
    throw new PublicCheckError(`could not read ${where} (${(err as NodeJS.ErrnoException).code ?? 'error'})`);
  }

  const pages = builtRoutes(opts.outDir, walked.files);
  const missingHome = !pages.includes('/');
  const strayRoutes = pages
    .filter((r) => !opts.routes.has(r))
    .map((r) => redactPath(r, deny))
    .sort();

  const deniedHits: PublicCheckResult['deniedHits'] = [];
  let scannedFiles = 0;
  let binaryFiles = 0;
  if (deny.length > 0) {
    for (const file of walked.files) {
      const rel = relOf(file);
      const hits: DenyHit[] = findDenied(rel, deny).map((h) => ({ ...h, line: 0 }));
      let buf: Buffer;
      try {
        buf = readFileSync(file);
      } catch (err) {
        throw new PublicCheckError(`could not read ${redactPath(rel, deny)} (${(err as NodeJS.ErrnoException).code ?? 'error'})`);
      }
      if (isBinary(buf)) {
        binaryFiles++;
      } else {
        scannedFiles++;
        hits.push(...findDenied(buf.toString('utf-8'), deny));
      }
      if (hits.length > 0) deniedHits.push({ file: redactPath(rel, deny), hits });
    }
  }
  const unsupported = walked.other.map((rel) => redactPath(rel, deny)).sort();
  return { missingHome, strayRoutes, deniedHits, unsupported, scannedFiles, binaryFiles };
}

export async function checkPublic(options: { denyFile?: string } = {}): Promise<boolean> {
  const userRoot = process.cwd();
  const userConfig = await loadUserConfig(userRoot);
  // Hub tabs are pre-rendered by the build, so their pages and API
  // references are part of what the output may hold.
  const config = await scanHubProjects(resolveConfig(userConfig, userRoot), userRoot);
  const sections = await resolveSections(config, userRoot);
  const outDir = resolve(userRoot, config.outDir);

  if (!existsSync(outDir)) {
    console.error(`\n  ${config.outDir} does not exist. Run \`clearify build\` first, then \`clearify check --public\`.\n`);
    process.exitCode = 1;
    return false;
  }

  let deny: DenyEntry[] | undefined;
  if (options.denyFile) {
    const denyPath = resolve(userRoot, options.denyFile);
    if (!existsSync(denyPath) || !statSync(denyPath).isFile()) {
      console.error(`\n  Deny file not found (or not a file): ${options.denyFile}\n`);
      process.exitCode = 1;
      return false;
    }
    try {
      deny = parseDenyList(readFileSync(denyPath, 'utf-8'));
    } catch (err) {
      console.error(`\n  ${(err as Error).message}\n`);
      process.exitCode = 1;
      return false;
    }
    if (deny.length === 0) {
      // An empty list proves nothing; a workflow that lost its secret must not pass.
      console.error('\n  The deny file has no entries, so nothing could be checked.\n');
      process.exitCode = 1;
      return false;
    }
  }

  const { routes } = publicRoutes(config, sections, userRoot);
  let result: PublicCheckResult;
  try {
    result = checkPublicOutput({ outDir, routes, deny });
  } catch (err) {
    // Only a PublicCheckError is known to carry redacted paths; anything else
    // could quote a file name, so it is reported without its message.
    const msg = err instanceof PublicCheckError ? err.message : 'the output folder could not be scanned';
    console.error(`\n  ${msg}\n`);
    process.exitCode = 1;
    return false;
  }

  if (result.missingHome) {
    console.error(`\n  ${config.outDir} has no index.html: the build did not run, failed, or wrote somewhere else.`);
  }

  if (result.strayRoutes.length > 0) {
    console.error(`\n  ${result.strayRoutes.length} page(s) in ${config.outDir} come from no public section:\n`);
    for (const r of result.strayRoutes) console.error(`    ${r}`);
  } else if (!result.missingHome) {
    console.log(`\n  Public pages: every page in ${config.outDir} comes from a public section.`);
  }

  if (result.unsupported.length > 0) {
    console.error(`\n  ${result.unsupported.length} entr${result.unsupported.length === 1 ? 'y is' : 'ies are'} not a plain file (a symbolic link?) and could not be checked:\n`);
    for (const r of result.unsupported) console.error(`    ${config.outDir}/${r}`);
  }

  if (deny) {
    const total = result.deniedHits.reduce((n, f) => n + f.hits.length, 0);
    if (total > 0) {
      console.error(`\n  ${total} blocked term match(es) in ${result.deniedHits.length} file(s):\n`);
      for (const f of result.deniedHits) {
        for (const h of f.hits) {
          const where = h.line === 0 ? `${config.outDir}/${f.file} (file path)` : `${config.outDir}/${f.file}:${h.line}`;
          console.error(`    ${where}  entry #${h.index} (${h.category})`);
        }
      }
    } else {
      console.log(`  Deny list: no blocked term in ${result.scannedFiles} text file(s).`);
    }
    if (result.binaryFiles > 0) {
      console.log(`  ${result.binaryFiles} binary file(s) (images, fonts, archives) were not scanned for terms.`);
    }
  }
  console.log();

  const ok =
    !result.missingHome &&
    result.strayRoutes.length === 0 &&
    result.deniedHits.length === 0 &&
    result.unsupported.length === 0;
  if (!ok) process.exitCode = 1;
  return ok;
}
