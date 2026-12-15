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

/** rehype plugin: give every h1 to h6 without an id one from its text. */
export function rehypeHeadingIds() {
  return (tree: HastNode) => {
    const headings: HastNode[] = [];
    const visit = (node: HastNode) => {
      if (node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) {
        headings.push(node);
        return;
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
    // Explicit ids are reserved first, so a generated id never takes one,
    // wherever on the page the explicit heading stands.
    const slugger = new HeadingSlugger();
    const explicit = (h: HastNode) => {
      const id = h.properties?.id;
      return typeof id === 'string' && id ? id : undefined;
    };
    for (const h of headings) {
      const id = explicit(h);
      if (id) slugger.add(id);
    }
    for (const h of headings) {
      if (explicit(h)) continue;
      h.properties ??= {};
      h.properties.id = slugger.slug(textOf(h)) || slugger.add(FALLBACK);
    }
  };
}
