import matter from 'gray-matter';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toMarkdown } from 'mdast-util-to-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown, gfmToMarkdown } from 'mdast-util-gfm';
import { mdxjs } from 'micromark-extension-mdxjs';
import { mdxFromMarkdown, mdxToMarkdown } from 'mdast-util-mdx';
import { overviewMarkdown } from './overview.js';
import { resolveLinkTarget, resolveModuleLink } from './remark-relative-links.js';

/**
 * The Markdown copy of a page, published beside it as `<route>.md` for
 * readers who want the source and for AI agents (llms.txt links to it).
 *
 * It is the page's own Markdown with what only works inside the site
 * resolved: links to pages, `module:` links and images become absolute
 * addresses, so the file works wherever it is read. MDX imports, exports and
 * `{expressions}` (code that only runs in the site) are left out; JSX
 * elements stay, with their text.
 */
export interface PageMarkdownInput {
  /** The page's source, frontmatter included. */
  raw: string;
  /** Absolute path of the source file; relative links resolve from it. */
  sourcePath: string;
  /** The page's route, e.g. `/shop/quickstart`. */
  routePath: string;
  title: string;
  /** An address of the site (`/shop`, `/assets/a-1f2e.png`) made absolute. */
  absolute: (path: string) => string;
  /** The published address of a local file the build copied, if it did. */
  assetUrl: (file: string) => string | undefined;
  /** Told when the page cannot be parsed and is published as written. */
  warn?: (message: string) => void;
}

const silent = () => {};

export { markdownCopyPath } from './page-markdown-path.js';

export function pageMarkdown(input: PageMarkdownInput): string {
  const { raw, sourcePath, routePath, title, absolute, assetUrl, warn } = input;
  let data: Record<string, unknown> = {};
  let content = raw;
  try {
    const parsed = matter(raw);
    data = parsed.data;
    content = parsed.content;
  } catch {
    // frontmatter the build could not read fails the build elsewhere
  }
  // An overview page's template text comes first, as the page shows it.
  const overview = overviewMarkdown(data);
  const body = overview ? `${overview}\n\n${content}` : content;
  const mdx = /\.mdx$/i.test(sourcePath);

  let markdown: string;
  try {
    const tree: any = fromMarkdown(body, {
      extensions: mdx ? [gfm(), mdxjs()] : [gfm()],
      mdastExtensions: mdx ? [gfmFromMarkdown(), mdxFromMarkdown()] : [gfmFromMarkdown()],
    });
    rewrite(tree, { sourcePath, routePath, absolute, assetUrl });
    markdown = toMarkdown(tree, { bullet: '-', extensions: mdx ? [gfmToMarkdown(), mdxToMarkdown()] : [gfmToMarkdown()] });
  } catch (error) {
    // A page the parser cannot read is published as written, its links
    // unresolved: say so, the build itself may have read it differently.
    warn?.(`${sourcePath}: its Markdown copy is published as written, links not resolved (${error instanceof Error ? error.message.split('\n')[0] : String(error)})`);
    markdown = body;
  }
  markdown = markdown.trim();
  // The title, unless the page starts with its own.
  if (markdown.startsWith('# ')) return `${markdown}\n`;
  return markdown ? `# ${title}\n\n${markdown}\n` : `# ${title}\n`;
}

function rewrite(
  tree: any,
  ctx: { sourcePath: string; routePath: string; absolute: (path: string) => string; assetUrl: (file: string) => string | undefined },
) {
  const address = (url: unknown, kind: 'link' | 'image'): string | undefined => {
    if (typeof url !== 'string' || !url) return undefined;
    if (/^module:/i.test(url)) {
      const resolved = resolveModuleLink(url, ctx.sourcePath, silent);
      return resolved === undefined ? undefined : resolved.startsWith('/') ? ctx.absolute(resolved) : resolved;
    }
    // A section of this page: its place on the page's HTML address.
    if (url.startsWith('#')) return kind === 'link' ? ctx.absolute(ctx.routePath) + url : undefined;
    if (url.startsWith('/') && !url.startsWith('//')) return ctx.absolute(url);
    const resolved = resolveLinkTarget(url, kind, ctx.sourcePath, silent);
    if (!resolved) return undefined;
    if ('route' in resolved) return ctx.absolute(resolved.route);
    const published = ctx.assetUrl(resolved.file);
    return published === undefined ? undefined : ctx.absolute(published) + resolved.suffix;
  };

  const walk = (node: any) => {
    if (Array.isArray(node.children)) {
      // Code that only runs in the site: imports, exports, {expressions}.
      node.children = node.children.filter(
        (child: any) => !['mdxjsEsm', 'mdxFlowExpression', 'mdxTextExpression'].includes(child.type),
      );
      for (const child of node.children) walk(child);
    }
    if (node.type === 'link' || node.type === 'definition') {
      const next = address(node.url, 'link');
      if (next !== undefined) node.url = next;
    } else if (node.type === 'image') {
      const next = address(node.url, 'image');
      if (next !== undefined) node.url = next;
    } else if (node.type === 'html' && typeof node.value === 'string') {
      // Raw HTML in a .md page: its href and src attributes.
      node.value = node.value.replace(
        /(\s(href|src)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi,
        (whole: string, lead: string, name: string, double?: string, single?: string) => {
          const value = double ?? single ?? '';
          const next = address(value, name.toLowerCase() === 'src' ? 'image' : 'link');
          return next === undefined ? whole : `${lead}"${next.replace(/"/g, '&quot;')}"`;
        },
      );
    } else if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name) {
      for (const attr of node.attributes ?? []) {
        if (attr.type !== 'mdxJsxAttribute' || typeof attr.value !== 'string') continue;
        if (attr.name === 'href' || (attr.name === 'src' && node.name === 'img')) {
          const next = address(attr.value, attr.name === 'src' ? 'image' : 'link');
          if (next !== undefined) attr.value = next;
        }
      }
    }
  };
  walk(tree);
}
