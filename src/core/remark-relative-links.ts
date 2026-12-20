import { realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { visit } from 'unist-util-visit';
import type { Root } from 'mdast';
import matter from 'gray-matter';
import { overviewAddresses, OVERVIEW_SECTION_IDS, overviewAnchors } from './overview.js';

/**
 * Relative links and images in Markdown, resolved against the file they are
 * written in (the way GitHub and editors read them), not against the page URL:
 *
 * - a link to another page (`./setup.md`, `setup.md#install`, `../guide/`,
 *   `guide/README.md`) becomes that page's route, so it works under a section
 *   basePath and a hub prefix;
 * - an image or any other local file (`./images/a.png`, `./files/a.pdf`)
 *   becomes an import, so the build copies it into the output (hashed) and
 *   the page points at the copy.
 *
 * - a cross-module link (`module:storage/quickstart#install`) becomes the
 *   address of that page in the hub: in a hub, `storage` is the base path
 *   of a section a built tab pulled in (`/storage`); in a module's own site it is read against
 *   `hubProject.hubUrl` (`https://docs.example.org/storage/quickstart`).
 *
 * A target that does not exist is left as written, with a warning naming the
 * page: one broken image must not stop a hub that builds many products.
 * `clearify check --built` then fails on it.
 */

const MARKDOWN = new Set(['.md', '.mdx']);
const FOLDER_PAGES = ['index.md', 'index.mdx', 'README.md', 'readme.md'];

/** Source file (absolute) to page route, for every page of the site. */
let pageRoutes = new Map<string, string>();
/** Every page route, and the base paths of API references (pages below them). */
let knownRoutes = new Set<string>();
let apiBases: string[] = [];
/** Folders a copied file must lie in: the docs folders (and the folder of a
 * root README or changelog). Markdown pulled from another repository cannot
 * publish a file of the machine that builds the hub. */
let assetRoots: string[] = [];
/** Base paths of the hub's built tabs ("/storage"), longest first. */
let moduleBases: string[] = [];
/** The parent hub of a module's own site, for `module:` links. */
let hubUrl: string | undefined;

/** The real path, so a symlinked folder (macOS /var is /private/var) matches
 * the path the bundler reports. */
function canonical(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

export function setLinkTargets(targets: {
  routes: Iterable<{ filePath: string; path: string }>;
  apiBasePaths?: string[];
  roots?: string[];
  /** Base paths of the hub's built tabs, the targets of `module:` links. */
  modules?: string[];
  /** A module's parent hub (`hubProject.hubUrl`), when the site is not one. */
  hubUrl?: string;
}) {
  pageRoutes = new Map();
  knownRoutes = new Set();
  for (const route of targets.routes) {
    pageRoutes.set(canonical(route.filePath), route.path);
    knownRoutes.add(route.path);
  }
  apiBases = targets.apiBasePaths ?? [];
  assetRoots = (targets.roots ?? []).map((root) => canonical(root));
  moduleBases = [...new Set((targets.modules ?? []).map((base) => base.replace(/\/+$/, '')).filter((base) => base.startsWith('/') && base.length > 1))]
    .sort((a, b) => b.length - a.length);
  hubUrl = targets.hubUrl?.replace(/\/+$/, '') || undefined;
}

function isModuleLink(url: unknown): url is string {
  return typeof url === 'string' && /^module:/i.test(url);
}

/**
 * The address of a `module:` link, or undefined (with a warning) when the
 * build cannot resolve it; the link is then left as written.
 */
function moduleAddress(url: string, page: string, report: Warn = warn): string | undefined {
  const rest = url.slice('module:'.length);
  const cut = rest.search(/[?#]/);
  const suffix = cut === -1 ? '' : rest.slice(cut);
  const path = (cut === -1 ? rest : rest.slice(0, cut)).replace(/^\/+|\/+$/g, '');
  if (!path) {
    report(`${page}: the link "${url}" names no module; write module:<module>/<page>.`);
    return undefined;
  }
  if (moduleBases.length > 0) {
    const base = moduleBases.find((b) => path === b.slice(1) || path.startsWith(`${b.slice(1)}/`));
    if (!base) {
      const names = moduleBases.map((b) => b.slice(1)).sort().join(', ');
      report(`${page}: the link "${url}" names no module of this hub (modules: ${names}); it is left as written.`);
      return undefined;
    }
    const address = `/${path}`;
    if (!isKnownAddress(address)) warn(`${page}: the link "${url}" names no page of the module "${base.slice(1)}".`);
    return address + suffix;
  }
  if (hubUrl) return `${hubUrl}/${path}${suffix}`;
  report(`${page}: the link "${url}" needs a hub: build it in a hub, or set hubProject.hubUrl. It is left as written.`);
  return undefined;
}

function isKnownAddress(address: string): boolean {
  return knownRoutes.has(address) || apiBases.some((base) => address === base || address.startsWith(`${base}/`));
}

function isInsideRoots(file: string): boolean {
  const real = canonical(file);
  return assetRoots.some((root) => {
    const rel = relative(root, real);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
}

type Warn = (message: string) => void;
let warn: Warn = (message) => console.warn(`[clearify] ${message}`);

/** Tests replace the warning sink. */
export function setRelativeLinkWarn(sink: Warn) {
  warn = sink;
}

function isRelative(url: string): boolean {
  if (!url || url.startsWith('#') || url.startsWith('/') || url.startsWith('\\')) return false;
  // A scheme (https:, mailto:, data:) or a Windows drive letter.
  return !/^[a-z][a-z0-9+.-]*:/i.test(url);
}

function splitUrl(url: string): { path: string; suffix: string } {
  const cut = url.search(/[?#]/);
  // A Windows-style separator (..\\img\\a.png) reads as a slash.
  const raw = (cut === -1 ? url : url.slice(0, cut)).replace(/\\/g, '/');
  let path = raw;
  try {
    path = decodeURIComponent(raw);
  } catch {
    // keep the raw path
  }
  return { path, suffix: cut === -1 ? '' : url.slice(cut) };
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** The route of the page a relative path names, if it names one. */
function pageRoute(target: string, written: string): string | undefined {
  const candidates: string[] = [];
  const ext = extname(target);
  if (MARKDOWN.has(ext)) {
    candidates.push(target);
    // README.md and index.md mean their folder.
    if (/^(readme|index)\.mdx?$/i.test(basename(target))) {
      for (const page of FOLDER_PAGES) candidates.push(join(dirname(target), page));
    }
  } else {
    // ./setup, ./guide/ and a dotted name such as ./release-1.0
    candidates.push(`${target}.md`, `${target}.mdx`);
    for (const page of FOLDER_PAGES) candidates.push(join(target, page));
  }
  for (const candidate of candidates) {
    const route = pageRoutes.get(canonical(candidate));
    if (route) return route;
  }
  return undefined;
}

/** A relative address read from a page's route: from the route itself for a
 * folder page, else from its parent. Undefined when it climbs above the site. */
function routeRelative(sourceRoute: string, folderPage: boolean, path: string): string | undefined {
  const base = folderPage ? sourceRoute : sourceRoute.replace(/\/[^/]*$/, '');
  const segments = base.split('/').filter(Boolean);
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (segments.length === 0) return undefined;
      segments.pop();
    } else segments.push(part);
  }
  return '/' + segments.join('/');
}

function importSpecifier(fromDir: string, target: string): string {
  const rel = relative(fromDir, target).split(sep).join('/');
  return `${rel.startsWith('.') ? rel : `./${rel}`}?url`;
}

function program(body: unknown[]) {
  return { type: 'Program', sourceType: 'module', body, comments: [] };
}

function urlExpression(name: string, suffix: string) {
  const id = { type: 'Identifier', name };
  const expression = suffix
    ? { type: 'BinaryExpression', operator: '+', left: id, right: { type: 'Literal', value: suffix, raw: JSON.stringify(suffix) } }
    : id;
  return {
    type: 'mdxJsxAttributeValueExpression',
    value: suffix ? `${name} + ${JSON.stringify(suffix)}` : name,
    data: { estree: program([{ type: 'ExpressionStatement', expression }]) },
  };
}

function attribute(name: string, value: unknown) {
  return { type: 'mdxJsxAttribute', name, value };
}

/** What a link or image address of a page names: a page (its route) or a
 * local file to publish (its absolute path). */
export type LinkTarget = { route: string } | { file: string; suffix: string };

/** Where a page's source file is served, and whether it is a folder page. */
function sourceOf(sourcePath: string) {
  const sourceRoute = pageRoutes.get(canonical(sourcePath));
  // A page served at its folder (index.md at /guide) starts its links in
  // that folder; any other page (README.md at /guide/README) in its parent.
  const stem = basename(sourcePath).replace(/\.mdx?$/i, '').toLowerCase();
  const folderPage = sourceRoute !== undefined && sourceRoute.split('/').pop()?.toLowerCase() !== stem;
  return { sourceRoute, folderPage };
}

/**
 * Resolves a relative address written in a page (`./setup.md#install`,
 * `./images/a.png`), as the build does. Undefined, after a report, when it
 * is not relative or names nothing this site publishes: it stays as written.
 * The Markdown copies of pages use it too, with a silent report.
 */
export function resolveLinkTarget(url: string, kind: 'link' | 'image', sourcePath: string, report: Warn = warn): LinkTarget | undefined {
  if (!isRelative(url)) return undefined;
  const { path, suffix } = splitUrl(url);
  if (!path) return undefined;
  const fromDir = dirname(sourcePath);
  const page = relative(process.cwd(), sourcePath) || sourcePath;
  const target = resolve(fromDir, path);
  if (kind === 'link') {
    const route = pageRoute(target, path);
    if (route) return { route: route + suffix };
    if (!isFile(target)) {
      // No page file and no file: an address beside this page, as its
      // file reads (api.md at /x/api links ./api-reference to
      // /x/api-reference), not from the served URL, whose trailing slash
      // adds a level. This reaches pages without a Markdown file, such as
      // an API reference; an address the site does not have is a typo.
      const { sourceRoute, folderPage } = sourceOf(sourcePath);
      const address = !MARKDOWN.has(extname(target)) && sourceRoute ? routeRelative(sourceRoute, folderPage, path) : undefined;
      if (address && isKnownAddress(address)) return { route: address + suffix };
      report(`${page}: the link "${url}" names no page or file of this site; it is left as written.`);
      return undefined;
    }
  }
  if (!isFile(target)) {
    report(`${page}: the ${kind === 'image' ? 'image' : 'link'} "${url}" names no file; it is left as written.`);
    return undefined;
  }
  if (!isInsideRoots(target)) {
    report(`${page}: "${url}" lies outside the docs folder, so it is not published; it is left as written.`);
    return undefined;
  }
  return { file: target, suffix };
}

/** The address of a `module:` link, or undefined (after a report) when the
 * build cannot resolve it. */
export function resolveModuleLink(url: string, sourcePath: string, report: Warn = warn): string | undefined {
  if (!isModuleLink(url)) return undefined;
  return moduleAddress(url, relative(process.cwd(), sourcePath) || sourcePath, report);
}

export function remarkRelativeLinks() {
  return (tree: Root, file: { path?: string; history?: string[]; data?: Record<string, unknown> }) => {
    const source = file.path ?? file.history?.[file.history.length - 1];
    if (!source) return;
    const sourcePath = source.split('?')[0];
    const fromDir = dirname(sourcePath);
    const page = relative(process.cwd(), sourcePath) || sourcePath;
    const imports = new Map<string, string>();

    const assetName = (target: string) => {
      const spec = importSpecifier(fromDir, target);
      let name = imports.get(spec);
      if (!name) {
        name = `__clearifyAsset${imports.size}`;
        imports.set(spec, name);
      }
      return name;
    };

    /** A page route, an asset import name, or undefined to leave it as written. */
    const resolveUrl = (url: string, kind: 'link' | 'image') => {
      const resolved = resolveLinkTarget(url, kind, sourcePath);
      if (!resolved || 'route' in resolved) return resolved;
      return { asset: assetName(resolved.file), suffix: resolved.suffix };
    };

    // Reference-style links and images read their address from a definition.
    const definitions = new Map<string, any>();
    visit(tree, 'definition', (node: any) => {
      definitions.set(String(node.identifier).toLowerCase(), node);
    });
    const definitionUsedForFile = new Set<any>();

    const toImage = (url: string, alt: string, title: string | null | undefined) => {
      const resolved = resolveUrl(url, 'image');
      if (!resolved || 'route' in resolved) return undefined;
      const attributes: unknown[] = [attribute('src', urlExpression(resolved.asset!, resolved.suffix)), attribute('alt', alt ?? '')];
      if (title) attributes.push(attribute('title', title));
      return { type: 'mdxJsxTextElement', name: 'img', attributes, children: [] };
    };
    const toFileLink = (resolved: { asset?: string; suffix?: string }, title: string | null | undefined, children: unknown[]) => {
      const attributes: unknown[] = [attribute('href', urlExpression(resolved.asset!, resolved.suffix ?? ''))];
      if (title) attributes.push(attribute('title', title));
      return { type: 'mdxJsxTextElement', name: 'a', attributes, children };
    };

    visit(tree, (node: any, index, parent: any) => {
      if (node.type === 'link' && isModuleLink(node.url)) {
        const address = moduleAddress(node.url, page);
        if (address) node.url = address;
        return;
      }
      if (node.type === 'link') {
        const resolved = resolveUrl(node.url, 'link');
        if (!resolved) return;
        if ('route' in resolved) {
          node.url = resolved.route;
          return;
        }
        if (parent && index !== undefined) parent.children[index] = toFileLink(resolved, node.title, node.children);
        return;
      }

      if (node.type === 'image') {
        const img = toImage(node.url, node.alt, node.title);
        if (img && parent && index !== undefined) parent.children[index] = img;
        return;
      }

      if (node.type === 'imageReference' || node.type === 'linkReference') {
        const definition = definitions.get(String(node.identifier).toLowerCase());
        if (!definition || !parent || index === undefined || !isRelative(definition.url)) return;
        if (node.type === 'imageReference') {
          const img = toImage(definition.url, node.alt, definition.title);
          if (img) {
            parent.children[index] = img;
            definitionUsedForFile.add(definition);
          }
          return;
        }
        const resolved = resolveUrl(definition.url, 'link');
        if (resolved && !('route' in resolved)) {
          parent.children[index] = toFileLink(resolved, definition.title, node.children);
          definitionUsedForFile.add(definition);
        }
        return;
      }

      // JSX written in an .mdx page: <img src="./a.png" />, and the href of
      // any element (<a>, <Card>, <ProjectCard>).
      if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name) {
        const key = node.name === 'img' ? 'src' : 'href';
        const attr = node.attributes?.find((a: any) => a.type === 'mdxJsxAttribute' && a.name === key && typeof a.value === 'string');
        if (!attr) return;
        if (key === 'href' && isModuleLink(attr.value)) {
          const address = moduleAddress(attr.value, page);
          if (address) attr.value = address;
          return;
        }
        const resolved = resolveUrl(attr.value, node.name === 'img' ? 'image' : 'link');
        if (!resolved) return;
        attr.value = 'route' in resolved ? resolved.route : urlExpression(resolved.asset!, resolved.suffix);
      }
    });

    // A definition naming a page becomes its route (the references keep
    // pointing at it); one naming a file was replaced at each use above.
    for (const definition of definitions.values()) {
      if (isModuleLink(definition.url)) {
        const address = moduleAddress(definition.url, page);
        if (address) definition.url = address;
        continue;
      }
      if (definitionUsedForFile.has(definition) || !isRelative(definition.url)) continue;
      const { path } = splitUrl(definition.url);
      const route = path ? pageRoute(resolve(fromDir, path), path) : undefined;
      if (route) definition.url = route + splitUrl(definition.url).suffix;
    }

    // An overview page's links live in its frontmatter (quickstart, reference,
    // each feature's href). They resolve like links in the text, and the page
    // gets them as `export const clearifyLinks = { written: address }`; the
    // frontmatter itself is left as written.
    const yamlNode: any = tree.children.find((n: any) => n.type === 'yaml');
    if (yamlNode) {
      let data: Record<string, unknown> = {};
      try {
        data = matter(`---\n${yamlNode.value}\n---\n`).data;
      } catch {
        // an unreadable frontmatter fails elsewhere, with its own message
      }
      // The template's section ids are reserved for rehypeHeadingIds.
      if (data.layout === 'overview') {
        file.data ??= {};
        const aliases = overviewAnchors(data);
        file.data.reservedHeadingIds = [...Object.values(OVERVIEW_SECTION_IDS), ...aliases.features, ...aliases.access];
      }
      const resolvedLinks: [string, string][] = [];
      for (const written of overviewAddresses(data)) {
        let address: string | undefined;
        if (isModuleLink(written)) address = moduleAddress(written, page);
        else {
          const resolved = resolveUrl(written, 'link');
          if (resolved && 'route' in resolved) address = resolved.route;
          else if (resolved) warn(`${page}: the overview link "${written}" names a file, not a page; it is left as written.`);
        }
        if (address && address !== written) resolvedLinks.push([written, address]);
      }
      if (resolvedLinks.length > 0) {
        const object = {
          type: 'ObjectExpression',
          properties: resolvedLinks.map(([from, to]) => ({
            type: 'Property',
            kind: 'init',
            method: false,
            shorthand: false,
            computed: false,
            key: { type: 'Literal', value: from, raw: JSON.stringify(from) },
            value: { type: 'Literal', value: to, raw: JSON.stringify(to) },
          })),
        };
        tree.children.push({
          type: 'mdxjsEsm',
          value: `export const clearifyLinks = ${JSON.stringify(Object.fromEntries(resolvedLinks))};`,
          data: {
            estree: program([
              {
                type: 'ExportNamedDeclaration',
                specifiers: [],
                source: null,
                declaration: {
                  type: 'VariableDeclaration',
                  kind: 'const',
                  declarations: [{ type: 'VariableDeclarator', id: { type: 'Identifier', name: 'clearifyLinks' }, init: object }],
                },
              },
            ]),
          },
        } as any);
      }
    }

    if (imports.size === 0) return;
    const declarations = [...imports].map(([spec, name]) => ({
      type: 'ImportDeclaration',
      specifiers: [{ type: 'ImportDefaultSpecifier', local: { type: 'Identifier', name } }],
      source: { type: 'Literal', value: spec, raw: JSON.stringify(spec) },
    }));
    tree.children.unshift({
      type: 'mdxjsEsm',
      value: [...imports].map(([spec, name]) => `import ${name} from ${JSON.stringify(spec)};`).join('\n'),
      data: { estree: program(declarations) },
    } as any);
  };
}

