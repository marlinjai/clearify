import React from 'react';

/** Keys the build adds beside a `description` (see core/openapi-markdown.ts). */
const HTML_KEY = 'x-clearify-description-html';
const TEXT_HTML_KEY = 'x-clearify-description-text-html';

interface DescriptionProps {
  /** The object that carries `description` (an operation, parameter, schema, ...). */
  of: Record<string, any> | undefined;
  /** Inline: a single paragraph loses its <p>, for use inside a line of text. */
  inline?: boolean;
  /** No links, for a description inside a button (the build renders this variant for responses). */
  noLinks?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

/**
 * An OpenAPI description, rendered from Markdown at build time. Falls back to
 * the plain text when the build added no HTML.
 */
export function Description({ of, inline, noLinks, style, className }: DescriptionProps) {
  const text = of?.description;
  if (typeof text !== 'string' || !text.trim()) return null;
  const Tag = inline ? 'span' : 'div';
  let html: unknown = of?.[noLinks ? TEXT_HTML_KEY : HTML_KEY];
  if (typeof html !== 'string') return <Tag className={className} style={style}>{text}</Tag>;
  if (inline) {
    // The build's HTML is well formed: dropping the one outer <p> keeps it so.
    const single = /^<p>([\s\S]*)<\/p>\s*$/.exec(html);
    if (single && !single[1].includes('<p>')) html = single[1];
  }
  return <Tag className={className ? `clearify-api-md ${className}` : 'clearify-api-md'} style={style} dangerouslySetInnerHTML={{ __html: html as string }} />;
}

/**
 * A copy of a spec without the build's HTML keys, for a spec that did not come
 * through the build (passed to `<OpenAPI spec>` by hand): such keys could hold
 * any markup. Its descriptions then show as text.
 */
export function withoutDescriptionHtml<T>(spec: T): T {
  const seen = new Map<object, unknown>();
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (!value || typeof value !== 'object') return value;
    const done = seen.get(value);
    if (done) return done;
    const out: Record<string, unknown> = {};
    seen.set(value, out);
    for (const [key, child] of Object.entries(value)) {
      if (key !== HTML_KEY && key !== TEXT_HTML_KEY) out[key] = walk(child);
    }
    return out;
  };
  return walk(spec) as T;
}
