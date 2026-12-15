import { resolve, relative, join, sep } from 'path';
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { loadUserConfig, resolveConfig, resolveSections } from '../core/config.js';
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
 * Parse a deny list. One entry per line, `<category>:<term>` for a plain term
 * or `<category>:re:<regex>` for a regular expression (case-insensitive).
 * Blank lines and lines starting with `#` are ignored. A line without a
 * category is a plain term in category `term`.
 */
export function parseDenyList(text: string): DenyEntry[] {
  const entries: DenyEntry[] = [];
  let index = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    index++;
    const colon = line.indexOf(':');
    const hasCategory = colon > 0 && /^[a-z][a-z0-9_-]*$/i.test(line.slice(0, colon));
    const category = hasCategory ? line.slice(0, colon) : 'term';
    const body = hasCategory ? line.slice(colon + 1) : line;
    if (body.startsWith('re:')) {
      let regex: RegExp;
      try {
        regex = new RegExp(body.slice(3), 'giu');
      } catch {
        // The message must not echo the expression: it is part of the list.
        throw new Error(`deny list entry #${index} (${category}) is not a valid regular expression`);
      }
      entries.push({ index, category, regex, folded: false });
    } else {
      const term = fold(body.trim());
      if (!term) throw new Error(`deny list entry #${index} (${category}) is empty`);
      entries.push({ index, category, regex: new RegExp(escapeRegExp(term), 'g'), folded: true });
    }
  }
  return entries;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Every line and entry that matches, without the matched text. */
export function findDenied(text: string, entries: DenyEntry[]): DenyHit[] {
  const hits: DenyHit[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    let foldedLine: string | undefined;
    for (const entry of entries) {
      const subject = entry.folded ? (foldedLine ??= fold(raw)) : raw;
      entry.regex.lastIndex = 0;
      if (entry.regex.test(subject)) hits.push({ index: entry.index, category: entry.category, line: i + 1 });
    }
  }
  return hits;
}

/** A path with every segment that matches an entry replaced by "[blocked]". */
export function redactPath(path: string, entries: DenyEntry[]): string {
  return path
    .split('/')
    .map((segment) => (findDenied(segment, entries).length > 0 ? '[blocked]' : segment))
    .join('/');
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (st.isFile()) out.push(full);
  }
  return out;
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
): { routes: Set<string>; prefixes: string[] } {
  const rootFiles = resolveRootFiles(config, userRoot);
  const routes = new Set<string>(['/']);
  for (const section of sections.filter((s) => !s.draft)) {
    for (const route of buildSectionData(section, rootFiles, config.navigation).routes) {
      routes.add(normalizeRoute(route.path));
    }
  }
  const prefixes: string[] = [];
  if (config.openapi?.spec && config.openapi.generatePages !== false) {
    prefixes.push(normalizeRoute(config.openapi.basePath ?? '/api'));
  }
  return { routes, prefixes };
}

function normalizeRoute(route: string): string {
  const r = route.replace(/\/+$/, '');
  return r === '' ? '/' : r;
}

/** Page routes in a built output folder: every `index.html`, by its folder. */
export function builtRoutes(outDir: string): string[] {
  return walk(outDir)
    .filter((f) => f.endsWith(`${sep}index.html`) || f === join(outDir, 'index.html'))
    .map((f) => {
      const rel = relative(outDir, f).split(sep).slice(0, -1).join('/');
      return rel === '' ? '/' : `/${rel}`;
    });
}

export interface PublicCheckResult {
  strayRoutes: string[];
  deniedHits: { file: string; hits: DenyHit[] }[];
  scannedFiles: number;
}

/** Run both checks on an output folder. Paths in the result are already redacted. */
export function checkPublicOutput(opts: {
  outDir: string;
  routes: Set<string>;
  prefixes: string[];
  deny?: DenyEntry[];
}): PublicCheckResult {
  const deny = opts.deny ?? [];
  const strayRoutes = builtRoutes(opts.outDir)
    .filter((r) => !opts.routes.has(r) && !opts.prefixes.some((p) => r === p || r.startsWith(`${p}/`)))
    .map((r) => redactPath(r, deny))
    .sort();

  const deniedHits: PublicCheckResult['deniedHits'] = [];
  let scannedFiles = 0;
  if (deny.length > 0) {
    for (const file of walk(opts.outDir)) {
      const rel = relative(opts.outDir, file).split(sep).join('/');
      const hits: DenyHit[] = findDenied(rel, deny).map((h) => ({ ...h, line: 0 }));
      const buf = readFileSync(file);
      if (!isBinary(buf)) {
        scannedFiles++;
        hits.push(...findDenied(buf.toString('utf-8'), deny));
      }
      if (hits.length > 0) deniedHits.push({ file: redactPath(rel, deny), hits });
    }
  }
  return { strayRoutes, deniedHits, scannedFiles };
}

export async function checkPublic(options: { denyFile?: string } = {}): Promise<boolean> {
  const userRoot = process.cwd();
  const userConfig = await loadUserConfig(userRoot);
  const config = resolveConfig(userConfig, userRoot);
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
    if (!existsSync(denyPath)) {
      console.error(`\n  Deny file not found: ${options.denyFile}\n`);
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

  const { routes, prefixes } = publicRoutes(config, sections, userRoot);
  const result = checkPublicOutput({ outDir, routes, prefixes, deny });

  if (result.strayRoutes.length > 0) {
    console.error(`\n  ${result.strayRoutes.length} page(s) in ${config.outDir} come from no public section:\n`);
    for (const r of result.strayRoutes) console.error(`    ${r}`);
  } else {
    console.log(`\n  Public pages: every page in ${config.outDir} comes from a public section.`);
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
      console.log(`  Deny list: no blocked term in ${result.scannedFiles} file(s).`);
    }
  }
  console.log();

  const ok = result.strayRoutes.length === 0 && result.deniedHits.length === 0;
  if (!ok) process.exitCode = 1;
  return ok;
}
