import React from 'react';

/** The key the build adds beside a `description`: its Markdown as HTML (see core/openapi-markdown.ts). */
const HTML_KEY = 'x-clearify-description-html';

interface DescriptionProps {
  /** The object that carries `description` (an operation, parameter, schema, ...). */
  of: Record<string, any> | undefined;
  /** Inline: a single paragraph loses its <p>, for use inside a line of text. */
  inline?: boolean;
  /** No links, for a description inside a button. */
  noLinks?: boolean;
  style?: React.CSSProperties;
}

/**
 * An OpenAPI description, rendered from Markdown at build time. Falls back to
 * the plain text when the build added no HTML (a spec passed in by hand).
 */
export function Description({ of, inline, noLinks, style }: DescriptionProps) {
  const text = of?.description;
  if (typeof text !== 'string' || !text.trim()) return null;
  const Tag = inline ? 'span' : 'div';
  let html: unknown = of?.[HTML_KEY];
  if (typeof html !== 'string') return <Tag style={style}>{text}</Tag>;
  if (inline) {
    const single = /^<p>([\s\S]*)<\/p>\s*$/.exec(html);
    if (single && !single[1].includes('<p>')) html = single[1];
  }
  if (noLinks) html = (html as string).replace(/<a\b[^>]*>/g, '<span>').replace(/<\/a>/g, '</span>');
  return <Tag className="clearify-api-md" style={style} dangerouslySetInnerHTML={{ __html: html as string }} />;
}
