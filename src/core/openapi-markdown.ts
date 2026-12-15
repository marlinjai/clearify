import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';

/** The key the build adds beside a `description`: its Markdown as HTML. */
export const DESCRIPTION_HTML_KEY = 'x-clearify-description-html';
/** The same without links, for a response description (shown inside a button). */
export const DESCRIPTION_TEXT_HTML_KEY = 'x-clearify-description-text-html';

// Link and image targets that may appear in the rendered HTML. Anything else
// (javascript:, data:, vbscript:) loses its target.
// A protocol-relative "//host" is not relative and is removed as well.
const SAFE_URL = /^(?:https?:|mailto:|#|\/(?!\/)|\.{1,2}\/|[^:/][^:]*$)/i;

/**
 * OpenAPI descriptions are CommonMark. Renders one to HTML, with GitHub
 * tables and strikethrough. Raw HTML in the source is dropped (not passed
 * through), and an unsafe link target is removed.
 */
export function descriptionToHtml(markdown: string, options: { links?: boolean } = {}): string {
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
      // Without links (inside a button): the link becomes its text, on the
      // tree, so no attribute value is ever re-read as markup.
      if (node.tagName === 'a' && options.links === false) {
        node.tagName = 'span';
        node.properties = {};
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
// Maps whose keys are names chosen by the spec author (a property may be
// called "example"); there those words are names, not data.
const NAME_MAPS = new Set([
  'properties', 'patternProperties', '$defs', 'definitions', 'paths', 'schemas', 'parameters',
  'requestBodies', 'headers', 'securitySchemes', 'links', 'callbacks', 'content', 'encoding',
  'variables', 'webhooks', 'pathItems',
]);

/** A copy of a data value without any HTML key, at any depth. */
function stripHtmlKeys(value: unknown, seen = new Map<object, unknown>()): unknown {
  if (Array.isArray(value)) return value.map((v) => stripHtmlKeys(v, seen));
  if (!value || typeof value !== 'object') return value;
  const done = seen.get(value);
  if (done) return done;
  const out: Record<string, unknown> = {};
  seen.set(value, out);
  for (const [key, child] of Object.entries(value)) {
    if (key !== DESCRIPTION_HTML_KEY && key !== DESCRIPTION_TEXT_HTML_KEY) out[key] = stripHtmlKeys(child, seen);
  }
  return out;
}

/**
 * Adds DESCRIPTION_HTML_KEY beside every string `description` in a spec,
 * leaving examples and defaults alone. Returns a new object; the input is
 * not changed. Objects reached twice (shared by reference) are rendered once.
 */
export function withDescriptionHtml<T>(spec: T): T {
  const seen = new Map<object, unknown>();
  // The same text (a parameter shared by many operations) is rendered once.
  const rendered = new Map<string, string>();
  const render = (text: string, links: boolean) => {
    const key = `${links ? 'l' : 't'}:${text}`;
    let html = rendered.get(key);
    if (html === undefined) rendered.set(key, (html = descriptionToHtml(text, { links })));
    return html;
  };
  const walk = (value: unknown, inResponses = false, inNameMap = false): unknown => {
    if (Array.isArray(value)) return value.map((v) => walk(v));
    if (!value || typeof value !== 'object') return value;
    const done = seen.get(value);
    if (done) return done;
    const out: Record<string, unknown> = {};
    seen.set(value, out);
    for (const [key, child] of Object.entries(value)) {
      // HTML keys come only from this function, never from the spec itself.
      if (key === DESCRIPTION_HTML_KEY || key === DESCRIPTION_TEXT_HTML_KEY) continue;
      // Data keeps its text as written, minus any HTML key.
      if (DATA_KEYS.has(key) && !inNameMap) out[key] = stripHtmlKeys(child);
      else if (key === 'responses' && !inNameMap && child && typeof child === 'object' && !Array.isArray(child)) {
        const responses: Record<string, unknown> = {};
        for (const [code, response] of Object.entries(child)) responses[code] = walk(response, true);
        out[key] = responses;
      } else out[key] = walk(child, false, !inNameMap && NAME_MAPS.has(key));
    }
    const description = (value as Record<string, unknown>).description;
    if (typeof description === 'string' && description.trim()) {
      out[DESCRIPTION_HTML_KEY] = render(description, true);
      if (inResponses) out[DESCRIPTION_TEXT_HTML_KEY] = render(description, false);
    }
    return out;
  };
  return walk(spec) as T;
}

