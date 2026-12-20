import { readFileSync } from 'fs';
import matter from 'gray-matter';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { mdxjs } from 'micromark-extension-mdxjs';
import { mdxFromMarkdown } from 'mdast-util-mdx';
import { overviewAnchors, overviewMarkdown, OVERVIEW_SECTION_IDS } from './overview.js';
import { HeadingSlugger } from './heading-ids.js';
import { operationAnchorId } from './openapi-anchors.js';
import type { OpenAPITagGroup } from './openapi-parser.js';
import type { DocFile } from './navigation.js';

/**
 * One search hit: a page, a section of a page (an h2 or h3 with its text), or
 * an API operation. `path` carries the anchor of a section or operation.
 */
export interface SearchRecord {
  id: number;
  kind: 'page' | 'section' | 'operation';
  path: string;
  /** The page's title (for an operation, the API reference's label). */
  page: string;
  /** The section heading or the operation ("GET /orders"); empty for a page. */
  heading: string;
  /** Text that is searched; the first of it is shown as the excerpt. */
  text: string;
}

/** The records of one product (`key`), or of the site's own sections (`key` ""). */
export interface SearchShard {
  key: string;
  records: SearchRecord[];
}

/**
 * A longer text is split into several records with the same address (search
 * shows one hit per address), so a long section stays findable to its end
 * while each record stays small enough to rank well.
 */
const TEXT_LIMIT = 4000;

/**
 * A node's text. For a heading (`slug`) it is the text the built page has, so
 * slugs match the ids rehypeHeadingIds gives: an image adds nothing (an <img>
 * has no text) and a footnote reference adds its number. In body text an
 * image adds its alt text.
 */
function plain(node: any, notes?: Map<string, number>, slug = false): string {
  switch (node.type) {
    case 'code':
    case 'html':
    case 'yaml':
    case 'mdxjsEsm':
    case 'mdxFlowExpression':
    case 'mdxTextExpression':
    case 'definition':
      return '';
    case 'inlineCode':
    case 'text':
      return node.value;
    case 'image':
    case 'imageReference':
      return slug ? '' : node.alt ?? '';
    case 'footnoteReference':
      return String(notes?.get(String(node.identifier).toLowerCase()) ?? '');
    default:
      if (!Array.isArray(node.children)) return '';
      // Blocks read as separate sentences; inline content runs together.
      const sep = slug ? '' : node.type === 'root' || node.type === 'list' || node.type === 'listItem' || node.type === 'blockquote' ||
        node.type === 'table' || node.type === 'tableRow' || node.type === 'mdxJsxFlowElement' ? ' ' : '';
      return node.children.map((child: any) => plain(child, notes, slug)).join(sep);
  }
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A text in pieces of at most TEXT_LIMIT characters, cut between words. */
export function pieces(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > TEXT_LIMIT) {
    let cut = rest.lastIndexOf(' ', TEXT_LIMIT);
    if (cut <= 0) cut = TEXT_LIMIT;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}

/** One record per piece of its text. */
function split<T extends { text: string }>(record: T): T[] {
  return pieces(record.text).map((text) => ({ ...record, text }));
}

function parse(body: string, mdx: boolean): any | undefined {
  try {
    return fromMarkdown(body, {
      extensions: [gfm(), ...(mdx ? [mdxjs()] : [])],
      mdastExtensions: [gfmFromMarkdown(), ...(mdx ? [mdxFromMarkdown()] : [])],
    });
  } catch {
    return undefined;
  }
}

/**
 * A page's records: the page itself (its description and the text before its
 * first h2 or h3), then one per h2 and h3 with the text up to the next one.
 * Anchors follow the ids the build gives headings (core/heading-ids.ts): every
 * heading of the body counts, in order, so repeated headings get "-1", "-2".
 */
export function pageRecords(raw: string, routePath: string, fallbackTitle: string, mdx: boolean): Omit<SearchRecord, 'id'>[] {
  const { content, data } = matter(raw);
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : fallbackTitle;
  const description = typeof data.description === 'string' ? data.description : typeof data.summary === 'string' ? data.summary : '';
  const overview = overviewMarkdown(data);
  const tree = parse(content, mdx);

  const page = { kind: 'page' as const, path: routePath, page: title, heading: '', text: [description, overview ? plain(parse(overview, false) ?? { type: 'root', children: [] }) : ''] };
  const out: Omit<SearchRecord, 'id'>[] = [];
  if (!tree) {
    out.push(...split({ ...page, text: squash([...page.text, content].join(' ')) }));
    return out;
  }

  // Every heading takes its id in document order, nested ones included (a
  // heading inside a component still uses up its slug).
  // As in rehypeHeadingIds: reserved and explicit ids (an MDX <h2 id="...">)
  // first, then every other heading, JSX ones included, a slug of its text.
  const isHeading = (node: any) =>
    node.type === 'heading' || (/^mdxJsx(Flow|Text)Element$/.test(node.type) && /^h[1-6]$/.test(node.name ?? ''));
  const explicit = (h: any): string | undefined => {
    const attr = (h.attributes ?? []).find((a: any) => a.type === 'mdxJsxAttribute' && a.name === 'id');
    return typeof attr?.value === 'string' && attr.value ? attr.value : undefined;
  };
  // The renderer prints footnote definitions after the body, in the order the
  // notes are first referenced, and prints none that is never referenced. So
  // references are numbered in the body first, then definition by definition.
  const definitions = new Map<string, any>();
  const findDefinitions = (node: any) => {
    if (node.type === 'footnoteDefinition') definitions.set(String(node.identifier).toLowerCase(), node);
    if (Array.isArray(node.children)) node.children.forEach(findDefinitions);
  };
  findDefinitions(tree);
  const notes = new Map<string, number>();
  const body = (node: any, found: (n: any) => void) => {
    found(node);
    if (node.type !== 'footnoteDefinition' && Array.isArray(node.children)) node.children.forEach((c: any) => body(c, found));
  };
  const reference = (n: any) => {
    if (n.type === 'footnoteReference') {
      const id = String(n.identifier).toLowerCase();
      if (!notes.has(id)) notes.set(id, notes.size + 1);
    }
  };
  body(tree, reference);
  const rendered: any[] = []; // the footnote definitions that are printed, in order
  for (let i = 0; i < notes.size; i++) {
    const def = definitions.get([...notes.keys()][i]);
    if (!def) continue;
    rendered.push(def);
    // body() stops at a definition itself, so walk its children.
    def.children?.forEach((c: any) => body(c, reference));
  }
  // Every heading takes its id in rendered order, nested ones included (a
  // heading inside a component still uses up its slug).
  // As in rehypeHeadingIds: reserved and explicit ids (an MDX <h2 id="...">)
  // first, then every other heading, JSX ones included, a slug of its text.
  const headings: any[] = [];
  const visit = (node: any) => {
    if (isHeading(node)) {
      headings.push(node);
      return;
    }
    if (node.type === 'footnoteDefinition') return;
    if (Array.isArray(node.children)) node.children.forEach(visit);
  };
  visit(tree);
  for (const def of rendered) def.children?.forEach(visit);
  const slugger = new HeadingSlugger();
  // The overview template's own section ids and their older anchors are never
  // a body heading's: reserved as the page build reserves them
  // (remarkRelativeLinks, on any layout: overview page).
  if (data.layout === 'overview') {
    const aliases = overviewAnchors(data);
    for (const id of [...Object.values(OVERVIEW_SECTION_IDS), ...aliases.features, ...aliases.access]) slugger.add(id);
  }
  // The footnote footer's label is printed with this id before any body heading takes a slug.
  if (rendered.length) slugger.add('footnote-label');
  const anchors = new Map<any, string>();
  for (const h of headings) {
    const id = explicit(h);
    if (id) { slugger.add(id); anchors.set(h, id); }
  }
  // A JSX heading with any id attribute (an expression too) takes no slug, as in rehypeHeadingIds.
  const hasIdAttribute = (h: any) => (h.attributes ?? []).some((a: any) => a.type === 'mdxJsxAttribute' && a.name === 'id');
  for (const h of headings) if (!anchors.has(h) && !hasIdAttribute(h)) anchors.set(h, slugger.slug(plain(h, notes, true)) || slugger.add('section'));

  const sections: { heading: string; anchor: string; text: string[] }[] = [];
  let current: string[] = page.text;
  const hasHeading = (node: any): boolean =>
    node.type !== 'footnoteDefinition' && Array.isArray(node.children) && node.children.some((c: any) => c.type === 'heading' || hasHeading(c));
  // Markdown headings split the page into sections wherever they stand, inside
  // a component, list or quote included, in the order anchors were given.
  // Definitions are printed after the body: their children are split there.
  const printed = new Set(rendered);
  const split_ = (node: any) => {
    if (node.type === 'footnoteDefinition' && printed.has(node)) return;
    if (node.type === 'heading') {
      const text = squash(plain(node, notes, true));
      const anchor = anchors.get(node)!;
      if (node.depth === 2 || node.depth === 3) {
        sections.push({ heading: text, anchor, text: [] });
        current = sections[sections.length - 1].text;
        return;
      }
      // A # heading that repeats the title adds nothing; another one is text.
      if (node.depth === 1 && text === title) return;
    } else if (hasHeading(node)) {
      node.children.forEach(split_);
      return;
    }
    current.push(plain(node, notes));
  };
  tree.children.forEach(split_);
  for (const def of rendered) def.children?.forEach(split_);
  out.push(...split({ ...page, text: squash(page.text.join(' ')) }));
  for (const s of sections) {
    out.push(...split({ kind: 'section' as const, path: `${routePath}#${s.anchor}`, page: title, heading: s.heading, text: squash(s.text.join(' ')) }));
  }
  return out;
}

/** The records of a section's pages. */
export function docRecords(docs: DocFile[]): Omit<SearchRecord, 'id'>[] {
  return docs.flatMap((doc) =>
    pageRecords(readFileSync(doc.filePath, 'utf-8'), doc.routePath, doc.frontmatter.title ?? doc.routePath, /\.mdx$/i.test(doc.filePath)),
  );
}

/**
 * An operation's searchable text: its summary, then its operation id and its
 * tag where the summary does not already say them ("mailings.list" is often
 * both the summary and the id).
 */
export function operationText(summary: string, operationId: string | undefined, tag: string): string {
  const words = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const parts = [summary];
  const seen = new Set(words(summary));
  for (const extra of [operationId, tag]) {
    // Kept unless every word of it is already said: "list" is not in "Blacklist".
    if (extra && !words(extra).every((w) => seen.has(w))) parts.push(extra);
    if (extra) words(extra).forEach((w) => seen.add(w));
  }
  return squash(parts.join(' '));
}

/** One record per operation of an API reference, linking to its card. */
export function operationRecords(groups: OpenAPITagGroup[], basePath: string, label: string): Omit<SearchRecord, 'id'>[] {
  return groups.flatMap((group) =>
    group.operations.flatMap((op) => split({
      kind: 'operation' as const,
      path: `${basePath}#${operationAnchorId(group.tag, op.method, op.path)}`,
      page: label,
      heading: `${op.method} ${op.path}`,
      text: operationText(op.summary, op.operationId, group.tag),
    })),
  );
}

/** Number the records of each shard from 0, the id flexsearch keys them by. */
export function numbered(records: Omit<SearchRecord, 'id'>[]): SearchRecord[] {
  return records.map((r, id) => ({ id, ...r }));
}
