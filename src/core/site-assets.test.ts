import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { resolveSiteAssets, isImageIcon, withFavicon } from './logo-assets.js';
import { isImageIcon as themeIsImageIcon } from '../theme/components/ProjectIcon.js';

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'clearify-site-assets-'));
  mkdirSync(join(root, 'assets', 'icons'), { recursive: true });
  writeFileSync(join(root, 'assets', 'light.svg'), '<svg id="light"/>');
  writeFileSync(join(root, 'assets', 'dark.svg'), '<svg id="dark"/>');
  writeFileSync(join(root, 'assets', 'tab.ico'), 'ico');
  writeFileSync(join(root, 'assets', 'icons', 'shop.svg'), '<svg id="shop"/>');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('resolveSiteAssets: favicon', () => {
  it('defaults to the dark logo', () => {
    const r = resolveSiteAssets({ logo: { light: './assets/light.svg', dark: './assets/dark.svg' } }, root);
    expect(r.favicon).toBe(r.config.logo!.dark);
  });

  it('falls back to the light logo', () => {
    const r = resolveSiteAssets({ logo: { light: './assets/light.svg' } }, root);
    expect(r.favicon).toBe(r.config.logo!.light);
  });

  it('keeps the built-in icon when there is no logo and no favicon', () => {
    expect(resolveSiteAssets({}, root).favicon).toBeUndefined();
  });

  it('ships a favicon file over the logo', () => {
    const r = resolveSiteAssets({ logo: { light: './assets/light.svg' }, favicon: 'assets/tab.ico' }, root);
    expect(r.favicon).toMatch(/^\/_clearify\/favicon-[0-9a-f]{8}\.ico$/);
    expect(r.assets.map((a) => a.path)).toContain(join(root, 'assets', 'tab.ico'));
  });

  it('keeps a favicon URL as it is', () => {
    expect(resolveSiteAssets({ favicon: 'https://cdn.example.org/tab.png' }, root).favicon).toBe('https://cdn.example.org/tab.png');
  });

  it('fails on a favicon path to a missing file', () => {
    expect(() => resolveSiteAssets({ favicon: './assets/nope.png' }, root)).toThrow(/favicon "\.\/assets\/nope\.png" not found/);
  });

  it('fails on a favicon outside the project', () => {
    expect(() => resolveSiteAssets({ favicon: '../outside.png' }, root)).toThrow(/outside the project root/);
  });
});

describe('resolveSiteAssets: hub project icons', () => {
  it('ships an SVG icon and leaves text icons alone', () => {
    const r = resolveSiteAssets({ hub: { projects: [{ name: 'Shop', icon: 'assets/icons/shop.svg' }, { name: 'Ledger', icon: '📒' }, { name: 'Bare' }] } }, root);
    const [shop, ledger, bare] = r.config.hub!.projects!;
    expect(shop.icon).toMatch(/^\/_clearify\/icon-[0-9a-f]{8}\.svg$/);
    expect(ledger.icon).toBe('📒');
    expect(bare.icon).toBeUndefined();
    expect(r.assets.map((a) => a.path)).toEqual([join(root, 'assets', 'icons', 'shop.svg')]);
  });

  it('names the project when its icon file is missing', () => {
    expect(() => resolveSiteAssets({ hub: { projects: [{ name: 'Shop', icon: 'assets/icons/missing.svg' }] } }, root)).toThrow(
      /icon of hub project "Shop" "assets\/icons\/missing\.svg" not found/,
    );
  });

  it('leaves the config object unchanged when no icon is a file', () => {
    const hub = { projects: [{ name: 'Ledger', icon: '📒' }] };
    expect(resolveSiteAssets({ hub }, root).config.hub).toBe(hub);
  });
});

describe('isImageIcon', () => {
  const cases: [string, boolean][] = [
    ['📒', false],
    ['book', false],
    ['A', false],
    ['assets/icons/shop.svg', true],
    ['/icons/shop.SVG', true],
    ['https://cdn.example.org/i.png?v=2', true],
    ['data:image/svg+xml;base64,AAAA', true],
    ['my icon.svg', false],
  ];
  it.each(cases)('%s -> %s, the same in the build and the theme', (icon, expected) => {
    expect(isImageIcon(icon)).toBe(expected);
    expect(themeIsImageIcon(icon)).toBe(expected);
  });
});

describe('resolveSiteAssets: scanned project icons', () => {
  it('ships an icon from the project folder, even outside the hub root, and drops iconRoot', () => {
    const project = mkdtempSync(join(tmpdir(), 'clearify-scanned-'));
    writeFileSync(join(project, 'icon.svg'), '<svg id="scanned"/>');
    const hubRoot = join(root, 'hub-root-elsewhere');
    const r = resolveSiteAssets({ hub: { projects: [{ name: 'Scanned', icon: './icon.svg', iconRoot: project }, { name: 'Text', icon: 'T', iconRoot: project }] } }, hubRoot);
    const [scanned, text] = r.config.hub!.projects!;
    expect(scanned.icon).toMatch(/^\/_clearify\/icon-[0-9a-f]{8}\.svg$/);
    expect(r.assets.map((a) => a.path)).toEqual([join(project, 'icon.svg')]);
    expect('iconRoot' in scanned).toBe(false);
    expect('iconRoot' in text).toBe(false);
    rmSync(project, { recursive: true, force: true });
  });

  it('refuses a scanned icon that leaves its project folder', () => {
    expect(() => resolveSiteAssets({ hub: { projects: [{ name: 'Scanned', icon: '../shop.svg', iconRoot: join(root, 'assets', 'icons') }] } }, root)).toThrow(/outside the project root/);
  });
});

describe('withFavicon', () => {
  const template = `<head>\n<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><text>A</text></svg>" />\n</head>`;
  it('replaces the default inline SVG icon whole', () => {
    expect(withFavicon(template, '/_clearify/logo-1a2b3c4d.svg')).toBe('<head>\n<link rel="icon" type="image/svg+xml" href="/_clearify/logo-1a2b3c4d.svg" />\n</head>');
  });
  it('keeps "$" in a URL literally and escapes quotes and ampersands', () => {
    expect(withFavicon(template, "https://cdn.example.org/i.png?v=$'&a=\"")).toContain(`href="https://cdn.example.org/i.png?v=$'&amp;a=&quot;"`);
  });
  it('names the type of a data URI and leaves out an unknown one', () => {
    expect(withFavicon(template, 'data:image/png;base64,AAAA')).toContain('type="image/png"');
    expect(withFavicon(template, 'https://cdn.example.org/icon')).toContain('<link rel="icon" href="https://cdn.example.org/icon" />');
  });
});
