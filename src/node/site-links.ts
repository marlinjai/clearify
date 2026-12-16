import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * Links in a built site, read from its HTML: the one place where every page
 * exists, the pages of other modules and the API references included.
 *
 * - An internal `href`, `src` or `srcset` address must name a file of the output, or a folder
 *   with an `index.html` ("/x" is also "/x.html"). A relative one is read from
 *   the page's folder, as a browser does at "/x/".
 * - A fragment ("/x#install", "#install") must be an `id` (or an `<a name>`)
 *   on the page it points to. "#" and "#top" always work in a browser; a
 *   fragment on a file that is not a page (a PDF) is not checked.
 * - A `module:` address left in the HTML is a cross-module link the build
 *   could not resolve.
 *
 * External, protocol-relative and other scheme addresses are skipped.
 */

export type BrokenReason = 'missing' | 'anchor' | 'module';

export interface BrokenSiteLink {
  /** The page the link is on, as its file in the output ("/guide/index.html"). */
  page: string;
  /** The address as written in the HTML. */
  link: string;
  reason: BrokenReason;
}

export interface SiteLinkReport {
  pages: number;
  links: number;
  broken: BrokenSiteLink[];
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

/** The entities React writes into attribute values. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** HTML without its scripts, whose strings are not links of the page. */
function pageHtml(file: string): string {
  return readFileSync(file, 'utf-8').replace(/<script\b[\s\S]*?<\/script>/gi, '');
}

/** The fragments a page answers to: its ids and the names of its anchors. */
function anchorsOf(html: string): Set<string> {
  const ids = new Set<string>();
  for (const m of html.matchAll(/<[a-z][^>]*?\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) ids.add(decodeEntities(m[1] ?? m[2]));
  for (const m of html.matchAll(/<a\b[^>]*?\sname\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) ids.add(decodeEntities(m[1] ?? m[2]));
  return ids;
}

/** Every address of a page: href, src and each candidate of a srcset. */
function addressesOf(html: string): string[] {
  const found: string[] = [];
  for (const m of html.matchAll(/\s(href|src|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const value = decodeEntities(m[2] ?? m[3]);
    if (m[1].toLowerCase() === 'srcset') {
      for (const candidate of value.split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        if (url) found.push(url);
      }
    } else found.push(value);
  }
  return found;
}

export function checkSiteLinks(outDir: string): SiteLinkReport {
  const broken: BrokenSiteLink[] = [];
  const anchorCache = new Map<string, Set<string>>();
  let pages = 0;
  let links = 0;

  /** The file a site address is served from, or undefined when there is none. */
  const fileOf = (urlPath: string): string | undefined => {
    const rel = urlPath.replace(/^\/+/, '');
    const full = join(outDir, ...rel.split('/'));
    const inside = relative(outDir, full);
    if (inside.startsWith('..') || isAbsolute(inside)) return undefined;
    try {
      const stat = statSync(full);
      if (stat.isFile()) return full;
      const index = join(full, 'index.html');
      if (existsSync(index)) return index;
    } catch {
      // no such file or folder
    }
    // "/x" is also served from x.html, beside a folder x/ without an index.
    return existsSync(`${full}.html`) ? `${full}.html` : undefined;
  };

  const anchors = (file: string, html?: string): Set<string> => {
    let found = anchorCache.get(file);
    if (!found) {
      found = anchorsOf(html ?? pageHtml(file));
      anchorCache.set(file, found);
    }
    return found;
  };

  /** Whether a fragment is on the page; "" and "top" always are. */
  const hasAnchor = (file: string, fragment: string): boolean => {
    if (fragment === '' || fragment.toLowerCase() === 'top' || fragment.startsWith(':~:')) return true;
    const ids = anchors(file);
    return ids.has(fragment) || ids.has(decoded(fragment));
  };

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.name.endsWith('.html')) continue;
      pages++;
      const page = `/${relative(outDir, full).split(sep).join('/')}`;
      // A page at /x/index.html is served at /x/, so links resolve from there.
      const folder = relative(outDir, dir).split(sep).join('/');
      const pageDir = folder ? `/${folder}/` : '/';
      const html = pageHtml(full);
      anchors(full, html);

      for (const raw of addressesOf(html)) {
        if (!raw || raw.startsWith('//')) continue;
        if (/^module:/i.test(raw)) {
          links++;
          broken.push({ page, link: raw, reason: 'module' });
          continue;
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
        links++;
        const hash = raw.indexOf('#');
        const fragment = hash === -1 ? undefined : raw.slice(hash + 1);
        const path = (hash === -1 ? raw : raw.slice(0, hash)).split('?')[0];

        let target = full;
        if (path) {
          // Resolved still encoded, then decoded once (a file "c#.png" is
          // linked as "c%23.png").
          const resolved = decoded(new URL(path, `http://site${pageDir}`).pathname);
          const file = fileOf(resolved);
          if (!file) {
            broken.push({ page, link: raw, reason: 'missing' });
            continue;
          }
          target = file;
        }
        if (fragment !== undefined && target.endsWith('.html') && !hasAnchor(target, fragment)) {
          broken.push({ page, link: raw, reason: 'anchor' });
        }
      }
    }
  };

  walk(outDir);
  return { pages, links, broken };
}

const REASONS: Record<BrokenReason, string> = {
  missing: 'no such page or file',
  anchor: 'no such anchor on the page',
  module: 'a module: link the build could not resolve',
};

/** The report, grouped by page, as `clearify check --built` prints it. */
export function formatSiteLinkReport(report: SiteLinkReport, dirLabel: string): string {
  if (report.broken.length === 0) {
    return `\n  ${dirLabel}: ${report.links} internal links on ${report.pages} pages, none broken.\n`;
  }
  const byPage = new Map<string, BrokenSiteLink[]>();
  for (const b of report.broken) {
    if (!byPage.has(b.page)) byPage.set(b.page, []);
    byPage.get(b.page)!.push(b);
  }
  const lines = [`\n  ${dirLabel}: ${report.broken.length} of ${report.links} internal links are broken:\n`];
  for (const [page, list] of byPage) {
    lines.push(`  ${page}`);
    for (const b of list) lines.push(`    ${b.link}  (${REASONS[b.reason]})`);
    lines.push('');
  }
  return lines.join('\n');
}
