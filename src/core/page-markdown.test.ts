import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setLinkTargets, setRelativeLinkWarn } from './remark-relative-links.js';
import { markdownCopyPath, pageMarkdown } from './page-markdown.js';
import { markdownCopyHref } from './page-markdown-path.js';

let root: string;
let warnings: string[];
const site = 'https://docs.example.org';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'clearify-page-md-'));
  mkdirSync(join(root, 'docs/guide/images'), { recursive: true });
  for (const file of ['docs/index.md', 'docs/guide/setup.md', 'docs/guide/tabs.mdx']) writeFileSync(join(root, file), '# x\n');
  writeFileSync(join(root, 'docs/guide/images/shot.png'), 'png');
  writeFileSync(join(root, 'docs/guide/images/tiny.png'), 'png');
  setLinkTargets({
    routes: [
      { filePath: join(root, 'docs/index.md'), path: '/shop' },
      { filePath: join(root, 'docs/guide/setup.md'), path: '/shop/guide/setup' },
      { filePath: join(root, 'docs/guide/tabs.mdx'), path: '/shop/guide/tabs' },
      { filePath: join(root, 'other/start.md'), path: '/storage/start' },
    ],
    roots: [join(root, 'docs')],
    modules: ['/shop', '/storage'],
  });
  warnings = [];
  setRelativeLinkWarn((m) => warnings.push(m));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

/** The copy of a page written at `file`, with shot.png emitted by the bundle
 * and tiny.png (inlined by the bundle) given an address by the copy. */
function copy(raw: string, file = 'docs/guide/setup.md', route = '/shop/guide/setup', title = 'Set up') {
  return pageMarkdown({
    raw,
    sourcePath: join(root, file),
    routePath: route,
    title,
    absolute: (path) => `${site}${path}`,
    assetUrl: (f) => (f.endsWith('shot.png') ? '/assets/shot-1a2b3c4d.png' : f.endsWith('tiny.png') ? '/assets/tiny-5e6f7a8b.png' : undefined),
  });
}

describe('pageMarkdown', () => {
  it('starts with the title and keeps the text', () => {
    expect(copy('---\ntitle: Set up\n---\nInstall it.\n')).toBe('# Set up\n\nInstall it.\n');
  });

  it('keeps a page that starts with its own title once', () => {
    expect(copy('# Setting up\n\nText.\n')).toBe('# Setting up\n\nText.\n');
  });

  it('makes page, module and root links absolute, anchors kept', () => {
    const out = copy('[home](../index.md) [tabs](./tabs.mdx#npm) [storage](module:storage/start#install) [root](/shop) [web](https://example.com/x)\n');
    expect(out).toContain(`[home](${site}/shop)`);
    expect(out).toContain(`[tabs](${site}/shop/guide/tabs#npm)`);
    expect(out).toContain(`[storage](${site}/storage/start#install)`);
    expect(out).toContain(`[root](${site}/shop)`);
    expect(out).toContain('[web](https://example.com/x)');
  });

  it('points a link to a section of the page at the HTML page', () => {
    expect(copy('[below](#install)\n')).toContain(`[below](${site}/shop/guide/setup#install)`);
  });

  it('points images at the published files, inlined ones included', () => {
    const out = copy('![Shot](./images/shot.png) ![Tiny](images/tiny.png)\n\n[logo]: ./images/shot.png\n\n![Ref][logo]\n');
    expect(out).toContain(`![Shot](${site}/assets/shot-1a2b3c4d.png)`);
    expect(out).toContain(`![Tiny](${site}/assets/tiny-5e6f7a8b.png)`);
    expect(out).toContain(`[logo]: ${site}/assets/shot-1a2b3c4d.png`);
  });

  it('leaves a link the site cannot resolve as written, silently (the build warned)', () => {
    const out = copy('[gone](./missing.md) [nomod](module:nowhere/x)\n');
    expect(out).toContain('[gone](./missing.md)');
    expect(out).toContain('[nomod](module:nowhere/x)');
    expect(warnings).toEqual([]);
  });

  it('drops MDX imports, exports and expressions but keeps JSX and its text', () => {
    const raw = "import { Thing } from './thing';\nexport const meta = 1;\n\n# Tabs\n\nCount: {1 + 1}\n\n<Tabs>\n  <Tab label=\"npm\">\n\n```sh\nnpm i example\n```\n\n  </Tab>\n</Tabs>\n\n<a href=\"./setup.md\">Set up</a>\n";
    const out = copy(raw, 'docs/guide/tabs.mdx', '/shop/guide/tabs', 'Tabs');
    expect(out).not.toContain('import');
    expect(out).not.toContain('export const');
    expect(out).not.toContain('1 + 1');
    expect(out).toContain('<Tab label="npm">');
    expect(out).toContain('npm i example');
    expect(out).toContain(`href="${site}/shop/guide/setup"`);
  });

  it('writes an overview page template first, with its links resolved', () => {
    const raw = '---\ntitle: Example Shop\nlayout: overview\nsummary: Orders for an online shop.\naudience: Developers.\naccess: Install the package.\nquickstart: ./guide/setup.md\nreference: ./api\nfeatures:\n  - title: Orders\n    href: ./guide/tabs.mdx\n---\n## More\n\nBody.\n';
    const out = copy(raw, 'docs/index.md', '/shop', 'Example Shop');
    expect(out.startsWith('# Example Shop\n')).toBe(true);
    expect(out).toContain('Orders for an online shop.');
    expect(out).toContain(`(${site}/shop/guide/setup)`);
    expect(out).toContain(`(${site}/shop/guide/tabs)`);
    expect(out.indexOf('Orders for an online shop.')).toBeLessThan(out.indexOf('## More'));
  });

  it('publishes a page the parser cannot read as written, and says so', () => {
    const told: string[] = [];
    const out = pageMarkdown({
      raw: '# Broken\n\n<Unclosed\n',
      sourcePath: join(root, 'docs/guide/tabs.mdx'),
      routePath: '/shop/guide/tabs',
      title: 'Broken',
      absolute: (path) => path,
      assetUrl: () => undefined,
      warn: (m) => told.push(m),
    });
    expect(out).toBe('# Broken\n\n<Unclosed\n');
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('tabs.mdx');
  });

  it('resolves href and src in raw HTML of a .md page', () => {
    const out = copy('<p align="center"><img src="./images/shot.png" alt="Shot"> <a href=\'./tabs.mdx\'>Tabs</a> <a href="https://example.com">web</a></p>\n');
    expect(out).toContain(`src="${site}/assets/shot-1a2b3c4d.png"`);
    expect(out).toContain(`href="${site}/shop/guide/tabs"`);
    expect(out).toContain('href="https://example.com"');
  });

  it('gives an empty page a copy with its title', () => {
    expect(copy('')).toBe('# Set up\n');
  });
});

describe('markdownCopyHref', () => {
  it('is the same for the encoded and the decoded address', () => {
    expect(markdownCopyHref('/shop/caf%C3%A9 menu')).toBe('/shop/caf%C3%A9%20menu.md');
    expect(markdownCopyHref('/shop/café menu')).toBe('/shop/caf%C3%A9%20menu.md');
    expect(markdownCopyHref('/shop/100%')).toBe('/shop/100%25.md');
  });
});

describe('markdownCopyPath', () => {
  it('is the route with .md, and /index.md for the home', () => {
    expect(markdownCopyPath('/shop/guide/setup')).toBe('/shop/guide/setup.md');
    expect(markdownCopyPath('/shop/')).toBe('/shop.md');
    expect(markdownCopyPath('/')).toBe('/index.md');
  });
});
