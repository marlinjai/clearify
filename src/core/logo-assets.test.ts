import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { resolveLogoAssets, logoContentType } from './logo-assets.js';

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'clearify-logo-'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'assets', 'mark-light.svg'), '<svg id="light"/>');
  writeFileSync(join(root, 'assets', 'mark-dark.svg'), '<svg id="dark"/>');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('resolveLogoAssets', () => {
  it('serves local files at content-hashed paths', () => {
    const { logo, assets } = resolveLogoAssets({ light: './assets/mark-light.svg', dark: 'assets/mark-dark.svg' }, root);
    expect(logo!.light).toMatch(/^\/_clearify\/logo-[0-9a-f]{8}\.svg$/);
    expect(logo!.dark).toMatch(/^\/_clearify\/logo-[0-9a-f]{8}\.svg$/);
    expect(logo!.light).not.toBe(logo!.dark);
    expect(assets.map((a) => a.path)).toEqual([join(root, 'assets/mark-light.svg'), join(root, 'assets/mark-dark.svg')]);
  });

  it('ships one file when light and dark are the same', () => {
    const { assets } = resolveLogoAssets({ light: './assets/mark-light.svg', dark: './assets/mark-light.svg' }, root);
    expect(assets).toHaveLength(1);
  });

  it('treats a root-relative path as a project file when it exists', () => {
    expect(resolveLogoAssets({ light: '/assets/mark-light.svg' }, root).assets).toHaveLength(1);
  });

  it('leaves URLs and host paths alone', () => {
    const logo = { light: 'https://cdn.example.com/logo.svg', dark: 'data:image/svg+xml;base64,PHN2Zy8+' };
    expect(resolveLogoAssets(logo, root)).toEqual({ logo, assets: [] });
    expect(resolveLogoAssets({ light: '/served-by-host.svg' }, root).logo!.light).toBe('/served-by-host.svg');
  });

  it('fails on a relative path to a missing file', () => {
    expect(() => resolveLogoAssets({ light: './assets/missing.svg' }, root)).toThrow(/logo\.light "\.\/assets\/missing\.svg" not found/);
  });

  it('knows the content types of image files', () => {
    expect(logoContentType('a.SVG')).toBe('image/svg+xml');
    expect(logoContentType('a.png')).toBe('image/png');
  });
});

describe('resolveLogoAssets boundaries', () => {
  it('refuses a path that leaves the project root', () => {
    const outer = mkdtempSync(join(tmpdir(), 'clearify-logo-outer-'));
    const root = join(outer, 'site');
    mkdirSync(root);
    writeFileSync(join(outer, 'secret.svg'), '<svg/>');
    expect(() => resolveLogoAssets({ light: '../secret.svg' }, root)).toThrow(/lies outside the project root/);
    expect(() => resolveLogoAssets({ light: '/../secret.svg' }, root)).toThrow(/lies outside the project root/);
    rmSync(outer, { recursive: true, force: true });
  });

  it('treats a Windows drive path as a path, not a URL', () => {
    expect(() => resolveLogoAssets({ light: 'C:\\nowhere\\logo.svg' }, tmpdir())).toThrow(/not found|outside/);
  });
});
