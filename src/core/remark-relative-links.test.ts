import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { remarkRelativeLinks, setPageRoutes, setRelativeLinkWarn } from './remark-relative-links.js';

let root: string;
let warnings: string[];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'clearify-links-'));
  for (const dir of ['docs/guide/images', 'docs/files']) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ['docs/index.md', 'docs/guide/README.md', 'docs/guide/setup.md', 'docs/other.mdx']) writeFileSync(join(root, file), '# x\n');
  writeFileSync(join(root, 'docs/guide/images/shot one.png'), 'x');
  writeFileSync(join(root, 'docs/files/sheet.pdf'), 'x');
  setPageRoutes([
    { filePath: join(root, 'docs/index.md'), path: '/studio' },
    { filePath: join(root, 'docs/guide/README.md'), path: '/studio/guide' },
    { filePath: join(root, 'docs/guide/setup.md'), path: '/studio/guide/setup' },
    { filePath: join(root, 'docs/other.mdx'), path: '/studio/other' },
  ]);
  warnings = [];
  setRelativeLinkWarn((m) => warnings.push(m));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(markdown: string, file = 'docs/guide/setup.md') {
  const tree: any = fromMarkdown(markdown);
  remarkRelativeLinks()(tree, { path: join(root, file) });
  return tree;
}

function find(tree: any, test: (n: any) => boolean): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (test(n)) out.push(n);
    n.children?.forEach(walk);
  };
  walk(tree);
  return out;
}

const links = (tree: any) => find(tree, (n) => n.type === 'link').map((n) => n.url);

describe('remarkRelativeLinks: page links', () => {
  it('resolves against the source file, keeping the anchor', () => {
    const tree = run('[a](../other.mdx) [b](./README.md#start) [c](setup.md) [d](../index.md)');
    expect(links(tree)).toEqual(['/studio/other', '/studio/guide#start', '/studio/guide/setup', '/studio']);
  });
  it('reads README.md, index.md, a folder and a bare name as their page', () => {
    const tree = run('[a](./guide/) [b](guide/index.md) [c](./other) [d](guide)', 'docs/index.md');
    expect(links(tree)).toEqual(['/studio/guide', '/studio/guide', '/studio/other', '/studio/guide']);
  });
  it('leaves absolute, external and anchor links alone', () => {
    const urls = ['/studio/x', 'https://example.com/a.md', 'mailto:a@example.com', '#here', '//cdn.example.com/a.png'];
    expect(links(run(urls.map((u) => `[x](${u})`).join(' ')))).toEqual(urls);
    expect(warnings).toEqual([]);
  });
  it('rewrites reference-style page links', () => {
    const tree = run('[a][ref]\n\n[ref]: ../other.mdx#top');
    expect(find(tree, (n) => n.type === 'definition')[0].url).toBe('/studio/other#top');
  });
  it('reads an extensionless link to a page without a file from the source page, not the URL', () => {
    // api.md is served at /studio/guide/api/; the API reference has no file.
    writeFileSync(join(root, 'docs/guide/api.md'), '# x\n');
    setPageRoutes([
      { filePath: join(root, 'docs/guide/api.md'), path: '/studio/guide/api' },
      { filePath: join(root, 'docs/guide/README.md'), path: '/studio/guide' },
    ]);
    expect(links(run('[ref](./api-reference#auth) [up](../pricing)', 'docs/guide/api.md'))).toEqual(['/studio/guide/api-reference#auth', '/studio/pricing']);
    // A folder page starts in its own folder.
    expect(links(run('[ref](./api-reference)', 'docs/guide/README.md'))).toEqual(['/studio/guide/api-reference']);
    expect(warnings).toEqual([]);
  });
  it('warns when such a link climbs above the site', () => {
    expect(links(run('[x](../../../../far)'))).toEqual(['../../../../far']);
    expect(warnings[0]).toContain('names no page');
  });
  it('warns and leaves a link to a missing page as written', () => {
    expect(links(run('[a](./gone.md)'))).toEqual(['./gone.md']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('"./gone.md" names no page');
    expect(warnings[0]).toContain('setup.md');
  });
});

describe('remarkRelativeLinks: generated TypeScript references', () => {
  it('rewrites TypeDoc links (classes/X.md, ../README.md#anchor) to page routes', () => {
    mkdirSync(join(root, 'docs/reference/sdk/classes'), { recursive: true });
    for (const f of ['docs/reference/sdk/README.md', 'docs/reference/sdk/classes/ApiError.md']) writeFileSync(join(root, f), '# x\n');
    setPageRoutes([
      { filePath: join(root, 'docs/reference/sdk/README.md'), path: '/mail/reference/sdk' },
      { filePath: join(root, 'docs/reference/sdk/classes/ApiError.md'), path: '/mail/reference/sdk/classes/ApiError' },
    ]);
    expect(links(run('[ApiError](classes/ApiError.md)', 'docs/reference/sdk/README.md'))).toEqual(['/mail/reference/sdk/classes/ApiError']);
    expect(links(run('[sdk](../README.md#classes)', 'docs/reference/sdk/classes/ApiError.md'))).toEqual(['/mail/reference/sdk#classes']);
  });
});

describe('remarkRelativeLinks: files', () => {
  it('imports an image, decoding the path, so the build copies it', () => {
    const tree = run('![A shot](./images/shot%20one.png "Title")');
    const [img] = find(tree, (n) => n.type === 'mdxJsxTextElement' && n.name === 'img');
    expect(img.attributes.map((a: any) => a.name)).toEqual(['src', 'alt', 'title']);
    expect(img.attributes[0].value.value).toBe('__clearifyAsset0');
    expect(img.attributes[1].value).toBe('A shot');
    const [esm] = find(tree, (n) => n.type === 'mdxjsEsm');
    expect(esm.value).toBe('import __clearifyAsset0 from "./images/shot one.png?url";');
    expect(esm.data.estree.body[0].source.value).toBe('./images/shot one.png?url');
    expect(tree.children[0]).toBe(esm);
  });
  it('imports a linked file and keeps its fragment', () => {
    const tree = run('[sheet](../files/sheet.pdf#page=2)');
    const [a] = find(tree, (n) => n.type === 'mdxJsxTextElement' && n.name === 'a');
    expect(a.attributes[0].value.value).toBe('__clearifyAsset0 + "#page=2"');
    expect(a.children[0].value).toBe('sheet');
    expect(find(tree, (n) => n.type === 'mdxjsEsm')[0].value).toContain('"../files/sheet.pdf?url"');
  });
  it('imports a file used twice once', () => {
    const tree = run('![a](images/shot%20one.png) ![b](./images/shot%20one.png)');
    expect(find(tree, (n) => n.type === 'mdxjsEsm')[0].data.estree.body).toHaveLength(1);
  });
  it('warns and leaves a missing image as written', () => {
    const tree = run('![a](./images/missing.png)');
    expect(find(tree, (n) => n.type === 'image')[0].url).toBe('./images/missing.png');
    expect(find(tree, (n) => n.type === 'mdxjsEsm')).toEqual([]);
    expect(warnings[0]).toContain('the image "./images/missing.png" names no file');
  });
  it('rewrites JSX img and a attributes in an .mdx page', () => {
    const tree: any = {
      type: 'root',
      children: [
        { type: 'mdxJsxFlowElement', name: 'img', attributes: [{ type: 'mdxJsxAttribute', name: 'src', value: './images/shot one.png' }], children: [] },
        { type: 'mdxJsxFlowElement', name: 'a', attributes: [{ type: 'mdxJsxAttribute', name: 'href', value: './README.md' }], children: [] },
        { type: 'mdxJsxFlowElement', name: 'Card', attributes: [{ type: 'mdxJsxAttribute', name: 'href', value: '../other.mdx' }], children: [] },
        { type: 'mdxJsxFlowElement', name: 'Card', attributes: [{ type: 'mdxJsxAttribute', name: 'src', value: './images/shot one.png' }], children: [] },
      ],
    };
    remarkRelativeLinks()(tree, { path: join(root, 'docs/guide/setup.md') });
    expect(tree.children[1].attributes[0].value.value).toBe('__clearifyAsset0');
    expect(tree.children[2].attributes[0].value).toBe('/studio/guide');
    expect(tree.children[3].attributes[0].value).toBe('/studio/other');
    // Only <img> has its src read; another element's src is its own business.
    expect(tree.children[4].attributes[0].value).toBe('./images/shot one.png');
  });
  it('does nothing without a source path', () => {
    const tree: any = fromMarkdown('![a](./x.png)');
    remarkRelativeLinks()(tree, {});
    expect(find(tree, (n) => n.type === 'image')[0].url).toBe('./x.png');
  });
});
