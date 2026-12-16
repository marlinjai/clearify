import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSiteLinks, formatSiteLinkReport } from './site-links.js';

let out: string;

function page(path: string, body: string) {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `<!doctype html><html><body>${body}</body></html>`);
}

beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), 'clearify-site-links-'));
  page('index.html', '<h1 id="welcome">Hi</h1><a href="/guide/">g</a>');
  page('guide/index.html', '<h2 id="install">Install</h2><h2 id="caf%C3%A9">x</h2><a name="legacy"></a><h2 id="a&amp;b">x</h2>');
  page('404.html', '<a href="/">home</a>');
  mkdirSync(join(out, 'files'), { recursive: true });
  writeFileSync(join(out, 'files', 'sheet.pdf'), 'x');
  writeFileSync(join(out, 'files', 'c#.png'), 'x');
});

afterEach(() => rmSync(out, { recursive: true, force: true }));

const broken = () => checkSiteLinks(out).broken.map((b) => `${b.page} ${b.link} ${b.reason}`);

describe('checkSiteLinks', () => {
  it('passes pages, folders, files, anchors and names', () => {
    page(
      'a/index.html',
      '<h2 id="here">x</h2><a href="/guide#install">1</a><a href="/guide/#legacy">2</a><a href="../guide/#install">3</a>' +
        '<a href="#here">4</a><a href="#">5</a><a href="#top">6</a><a href="/files/sheet.pdf#page=2">7</a><img src="/files/c%23.png">' +
        '<a href="/guide/#caf%C3%A9">8</a><a href="/guide/#a&amp;b">9</a><a href="/guide?x=1#install">10</a><a href="#:~:text=hi">11</a>',
    );
    expect(broken()).toEqual([]);
    expect(checkSiteLinks(out).links).toBeGreaterThan(12);
  });
  it('reports a missing page, a missing anchor on another page and on its own', () => {
    page('a/index.html', '<a href="/nope">1</a><a href="/guide/#nope">2</a><a href="#gone">3</a><a href="sub/">4</a>');
    expect(broken()).toEqual([
      '/a/index.html /nope missing',
      '/a/index.html /guide/#nope anchor',
      '/a/index.html #gone anchor',
      '/a/index.html sub/ missing',
    ]);
  });
  it('reports a module: link the build left unresolved', () => {
    page('a/index.html', '<a href="module:mail/quickstart">m</a>');
    expect(broken()).toEqual(['/a/index.html module:mail/quickstart module']);
  });
  it('skips external, protocol-relative and script addresses, and never leaves the output', () => {
    page(
      'a/index.html',
      '<a href="https://example.org/x#y">1</a><a href="//cdn.example.org/a.js">2</a><a href="mailto:a@example.org">3</a>' +
        '<script>const s = \' href="/nope"\';</script><a href="/../../etc/passwd">4</a>',
    );
    expect(broken()).toEqual(['/a/index.html /../../etc/passwd missing']);
  });
  it('reads encoded and entity file names, and relative links of a page file from its folder', () => {
    writeFileSync(join(out, 'files', 'a b.png'), 'x');
    writeFileSync(join(out, 'files', "it's.png"), 'x');
    page('a/index.html', '<img src="/files/a%20b.png"><img src="/files/it&#x27;s.png"><a href="../a/?x=1&amp;y=2">self</a>');
    writeFileSync(join(out, '404.html'), '<a href="/">home</a><a href="gone">gone</a><a href="guide/">guide</a>');
    expect(broken()).toEqual(['/404.html gone missing']);
  });
  it('reads single quotes, any case, srcset, and x.html beside a folder x/ without an index', () => {
    mkdirSync(join(out, 'b'), { recursive: true });
    writeFileSync(join(out, 'b.html'), "<h2 id='there'>x</h2>");
    page(
      'a/index.html',
      "<A HREF='/guide/#install'>1</A><img srcset=\"/files/sheet.pdf 1x, /files/missing.png 2x\"><a href='/b#there'>2</a><a href=\"/b#gone\">3</a>",
    );
    expect(broken()).toEqual(['/a/index.html /files/missing.png missing', '/a/index.html /b#gone anchor']);
  });
  it('formats the report by page', () => {
    page('a/index.html', '<a href="/nope">1</a><a href="/guide/#nope">2</a>');
    const text = formatSiteLinkReport(checkSiteLinks(out), 'dist');
    expect(text).toContain('dist: 2 of');
    expect(text).toContain('/a/index.html\n    /nope  (no such page or file)\n    /guide/#nope  (no such anchor on the page)');
    rmSync(join(out, 'a'), { recursive: true });
    expect(formatSiteLinkReport(checkSiteLinks(out), 'dist')).toMatch(/dist: \d+ internal links on 3 pages, none broken/);
  });
});
