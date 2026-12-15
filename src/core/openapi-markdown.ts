import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';

/** The key the build adds beside a `description`: its Markdown as HTML. */
export const DESCRIPTION_HTML_KEY = 'x-clearify-description-html';

// Link and image targets that may appear in the rendered HTML. Anything else
// (javascript:, data:, vbscript:) loses its target.
const SAFE_URL = /^(?:https?:|mailto:|#|\/|\.{0,2}\/|[^:]*$)/i;

/**
 * OpenAPI descriptions are CommonMark. Renders one to HTML, with GitHub
 * tables and strikethrough. Raw HTML in the source is dropped (not passed
 * through), and an unsafe link target is removed.
 */
export function descriptionToHtml(markdown: string): string {
  const mdast = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const hast = toHast(mdast); // without allowDangerousHtml, raw HTML nodes are left out
  const clean = (node: any) => {
    if (node.type === 'element') {
      for (const key of ['href', 'src']) {
        const value = node.properties?.[key];
        if (typeof value === 'string' && !SAFE_URL.test(value.trim())) delete node.properties[key];
      }
      if (node.tagName === 'a' && typeof node.properties?.href === 'string' && /^https?:/i.test(node.properties.href)) {
        node.properties.rel = 'noopener noreferrer';
      }
    }
    for (const child of node.children ?? []) clean(child);
  };
  clean(hast);
  return toHtml(hast);
}

// Values that are data, not documentation: a "description" inside them is
// part of an example, not prose to render.
const DATA_KEYS = new Set(['example', 'examples', 'default', 'enum', 'const', 'x-example']);

/**
 * Adds DESCRIPTION_HTML_KEY beside every string `description` in a spec,
 * leaving examples and defaults alone. Returns a new object; the input is
 * not changed. Objects reached twice (shared by reference) are rendered once.
 */
export function withDescriptionHtml<T>(spec: T): T {
  const seen = new Map<object, unknown>();
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (!value || typeof value !== 'object') return value;
    const done = seen.get(value);
    if (done) return done;
    const out: Record<string, unknown> = {};
    seen.set(value, out);
    for (const [key, child] of Object.entries(value)) {
      out[key] = DATA_KEYS.has(key) ? child : walk(child);
    }
    const description = (value as Record<string, unknown>).description;
    if (typeof description === 'string' && description.trim()) out[DESCRIPTION_HTML_KEY] = descriptionToHtml(description);
    return out;
  };
  return walk(spec) as T;
}
