import { describe, it, expect } from 'vitest';
import { headingSlug, HeadingSlugger, rehypeHeadingIds } from './heading-ids.js';

describe('headingSlug', () => {
  it('follows the GitHub rule', () => {
    expect(headingSlug("Choosing a tab's URL")).toBe('choosing-a-tabs-url');
    expect(headingSlug('Node.js setup')).toBe('nodejs-setup');
    expect(headingSlug('`source: git` + `placement: tab`')).toBe('source-git--placement-tab');
    expect(headingSlug('Größe ändern')).toBe('größe-ändern');
  });
});

describe('HeadingSlugger', () => {
  it('numbers repeated headings', () => {
    const s = new HeadingSlugger();
    expect(['Example', 'Example', 'Example'].map((t) => s.slug(t))).toEqual(['example', 'example-1', 'example-2']);
  });
});

describe('rehypeHeadingIds', () => {
  it('sets ids from the heading text, keeps existing ones, and leaves other elements alone', () => {
    const tree = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'h2', properties: {}, children: [{ type: 'text', value: 'Install ' }, { type: 'element', tagName: 'code', children: [{ type: 'text', value: 'pnpm' }] }] },
        { type: 'element', tagName: 'h3', properties: { id: 'custom' }, children: [{ type: 'text', value: 'Custom' }] },
        { type: 'element', tagName: 'h2', properties: {}, children: [{ type: 'text', value: 'Install pnpm' }] },
        { type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: 'Install pnpm' }] },
      ],
    };
    rehypeHeadingIds()(tree as any);
    const ids = tree.children.map((c: any) => c.properties.id);
    expect(ids).toEqual(['install-pnpm', 'custom', 'install-pnpm-1', undefined]);
  });
});

describe('heading id edge cases', () => {
  const ids = (headings: { text: string; id?: string }[]) => {
    const tree = {
      type: 'root',
      children: headings.map((h) => ({ type: 'element', tagName: 'h2', properties: h.id ? { id: h.id } : {}, children: [{ type: 'text', value: h.text }] })),
    };
    rehypeHeadingIds()(tree as any);
    return tree.children.map((c: any) => c.properties.id);
  };

  it('keeps an explicit id that comes after a generated one of the same text', () => {
    expect(ids([{ text: 'Setup' }, { text: 'Other', id: 'setup' }])).toEqual(['setup-1', 'setup']);
  });

  it('gives a heading without letters or digits a target', () => {
    expect(ids([{ text: '???' }, { text: '!!!' }])).toEqual(['section', 'section-1']);
  });

  it('keeps combining marks, as GitHub does', () => {
    expect(headingSlug('Cafe\u0301 menu')).toBe('cafe\u0301-menu');
  });

  it('leaves a JSX heading whose id is an expression alone', () => {
    const jsx = { type: 'mdxJsxFlowElement', name: 'h2', attributes: [{ type: 'mdxJsxAttribute', name: 'id', value: { type: 'mdxJsxAttributeValueExpression', value: '"custom"' } }], children: [{ type: 'text', value: 'Hello' }] };
    rehypeHeadingIds()({ type: 'root', children: [jsx] } as any);
    expect(jsx.attributes).toHaveLength(1);
  });
});
