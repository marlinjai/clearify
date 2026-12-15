import { existsSync, readFileSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { extname, isAbsolute, relative, resolve } from 'path';

export interface LogoAsset {
  /** Path the file is served at, for example `/_clearify/logo-1a2b3c4d.svg`. */
  url: string;
  /** Absolute path of the source file. */
  path: string;
}

type Logo = { light?: string; dark?: string } | undefined;

// A URL scheme has two letters or more, so a Windows drive ("C:") is a path.
const REMOTE = /^(?:[a-z][a-z0-9+.-]+:|\/\/)/i;

/**
 * Local logo files (`logo.light`, `logo.dark`, relative to the project root)
 * become assets served at a content-hashed path, so the header never points
 * at a file the build did not ship. URLs (`https:`, `data:`, `//host`) stay as
 * they are; a path starting with "/" that is not a file in the project is
 * taken as a path the host serves. A relative path to a missing file throws.
 */
export function resolveLogoAssets(logo: Logo, root: string): { logo: Logo; assets: LogoAsset[] } {
  if (!logo) return { logo, assets: [] };
  const assets: LogoAsset[] = [];
  const out: { light?: string; dark?: string } = { ...logo };
  for (const key of ['light', 'dark'] as const) {
    const value = logo[key];
    if (!value || REMOTE.test(value)) continue;
    const path = resolve(root, value.startsWith('/') ? '.' + value : value);
    const rel = relative(resolve(root), path);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      throw new Error(`logo.${key} "${value}" lies outside the project root (${root}); copy the file into the project.`);
    }
    const isFile = existsSync(path) && statSync(path).isFile();
    if (!isFile) {
      if (value.startsWith('/')) continue;
      throw new Error(`logo.${key} "${value}" not found: a logo path is relative to the project root (${root}).`);
    }
    const content = readFileSync(path);
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 8);
    const url = `/_clearify/logo-${hash}${extname(path).toLowerCase()}`;
    out[key] = url;
    if (!assets.some((a) => a.url === url)) assets.push({ url, path });
  }
  return { logo: out, assets };
}

const CONTENT_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
};

export function logoContentType(path: string): string {
  return CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}
