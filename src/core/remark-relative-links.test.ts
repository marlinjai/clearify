import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { remarkRelativeLinks, setLinkTargets, setRelativeLinkWarn } from './remark-relative-links.js';

let root: string;

function setPageRoutes(routes: { filePath: string; path: string }[], apiBasePaths: string[] = []) {
  setLinkTargets({ routes, apiBasePaths, roots: [join(root, 'docs')] });
}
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
      { filePath: join(root, 'docs/index.md'), path: '/studio/pricing' },
    ], ['/studio/guide/api-reference']);
    expect(links(run('[ref](./api-reference#auth) [up](../pricing)', 'docs/guide/api.md'))).toEqual(['/studio/guide/api-reference#auth', '/studio/pricing']);
    // A folder page starts in its own folder.
    expect(links(run('[ref](./api-reference)', 'docs/guide/README.md'))).toEqual(['/studio/guide/api-reference']);
    // A README.md served as a page of its own starts in its parent, like any page.
    setPageRoutes([{ filePath: join(root, 'docs/guide/README.md'), path: '/studio/guide/README' }], ['/studio/guide/api-reference']);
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
    expect(warnings[0]).toContain('"./gone.md" names no page or file');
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

describe('remarkRelativeLinks: review cases', () => {
  it('copies an existing file without an extension instead of guessing a route', () => {
    writeFileSync(join(root, 'docs/guide/LICENSE'), 'x');
    const tree = run('[License](./LICENSE)');
    expect(find(tree, (n) => n.type === 'mdxJsxTextElement' && n.name === 'a')).toHaveLength(1);
    expect(find(tree, (n) => n.type === 'mdxjsEsm')[0].value).toContain('"./LICENSE?url"');
  });
  it('warns on a typo instead of linking an address the site does not have', () => {
    expect(links(run('[x](./setpu) [y](./images)'))).toEqual(['./setpu', './images']);
    expect(warnings.filter((w) => w.includes('names no page or file'))).toHaveLength(2);
  });
  it('does not publish a file outside the docs folders', () => {
    writeFileSync(join(root, 'secret.txt'), 'x');
    const tree = run('[s](../../secret.txt) ![s](../../secret.txt)');
    expect(find(tree, (n) => n.type === 'mdxjsEsm')).toEqual([]);
    expect(links(tree)).toEqual(['../../secret.txt']);
    expect(warnings.filter((w) => w.includes('outside the docs folder'))).toHaveLength(2);
  });
  it('resolves reference-style images and file links at each use', () => {
    const tree = run('![a][shot] [b][sheet] [c][page]\n\n[shot]: ./images/shot%20one.png\n[sheet]: ../files/sheet.pdf\n[page]: ./README.md');
    expect(find(tree, (n) => n.type === 'mdxJsxTextElement').map((n) => n.name)).toEqual(['img', 'a']);
    expect(find(tree, (n) => n.type === 'mdxjsEsm')[0].data.estree.body).toHaveLength(2);
    const page = find(tree, (n) => n.type === 'definition').find((d) => d.identifier === 'page');
    expect(page.url).toBe('/studio/guide');
  });
  it('reads Windows separators and dotted page names', () => {
    writeFileSync(join(root, 'docs/guide/release-1.0.md'), '# x\n');
    setPageRoutes([
      { filePath: join(root, 'docs/guide/release-1.0.md'), path: '/studio/guide/release-1.0' },
      { filePath: join(root, 'docs/other.mdx'), path: '/studio/other' },
      { filePath: join(root, 'docs/guide/setup.md'), path: '/studio/guide/setup' },
    ]);
    expect(links(run('[a](./release-1.0) [b](..\\other.mdx)'))).toEqual(['/studio/guide/release-1.0', '/studio/other']);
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

describe('remarkRelativeLinks: module links', () => {
  const hub = (extra: Partial<Parameters<typeof setLinkTargets>[0]> = {}) =>
    setLinkTargets({
      routes: [
        { filePath: join(root, 'docs/guide/setup.md'), path: '/studio/guide/setup' },
        { filePath: join(root, 'docs/index.md'), path: '/storage/quickstart' },
        { filePath: join(root, 'docs/guide/README.md'), path: '/storage' },
        { filePath: join(root, 'docs/other.mdx'), path: '/tools/cli/install' },
      ],
      apiBasePaths: ['/storage/api'],
      roots: [join(root, 'docs')],
      modules: ['/studio', '/storage', '/tools', '/tools/cli/'],
      ...extra,
    });

  it('resolves to the page in the hub, keeping the anchor and query', () => {
    hub();
    expect(links(run('[a](module:storage/quickstart#install) [b](module:storage) [c](module:storage/api/orders?x=1) [d](MODULE:storage/quickstart/)'))).toEqual([
      '/storage/quickstart#install',
      '/storage',
      '/storage/api/orders?x=1',
      '/storage/quickstart',
    ]);
    expect(warnings).toEqual([]);
  });
  it('matches the longest base path', () => {
    hub();
    expect(links(run('[a](module:tools/cli/install)'))).toEqual(['/tools/cli/install']);
    expect(warnings).toEqual([]);
  });
  it('rewrites a missing page of a known module, with a warning', () => {
    hub();
    expect(links(run('[a](module:storage/nope)'))).toEqual(['/storage/nope']);
    expect(warnings).toEqual([expect.stringContaining('names no page of the module "storage"')]);
  });
  it('leaves an unknown module as written, naming the modules', () => {
    hub();
    expect(links(run('[a](module:mail/quickstart) [b](module:)'))).toEqual(['module:mail/quickstart', 'module:']);
    expect(warnings[0]).toContain('names no module of this hub (modules: storage, studio, tools, tools/cli)');
    expect(warnings[1]).toContain('names no module');
  });
  it("reads a module's own site against its hub", () => {
    setLinkTargets({ routes: [], roots: [join(root, 'docs')], hubUrl: 'https://docs.example.org/' });
    expect(links(run('[a](module:storage/quickstart#install)'))).toEqual(['https://docs.example.org/storage/quickstart#install']);
    expect(warnings).toEqual([]);
  });
  it('without a hub, leaves the link as written with a warning', () => {
    setLinkTargets({ routes: [], roots: [join(root, 'docs')] });
    expect(links(run('[a](module:storage/quickstart)'))).toEqual(['module:storage/quickstart']);
    expect(warnings).toEqual([expect.stringContaining('needs a hub')]);
  });
  it('resolves reference definitions and JSX hrefs', () => {
    hub();
    const tree = run('[a][ref]\n\n[ref]: module:storage/quickstart#top');
    expect(find(tree, (n) => n.type === 'definition')[0].url).toBe('/storage/quickstart#top');
    const jsx: any = {
      type: 'root',
      children: [{ type: 'mdxJsxFlowElement', name: 'Card', attributes: [{ type: 'mdxJsxAttribute', name: 'href', value: 'module:storage' }], children: [] }],
    };
    remarkRelativeLinks()(jsx, { path: join(root, 'docs/guide/setup.md') });
    expect(jsx.children[0].attributes[0].value).toBe('/storage');
  });
});

describe('remarkRelativeLinks: overview links', () => {
  const withYaml = (yaml: string) => {
    const tree: any = { type: 'root', children: [{ type: 'yaml', value: yaml }, { type: 'paragraph', children: [] }] };
    remarkRelativeLinks()(tree, { path: join(root, 'docs/guide/setup.md') });
    return tree;
  };
  const exported = (tree: any) => {
    const node = tree.children.find((n: any) => n.type === 'mdxjsEsm' && n.value.startsWith('export const clearifyLinks'));
    return node ? JSON.parse(node.value.replace('export const clearifyLinks = ', '').replace(/;$/, '')) : undefined;
  };

  it('resolves quickstart, reference and feature links of an overview page', () => {
    setLinkTargets({
      routes: [
        { filePath: join(root, 'docs/guide/setup.md'), path: '/studio/guide/setup' },
        { filePath: join(root, 'docs/other.mdx'), path: '/studio/other' },
      ],
      apiBasePaths: ['/studio/api'],
      roots: [join(root, 'docs')],
      modules: ['/studio'],
    });
    const tree = withYaml("layout: overview\nquickstart: ../other.mdx\nreference: module:studio/api\nfeatures:\n  - title: A\n    href: ./setup.md#x\n  - title: B\n    href: https://example.org/b\n");
    expect(exported(tree)).toEqual({ '../other.mdx': '/studio/other', 'module:studio/api': '/studio/api', './setup.md#x': '/studio/guide/setup#x' });
    const esm = tree.children.find((n: any) => n.type === 'mdxjsEsm');
    expect(esm.data.estree.body[0].type).toBe('ExportNamedDeclaration');
    expect(tree.children[0].value).toContain('quickstart: ../other.mdx');
    expect(warnings).toEqual([]);
  });
  it('resolves links in access, and reserves the anchors as heading ids', () => {
    setLinkTargets({
      routes: [{ filePath: join(root, 'docs/guide/setup.md'), path: '/studio/guide/setup' }, { filePath: join(root, 'docs/other.mdx'), path: '/studio/other' }],
      apiBasePaths: [],
      roots: [join(root, 'docs')],
      modules: ['/studio'],
    });
    const tree: any = { type: 'root', children: [{ type: 'yaml', value: "layout: overview\naccess: 'Read [Other](../other.mdx).'\nanchors:\n  access: getting-access\n" }] };
    const file: any = { path: join(root, 'docs/guide/setup.md') };
    remarkRelativeLinks()(tree, file);
    expect(exported(tree)).toEqual({ '../other.mdx': '/studio/other' });
    expect(file.data.reservedHeadingIds).toEqual(['features', 'get-access', 'getting-access']);
  });

  it('warns on a missing page and exports nothing for another page', () => {
    const tree = withYaml('layout: overview\nquickstart: ./nope.md\nreference: /x\n');
    expect(exported(tree)).toBeUndefined();
    expect(warnings[0]).toContain('"./nope.md" names no page');
    expect(exported(withYaml('title: Plain\nquickstart: ../other.mdx\n'))).toBeUndefined();
  });
});
