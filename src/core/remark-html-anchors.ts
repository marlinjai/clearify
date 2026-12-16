import type { Root } from 'mdast';

/**
 * Empty HTML anchors in a Markdown page, kept as anchors.
 *
 * A `.md` page is compiled as Markdown, where raw HTML is left out. Generated
 * references (TypeDoc's Markdown output) mark their targets with empty
 * anchors, `<a id="property-actions"></a>`, and link to them
 * (`#property-actions`), so leaving them out broke those links. Only an
 * empty `<a>` whose attributes are `id` and `name` is kept, as an element;
 * every other piece of raw HTML is still left out. `.mdx` pages read the same
 * markup as JSX already.
 */

const OPEN = /^<a((?:\s+(?:id|name)\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))+)\s*(\/?)>$/i;
const WHOLE = /^<a((?:\s+(?:id|name)\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))+)\s*>\s*<\/a>$/i;
const CLOSE = /^<\/a\s*>$/i;
const ATTR = /\s+(id|name)\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')/gi;

function element(attrs: string, flow: boolean) {
  const attributes = [...attrs.matchAll(ATTR)].map((m) => ({
    type: 'mdxJsxAttribute',
    name: m[1].toLowerCase(),
    value: m[2] ?? m[3],
  }));
  return { type: flow ? 'mdxJsxFlowElement' : 'mdxJsxTextElement', name: 'a', attributes, children: [] };
}

export function remarkHtmlAnchors() {
  return (tree: Root) => {
    const walk = (parent: any) => {
      const children: any[] = parent.children;
      if (!Array.isArray(children)) return;
      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        if (node.type === 'html') {
          const value = String(node.value).trim();
          const flow = parent.type === 'root' || parent.type === 'blockquote' || parent.type === 'listItem';
          const whole = value.match(WHOLE);
          if (whole) {
            children[i] = element(whole[1], flow);
            continue;
          }
          const open = value.match(OPEN);
          if (open && open[2] === '/') {
            children[i] = element(open[1], flow);
            continue;
          }
          // Inline, the parser gives "<a id=x>" and "</a>" as two nodes.
          const next = children[i + 1];
          if (open && next?.type === 'html' && CLOSE.test(String(next.value).trim())) {
            children.splice(i, 2, element(open[1], flow));
          }
          continue;
        }
        walk(node);
      }
    };
    walk(tree);
  };
}
