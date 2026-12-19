/**
 * Heading ids, set at build time so `#anchor` links work in the pre-rendered
 * HTML and after client-side navigation. Slugs follow GitHub's rule (the one
 * Markdown authors link against): lower case, punctuation removed, spaces
 * become "-", and a repeated slug gets "-1", "-2", ...
 */

export function headingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Slugs for a page's headings in order, made unique the way GitHub does. */
export class HeadingSlugger {
  private seen = new Map<string, number>();

  slug(text: string): string {
    const base = headingSlug(text);
    return base ? this.add(base) : '';
  }

  /** Register an id that is already set, so later headings do not reuse it. */
  add(base: string): string {
    let slug = base;
    while (this.seen.has(slug)) {
      const n = this.seen.get(base)! + 1;
      this.seen.set(base, n);
      slug = `${base}-${n}`;
    }
    this.seen.set(slug, 0);
    return slug;
  }
}

interface HastNode {
  type: string;
  tagName?: string;
  /** An MDX JSX element's name (`<h2>` written as JSX in an .mdx page). */
  name?: string;
  attributes?: { type: string; name?: string; value?: unknown }[];
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

/** A heading with no letter or digit ("???") still needs a target. */
const FALLBACK = 'section';

const isJsxHeading = (node: HastNode) =>
  (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && /^h[1-6]$/.test(node.name ?? '');

function explicitId(h: HastNode): string | undefined {
  if (h.type === 'element') {
    const id = h.properties?.id;
    return typeof id === 'string' && id ? id : undefined;
  }
  const attr = h.attributes?.find((a) => a.type === 'mdxJsxAttribute' && a.name === 'id');
  return typeof attr?.value === 'string' && attr.value ? attr.value : undefined;
}

/** An `id` attribute written as an expression (`id={"x"}`) has no known string but is still an id. */
function hasIdAttribute(h: HastNode): boolean {
  if (h.type === 'element') return explicitId(h) !== undefined;
  return !!h.attributes?.some((a) => a.type === 'mdxJsxAttribute' && a.name === 'id');
}

function setId(h: HastNode, id: string) {
  if (h.type === 'element') {
    h.properties ??= {};
    h.properties.id = id;
  } else {
    (h.attributes ??= []).push({ type: 'mdxJsxAttribute', name: 'id', value: id });
  }
}

/**
 * rehype plugin: give every h1 to h6 without an id one from its text, a
 * heading written as JSX in an .mdx page included. Ids a page's template sets
 * outside the Markdown (`file.data.reservedHeadingIds`, an overview page's
 * "features" and "get-access") are never given to a heading of the body.
 */
export function rehypeHeadingIds() {
  return (tree: HastNode, file?: { data?: Record<string, unknown> }) => {
    const headings: HastNode[] = [];
    const visit = (node: HastNode) => {
      if ((node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) || isJsxHeading(node)) {
        headings.push(node);
        return;
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
    // Reserved and explicit ids are taken first, so a generated id never
    // repeats one, wherever on the page the explicit heading stands.
    const slugger = new HeadingSlugger();
    const reserved = file?.data?.reservedHeadingIds;
    if (Array.isArray(reserved)) for (const id of reserved) if (typeof id === 'string') slugger.add(id);
    for (const h of headings) {
      const id = explicitId(h);
      if (id) slugger.add(id);
    }
    for (const h of headings) {
      if (hasIdAttribute(h)) continue;
      setId(h, slugger.slug(textOf(h)) || slugger.add(FALLBACK));
    }
  };
}
