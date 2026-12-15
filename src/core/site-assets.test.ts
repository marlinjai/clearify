import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { resolveSiteAssets, isImageIcon } from './logo-assets.js';
import { rebaseIconPath } from './config.js';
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

describe('rebaseIconPath', () => {
  it('makes a scanned project icon relative to the hub root', () => {
    expect(rebaseIconPath('./assets/shop.svg', '/hub/projects/shop', '/hub')).toBe('projects/shop/assets/shop.svg');
  });
  it('leaves text, URLs and host paths alone', () => {
    expect(rebaseIconPath('📒', '/hub/p', '/hub')).toBe('📒');
    expect(rebaseIconPath('https://cdn.example.org/i.svg', '/hub/p', '/hub')).toBe('https://cdn.example.org/i.svg');
    expect(rebaseIconPath('/icons/i.svg', '/hub/p', '/hub')).toBe('/icons/i.svg');
    expect(rebaseIconPath(undefined, '/hub/p', '/hub')).toBeUndefined();
  });
});
