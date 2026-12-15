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
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Slugs for a page's headings in order, made unique the way GitHub does. */
export class HeadingSlugger {
  private seen = new Map<string, number>();

  slug(text: string): string {
    return this.add(headingSlug(text));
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
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

/** rehype plugin: give every h1 to h6 without an id one from its text. */
export function rehypeHeadingIds() {
  return (tree: HastNode) => {
    const slugger = new HeadingSlugger();
    const visit = (node: HastNode) => {
      if (node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) {
        node.properties ??= {};
        const existing = node.properties.id;
        if (typeof existing === 'string' && existing) {
          slugger.add(existing);
        } else {
          const id = slugger.slug(textOf(node));
          if (id) node.properties.id = id;
        }
        return;
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
  };
}
