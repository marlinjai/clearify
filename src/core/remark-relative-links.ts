import { realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { visit } from 'unist-util-visit';
import type { Root } from 'mdast';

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
 * A target that does not exist is left as written, with a warning naming the
 * page: one broken image must not stop a hub that builds many products.
 */

const MARKDOWN = new Set(['.md', '.mdx']);
const FOLDER_PAGES = ['index.md', 'index.mdx', 'README.md', 'readme.md'];

/** Source file (absolute) to page route, for every page of the site. */
let pageRoutes = new Map<string, string>();

/** The real path, so a symlinked folder (macOS /var is /private/var) matches
 * the path the bundler reports. */
function canonical(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

export function setPageRoutes(routes: Iterable<{ filePath: string; path: string }>) {
  pageRoutes = new Map();
  for (const route of routes) pageRoutes.set(canonical(route.filePath), route.path);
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
  const raw = cut === -1 ? url : url.slice(0, cut);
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
  } else if (!ext || written.endsWith('/')) {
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

export function remarkRelativeLinks() {
  return (tree: Root, file: { path?: string; history?: string[] }) => {
    const source = file.path ?? file.history?.[file.history.length - 1];
    if (!source) return;
    const sourcePath = source.split('?')[0];
    const fromDir = dirname(sourcePath);
    const page = relative(process.cwd(), sourcePath) || sourcePath;
    const imports = new Map<string, string>();
    const sourceRoute = pageRoutes.get(canonical(sourcePath));
    // index.md and README.md are their folder's page: links start in it.
    const folderPage = /^(index|readme)\.mdx?$/i.test(basename(sourcePath));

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
      if (!isRelative(url)) return undefined;
      const { path, suffix } = splitUrl(url);
      if (!path) return undefined;
      const target = resolve(fromDir, path);
      if (kind === 'link') {
        const route = pageRoute(target, path);
        if (route) return { route: route + suffix };
        // No file, no extension: an address relative to this page as its file
        // reads (api.md at /x/api links ./api-reference to /x/api-reference),
        // not to the served URL, whose trailing slash adds a level. Pages
        // without a Markdown file (an API reference) are reached this way.
        const address = !extname(target) && sourceRoute ? routeRelative(sourceRoute, folderPage, path) : undefined;
        if (address) return { route: address + suffix };
        if (MARKDOWN.has(extname(target)) || !extname(target)) {
          warn(`${page}: the link "${url}" names no page of this site; it is left as written.`);
          return undefined;
        }
      }
      if (!isFile(target)) {
        warn(`${page}: the ${kind === 'image' ? 'image' : 'link'} "${url}" names no file; it is left as written.`);
        return undefined;
      }
      return { asset: assetName(target), suffix };
    };

    visit(tree, (node: any, index, parent: any) => {
      if (node.type === 'definition') {
        // Reference-style links: a page link rewrites in place. A file stays a
        // string here, so it is copied only when written inline.
        const resolved = resolveUrl(node.url, 'link');
        if (resolved && 'route' in resolved) node.url = resolved.route;
        return;
      }

      if (node.type === 'link') {
        const resolved = resolveUrl(node.url, 'link');
        if (!resolved) return;
        if ('route' in resolved) {
          node.url = resolved.route;
          return;
        }
        if (!parent || index === undefined) return;
        const attributes: unknown[] = [attribute('href', urlExpression(resolved.asset!, resolved.suffix))];
        if (node.title) attributes.push(attribute('title', node.title));
        parent.children[index] = { type: 'mdxJsxTextElement', name: 'a', attributes, children: node.children };
        return;
      }

      if (node.type === 'image') {
        const resolved = resolveUrl(node.url, 'image');
        if (!resolved || !parent || index === undefined) return;
        if ('route' in resolved) {
          node.url = resolved.route;
          return;
        }
        const attributes: unknown[] = [attribute('src', urlExpression(resolved.asset!, resolved.suffix)), attribute('alt', node.alt ?? '')];
        if (node.title) attributes.push(attribute('title', node.title));
        parent.children[index] = { type: 'mdxJsxTextElement', name: 'img', attributes, children: [] };
        return;
      }

      // JSX written in an .mdx page: <img src="./a.png" />, and the href of
      // any element (<a>, <Card>, <ProjectCard>).
      if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name) {
        const key = node.name === 'img' ? 'src' : 'href';
        const attr = node.attributes?.find((a: any) => a.type === 'mdxJsxAttribute' && a.name === key && typeof a.value === 'string');
        if (!attr) return;
        const resolved = resolveUrl(attr.value, node.name === 'img' ? 'image' : 'link');
        if (!resolved) return;
        attr.value = 'route' in resolved ? resolved.route : urlExpression(resolved.asset!, resolved.suffix);
      }
    });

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

