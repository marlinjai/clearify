import { describe, expect, it } from 'vitest';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { remarkHtmlAnchors } from './remark-html-anchors.js';

function run(markdown: string) {
  const tree: any = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  remarkHtmlAnchors()(tree);
  return tree;
}

function all(tree: any, type: string): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (n.type === type) out.push(n);
    n.children?.forEach(walk);
  };
  walk(tree);
  return out;
}

function inOrder(tree: any): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (n.type === 'mdxJsxTextElement' || n.type === 'mdxJsxFlowElement') out.push(n);
    n.children?.forEach(walk);
  };
  walk(tree);
  return out;
}

const anchors = (tree: any) =>
  inOrder(tree).map((n) => n.attributes.map((a: any) => `${a.name}=${a.value}`).join(' '));

describe('remarkHtmlAnchors', () => {
  it('keeps an empty anchor in a table cell, as TypeDoc writes it', () => {
    const tree = run('| Property | Type |\n|---|---|\n| <a id="property-actions"></a> `actions?` | `string` |\n');
    expect(anchors(tree)).toEqual(['id=property-actions']);
    expect(all(tree, 'html')).toEqual([]);
    expect(all(tree, 'inlineCode').map((n) => n.value)).toEqual(['actions?', 'string']);
  });
  it('keeps a block anchor, a self-closing one, single quotes and name', () => {
    // A lone complete tag on its own line is an HTML block; the rest is inline.
    const tree = run('<a id="block-anchor"/>\n\n<a id="top-of-list"></a>\n\nText <a name=\'legacy\'/> and <a id="x" name="y"></a> here.\n');
    expect(anchors(tree)).toEqual(['id=block-anchor', 'id=top-of-list', 'name=legacy', 'id=x name=y']);
    expect(all(tree, 'mdxJsxFlowElement')).toHaveLength(1);
  });
  it('leaves every other piece of raw HTML out, as before', () => {
    const tree = run('<a href="https://example.org">x</a> <b>bold</b> <a id="x" onclick="y"></a>\n\n<div id="d"></div>\n');
    expect(anchors(tree)).toEqual([]);
    expect(all(tree, 'html').length).toBeGreaterThan(3);
  });
});
