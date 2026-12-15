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
 * Ships one local file as an asset at a content-hashed path and returns that
 * path, or `undefined` to keep the value as it is. URLs (`https:`, `data:`,
 * `//host`) stay as they are; a path starting with "/" that is not a file in
 * the project is taken as a path the host serves. A relative path to a missing
 * file, or a path outside the project root, throws.
 */
function shipFile(value: string, label: string, root: string, prefix: string, assets: LogoAsset[]): string | undefined {
  if (REMOTE.test(value)) return undefined;
  const path = resolve(root, value.startsWith('/') ? '.' + value : value);
  const rel = relative(resolve(root), path);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`${label} "${value}" lies outside the project root (${root}); copy the file into the project.`);
  }
  const isFile = existsSync(path) && statSync(path).isFile();
  if (!isFile) {
    if (value.startsWith('/')) return undefined;
    throw new Error(`${label} "${value}" not found: the path is relative to the project root (${root}).`);
  }
  const hash = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 8);
  const url = `/_clearify/${prefix}-${hash}${extname(path).toLowerCase()}`;
  if (!assets.some((a) => a.url === url)) assets.push({ url, path });
  return url;
}

/**
 * Local logo files (`logo.light`, `logo.dark`, relative to the project root)
 * become assets served at a content-hashed path, so the header never points
 * at a file the build did not ship (see shipFile for URLs and host paths).
 */
export function resolveLogoAssets(logo: Logo, root: string, assets: LogoAsset[] = []): { logo: Logo; assets: LogoAsset[] } {
  if (!logo) return { logo, assets };
  const out: { light?: string; dark?: string } = { ...logo };
  for (const key of ['light', 'dark'] as const) {
    const value = logo[key];
    if (!value) continue;
    const url = shipFile(value, `logo.${key}`, root, 'logo', assets);
    if (url) out[key] = url;
  }
  return { logo: out, assets };
}

/** An icon value that names an image (a file path or URL), not text such as an emoji. */
export function isImageIcon(icon: string | undefined): icon is string {
  // Same rule as ProjectIcon in the theme, which decides how the value renders.
  return !!icon && (/^data:image\//.test(icon) || /^\S+\.(svg|png|webp|jpe?g|gif|avif)$/i.test(icon.split(/[?#]/)[0]));
}

export interface SiteAssetInput {
  logo?: Logo;
  favicon?: string;
  hub?: { projects?: { name?: string; icon?: string }[] };
}

/**
 * Every local file the site shows: the logos, the favicon (by default the
 * dark logo, else the light one), and hub project icons given as image paths.
 * Returns the rewritten values and the files to ship.
 */
export function resolveSiteAssets<T extends SiteAssetInput>(config: T, root: string): { config: T; favicon?: string; assets: LogoAsset[] } {
  const assets: LogoAsset[] = [];
  const { logo } = resolveLogoAssets(config.logo, root, assets);
  let favicon: string | undefined;
  if (config.favicon) favicon = shipFile(config.favicon, 'favicon', root, 'favicon', assets) ?? config.favicon;
  else favicon = logo?.dark ?? logo?.light;
  let hub = config.hub;
  if (hub?.projects?.some((p) => isImageIcon(p.icon))) {
    hub = {
      ...hub,
      projects: hub.projects.map((p) =>
        isImageIcon(p.icon) ? { ...p, icon: shipFile(p.icon, `icon of hub project "${p.name ?? ''}"`, root, 'icon', assets) ?? p.icon } : p,
      ),
    };
  }
  return { config: { ...config, logo, hub } as T, favicon, assets };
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
