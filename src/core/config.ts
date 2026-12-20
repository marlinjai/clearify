import { z } from 'zod';
import { resolve, basename, dirname, sep, join, relative } from 'path';
import { pathToFileURL } from 'url';
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, rmSync, symlinkSync, readdirSync, statSync, realpathSync } from 'fs';
import { tmpdir } from 'os';
import { randomBytes } from 'crypto';
import type { ClearifyConfig, ClearifyDataConfig, HubProject, ResolvedApiSpec, ResolvedSection, SectionConfig } from '../types/index.js';
import { resolveRemoteSections } from './remote.js';
import { inlineRefsKeepingCycles } from './openapi-cycles.js';
import { HEX_COLOR } from './theme-css.js';

const NavigationItemSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    label: z.string(),
    path: z.string().optional(),
    icon: z.string().optional(),
    badge: z.string().optional(),
    badgeColor: z.string().optional(),
    children: z.array(NavigationItemSchema).optional(),
  })
);

/**
 * The folder of a repository a hub publishes: relative, inside the
 * repository, and free of characters git reads as pattern syntax.
 */
const SourcePathSchema = z
  .string()
  .regex(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._\/-]+$/, {
    message: 'source.path must be a folder inside the repository, such as "docs/public" (no "..", no leading "/", letters, digits, ".", "_", "-" and "/" only)',
  });

const RemoteGitSourceSchema = z.object({
  repo: z.string(),
  ref: z.string().optional(),
  path: SourcePathSchema.optional(),
  sparse: z.boolean().optional(),
});

const SectionConfigSchema = z.object({
  label: z.string(),
  docsDir: z.string(),
  basePath: z.string().optional(),
  draft: z.boolean().optional(),
  sitemap: z.boolean().optional(),
  exclude: z.array(z.string()).optional(),
  git: RemoteGitSourceSchema.optional(),
});

/**
 * A redirect written to `<outDir>/_redirects` (the Cloudflare Pages and Netlify
 * format). `from` is a path on this site, `*` allowed as a splat; `to` is a
 * path (`:splat` allowed) or an absolute http(s) URL.
 */
export const RedirectSchema = z.object({
  from: z.string().regex(/^\/(?!\/)[^\s#?]*$/, 'a redirect `from` must be a path starting with one "/", without spaces, "#" or "?"'),
  to: z.string().regex(/^(\/(?!\/)[^\s]*|https?:\/\/[^\s/]+[^\s]*)$/, 'a redirect `to` must be a path starting with one "/" or an http(s) URL with a host, without spaces'),
  status: z.union([z.literal(301), z.literal(302), z.literal(303), z.literal(307), z.literal(308)]).default(301),
});

/** The internal build (`clearify build --internal`). */
const InternalBuildSchema = z.object({
  outDir: z.string().default('./docs-dist-internal'),
  siteUrl: z.string().optional(),
  llmsTxt: z.boolean().default(false),
}).prefault({});

/** The accent colour: a hex colour, so it can be written into CSS safely. */
const PrimaryColorSchema = z.string().regex(HEX_COLOR, 'theme.primaryColor must be a hex colour such as "#52FFA5"');

const MermaidConfigSchema = z.object({
  strategy: z.enum(['client', 'build']).default('client'),
}).default({ strategy: 'client' });

const OpenAPIConfigSchema = z.object({
  spec: z.string(),
  basePath: z.string().default('/api'),
  generatePages: z.boolean().default(true),
}).optional();

const HubProjectSourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({
    kind: z.literal('git'),
    repo: z.string(),
    ref: z.string().optional(),
    path: SourcePathSchema.optional(),
    sparse: z.boolean().optional(),
  }),
  z.object({ kind: z.literal('url'), url: z.string() }),
  z.object({ kind: z.literal('inline'), markdown: z.string() }),
]);

/**
 * A URL prefix a hub chooses for a project: "/" followed by one or more
 * segments of letters, digits, ".", "_" or "-", without a trailing slash.
 */
export const HubBasePathSchema = z
  .string()
  .regex(
    /^(\/[A-Za-z0-9][A-Za-z0-9._-]*)+$/,
    'a hub base path must start with "/" and hold one or more segments of letters, digits, ".", "_" or "-", without a trailing "/" (for example "/storage")',
  );

const HubProjectPlacementSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('card'), href: z.string() }),
  z.object({
    kind: z.literal('tab'),
    sections: z
      .union([z.literal('all'), z.literal('public'), z.array(z.string())])
      .optional(),
    basePath: HubBasePathSchema.optional(),
  }),
  z.object({
    kind: z.literal('nested'),
    into: z.string(),
    docsPath: z.string().optional(),
    group: z.string().optional(),
  }),
]);

const HubProjectSchema = z.object({
  name: z.string(),
  description: z.string(),
  repo: z.string().optional(),
  status: z.enum(['active', 'beta', 'planned', 'deprecated']).default('active'),
  icon: z.string().optional(),
  tags: z.array(z.string()).optional(),
  group: z.string().optional(),
  source: HubProjectSourceSchema,
  placement: HubProjectPlacementSchema,
  required: z.boolean().optional(),
  openapi: z
    .object({
      spec: z.string().min(1),
      basePath: HubBasePathSchema.optional(),
    })
    .optional(),
});

const HubProjectPartialSchema = z.object({
  description: z.string(),
  repo: z.string().optional(),
  status: z.enum(['active', 'beta', 'planned', 'deprecated']).default('active'),
  icon: z.string().optional(),
  tags: z.array(z.string()).optional(),
  group: z.string().optional(),
  hubUrl: z.string().optional(),
  hubName: z.string().optional(),
}).optional();

const HubConfigSchema = z.object({
  projects: z.array(HubProjectSchema).default([]),
  groups: z.array(z.string()).optional(),
  scan: z.string().optional(),
  cacheDir: z.string().optional(),
}).optional();

const ClearifyConfigSchema = z.object({
  name: z.string().default('Documentation'),
  docsDir: z.string().default('./docs'),
  outDir: z.string().default('./docs-dist'),
  port: z.number().default(4747),
  siteUrl: z.string().optional(),
  theme: z
    .object({
      primaryColor: PrimaryColorSchema.optional(),
      mode: z.enum(['light', 'dark', 'auto']).default('auto'),
    })
    .default({ mode: 'auto' }),
  logo: z
    .object({
      light: z.string().optional(),
      dark: z.string().optional(),
    })
    .optional(),
  favicon: z.string().optional(),
  sections: z.array(SectionConfigSchema).optional(),
  navigation: z.array(NavigationItemSchema).nullable().default(null),
  exclude: z.array(z.string()).default([]),
  mermaid: MermaidConfigSchema,
  openapi: OpenAPIConfigSchema,
  links: z.record(z.string(), z.string()).optional(),
  hub: HubConfigSchema,
  hubProject: HubProjectPartialSchema,
  customCss: z.string().optional(),
  headTags: z.array(z.string()).optional(),
  includeReadme: z.boolean().default(false),
  includeChangelog: z.boolean().default(false),
  includeRoadmap: z.boolean().default(false),
  generateLlmsTxt: z.boolean().default(true),
  feedback: z
    .object({
      endpoint: z
        .string()
        .refine(feedbackEndpointAllowed, {
          message: 'feedback.endpoint must be an https:// address, http://localhost for testing, or a path on this site starting with /',
        }),
    })
    .strict()
    .optional(),
  redirects: z.array(RedirectSchema).default([]),
  internal: InternalBuildSchema,
});

/**
 * An `https://` address, `http://localhost` or `127.0.0.1` for testing, or a
 * path on the site. Parsed as the browser will (`/\\host` is another site to a
 * URL parser), and nothing with spaces or backslashes.
 */
export function feedbackEndpointAllowed(value: string): boolean {
  if (/[\s\\]/.test(value)) return false;
  try {
    if (value.startsWith('/')) {
      const base = 'https://site.invalid';
      return !value.startsWith('//') && new URL(value, base).origin === base;
    }
    const url = new URL(value);
    if (url.username || url.password) return false;
    return url.protocol === 'https:' || (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1'));
  } catch {
    return false;
  }
}

/** Zod schema for clearify.data.json — Tier 1+2 visual-config fields, all optional. */
export const ClearifyDataSchema = z.object({
  name: z.string().optional(),
  siteUrl: z.string().optional(),
  theme: z
    .object({
      primaryColor: PrimaryColorSchema.optional(),
      mode: z.enum(['light', 'dark', 'auto']).optional(),
    })
    .optional(),
  logo: z
    .object({
      light: z.string().optional(),
      dark: z.string().optional(),
    })
    .optional(),
  favicon: z.string().optional(),
  links: z.record(z.string(), z.string()).optional(),
  sections: z.array(SectionConfigSchema).optional(),
  hub: HubConfigSchema,
});

/**
 * Deep-merge utility where JSON (overlay) values win over base values.
 * Plain objects merge recursively. Arrays are replaced entirely.
 * Undefined values in the overlay are skipped.
 */
export function deepMergeJsonWins<T extends Record<string, any>>(
  base: T,
  json: Partial<T>,
): T {
  const result = { ...base };
  for (const key of Object.keys(json) as (keyof T)[]) {
    const jsonVal = json[key];
    if (jsonVal === undefined) continue;

    const baseVal = base[key];
    if (
      baseVal !== null &&
      jsonVal !== null &&
      typeof baseVal === 'object' &&
      typeof jsonVal === 'object' &&
      !Array.isArray(baseVal) &&
      !Array.isArray(jsonVal)
    ) {
      result[key] = deepMergeJsonWins(baseVal, jsonVal as any);
    } else {
      result[key] = jsonVal as T[keyof T];
    }
  }
  return result;
}

/**
 * Load and validate clearify.data.json from a project root. Returns `{}` when
 * the file is missing; throws, naming the file and the field, when it is not
 * valid JSON or not a valid config (silently dropping it would build a site
 * without its sections, hub projects or theme).
 */
export function loadDataConfig(root: string): ClearifyDataConfig {
  const dataPath = resolve(root, 'clearify.data.json');
  if (!existsSync(dataPath)) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(dataPath, 'utf-8'));
  } catch (err) {
    throw new Error(`${dataPath} is not valid JSON: ${err instanceof Error ? err.message : err}`);
  }
  const result = ClearifyDataSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new Error(`${dataPath} is not a valid Clearify config: ${issues}`);
  }
  return result.data;
}

/** Validate and atomically write clearify.data.json. */
export function writeDataConfig(root: string, data: unknown): void {
  const validated = ClearifyDataSchema.parse(data);
  const dataPath = resolve(root, 'clearify.data.json');
  const tmpPath = dataPath + '.tmp';
  writeFileSync(tmpPath, JSON.stringify(validated, null, 2) + '\n', 'utf-8');
  renameSync(tmpPath, dataPath);
}

export const defaultConfig: ClearifyConfig = {
  name: 'Documentation',
  docsDir: './docs',
  outDir: './docs-dist',
  port: 4747,
  theme: {
    mode: 'auto',
  },
  navigation: null,
};

function detectProjectName(root: string): string {
  // Try reading the project's package.json name
  const pkgPath = resolve(root, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      if (pkg.name) {
        // Strip npm scope (e.g., "@marlinjai/data-table" → "Data Table")
        const raw = pkg.name.replace(/^@[^/]+\//, '');
        return raw
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, (c: string) => c.toUpperCase());
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  // Fall back to directory name, title-cased
  const dirName = basename(root);
  return dirName
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase());
}

async function loadTsConfig(configPath: string): Promise<Partial<ClearifyConfig>> {
  const { build } = await import('esbuild');
  const tmpId = randomBytes(4).toString('hex');
  const outFile = resolve(tmpdir(), `clearify-config-${tmpId}.mjs`);

  try {
    await build({
      entryPoints: [configPath],
      outfile: outFile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      write: true,
      // Bundle the clearify import (defineConfig is a trivial identity fn),
      // but keep everything else external so we don't pull in user deps.
      plugins: [{
        name: 'externalize-except-clearify',
        setup(build) {
          // Resolve bare 'clearify' / '@marlinjai/clearify' to a stub that
          // exports defineConfig as an identity function — avoids needing to
          // locate the actual package at esbuild time.
          build.onResolve({ filter: /^(clearify|@marlinjai\/clearify)$/ }, () => {
            return { path: 'clearify-stub', namespace: 'clearify-stub' };
          });
          build.onLoad({ filter: /.*/, namespace: 'clearify-stub' }, () => {
            return {
              contents: 'export function defineConfig(config) { return config; }',
              loader: 'js',
            };
          });
          build.onResolve({ filter: /.*/ }, (args) => {
            // Let relative/absolute imports be bundled
            if (args.path.startsWith('.') || args.path.startsWith('/')) {
              return undefined;
            }
            return { path: args.path, external: true };
          });
        },
      }],
    });
    const mod = await import(pathToFileURL(outFile).href);
    return mod.default ?? mod;
  } finally {
    try { rmSync(outFile, { force: true }); } catch {}
  }
}

const CONFIG_FILES = ['clearify.config.ts', 'clearify.config.js', 'clearify.config.mjs'];

/**
 * Load `clearify.config.*` merged with `clearify.data.json`. A config file
 * that fails to load is skipped (defaults apply) unless `throwOnError` is set.
 */
export async function loadUserConfig(
  root: string,
  options: { throwOnError?: boolean } = {},
): Promise<Partial<ClearifyConfig>> {
  let tsConfig: Partial<ClearifyConfig> = {};

  for (const file of CONFIG_FILES) {
    const configPath = resolve(root, file);
    if (existsSync(configPath)) {
      try {
        if (file.endsWith('.ts')) {
          tsConfig = await loadTsConfig(configPath);
        } else {
          const mod = await import(pathToFileURL(configPath).href);
          tsConfig = mod.default ?? mod;
        }
        break;
      } catch (err) {
        if (options.throwOnError) throw err;
        // Config file exists but failed to load: defaults apply
      }
    }
  }

  // Merge clearify.data.json on top (JSON wins)
  const jsonData = loadDataConfig(root);
  return deepMergeJsonWins(tsConfig, jsonData as Partial<ClearifyConfig>);
}

export function resolveConfig(userConfig: Partial<ClearifyConfig> = {}, root?: string): ClearifyConfig {
  const parsed = ClearifyConfigSchema.parse(userConfig);
  // If name is still the default and we have a root, auto-detect from project
  if (!userConfig.name && root) {
    parsed.name = detectProjectName(root);
  }
  // llms.txt generation needs an absolute site URL so the emitted links are
  // usable by AI crawlers. If the user explicitly opted out, skip the check.
  if (parsed.generateLlmsTxt && !parsed.siteUrl) {
    throw new Error(
      'clearify config: `generateLlmsTxt` is enabled (default) but `siteUrl` is not set. ' +
        'Set `siteUrl` to the production URL of your docs site, or set `generateLlmsTxt: false` to disable.',
    );
  }
  return parsed as ClearifyConfig;
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function resolveSections(config: ClearifyConfig, root: string): Promise<ResolvedSection[]> {
  if (config.sections && config.sections.length > 0) {
    // Resolve remote sections first (clone/update git repos, rewrite docsDir)
    const hasRemote = config.sections.some((s) => s.git);
    let resolvedInputs: SectionConfig[] = config.sections;

    if (hasRemote) {
      const cacheDir = resolve(root, 'node_modules/.cache/clearify-remote');
      resolvedInputs = await resolveRemoteSections(config.sections, cacheDir);
    }

    const sections: ResolvedSection[] = resolvedInputs.map((s, i) => {
      const id = slugify(s.label);
      const draft = s.draft ?? false;
      const basePath = s.basePath ?? (i === 0 ? '/' : '/' + id);
      const sitemap = s.sitemap ?? !draft;
      const exclude = [...(config.exclude ?? []), ...(s.exclude ?? [])];
      // If docsDir is already absolute (resolved by remote), use as-is
      const docsDir = s.docsDir.startsWith('/') ? s.docsDir : resolve(root, s.docsDir);
      return {
        id,
        label: s.label,
        docsDir,
        basePath,
        draft,
        sitemap,
        exclude,
        ...(s.product ? { product: s.product } : {}),
      };
    });

    // Validate no duplicate basePaths
    const seen = new Set<string>();
    for (const s of sections) {
      if (seen.has(s.basePath)) {
        throw new Error(`Duplicate section basePath: "${s.basePath}"`);
      }
      seen.add(s.basePath);
    }

    return sections;
  }

  // Synthesize single default section from docsDir
  return [
    {
      id: 'default',
      label: config.name,
      docsDir: resolve(root, config.docsDir),
      basePath: '/',
      draft: false,
      sitemap: true,
      exclude: config.exclude ?? [],
    },
  ];
}

/**
 * Build a staging directory that merges an original docsDir with injected project
 * docs via symlinks. Directories that are ancestors of injection targets become
 * real dirs with their children symlinked individually; everything else is symlinked
 * as a whole.
 */
function buildStagingOverlay(
  stagingDir: string,
  originalDir: string,
  injections: Map<string, string>,
): void {
  // Clean and recreate
  if (existsSync(stagingDir)) {
    rmSync(stagingDir, { recursive: true, force: true });
  }
  mkdirSync(stagingDir, { recursive: true });

  // Compute which relative directory paths need to be "real dirs" because
  // they are ancestors of (or equal to) injection target directories.
  const ancestorDirs = new Set<string>();
  for (const targetRelPath of injections.keys()) {
    const parts = targetRelPath.split('/');
    // Each prefix is an ancestor dir that must be real
    for (let i = 1; i <= parts.length; i++) {
      ancestorDirs.add(parts.slice(0, i).join('/'));
    }
  }

  // Recursively mirror the original dir, creating real dirs where needed
  // and symlinking everything else.
  function mirrorDir(srcDir: string, destDir: string, relPrefix: string): void {
    if (!existsSync(srcDir)) return;
    const entries = readdirSync(srcDir);
    for (const entry of entries) {
      const srcPath = resolve(srcDir, entry);
      const destPath = resolve(destDir, entry);
      const relPath = relPrefix ? `${relPrefix}/${entry}` : entry;

      if (ancestorDirs.has(relPath) && statSync(srcPath).isDirectory()) {
        // This directory is an ancestor of an injection target — create a real dir
        mkdirSync(destPath, { recursive: true });
        mirrorDir(srcPath, destPath, relPath);
      } else {
        // Symlink the entry as-is (file or entire directory)
        symlinkSync(srcPath, destPath);
      }
    }
  }

  mirrorDir(originalDir, stagingDir, '');

  // Create injection symlinks
  for (const [relPath, sourcePath] of injections) {
    const destPath = resolve(stagingDir, relPath);
    // Ensure parent dir exists
    const parentDir = dirname(destPath);
    mkdirSync(parentDir, { recursive: true });
    symlinkSync(sourcePath, destPath);
  }
}

/**
 * True if a project's source is a reserved `url` or `inline` kind.
 * Those are typed for future use but rejected at runtime with a clear error
 * at the points where consumers would read content.
 */
function isReservedSource(source: HubProject['source']): boolean {
  return source.kind === 'url' || source.kind === 'inline';
}

/** Number of `.md` and `.mdx` files under a folder (node_modules and dot folders skipped). */
function countPages(dir: string): number {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) count += countPages(full);
    else if (/\.mdx?$/i.test(entry.name)) count++;
  }
  return count;
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isInside(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir + sep);
}

/**
 * The first link in `dir` (the folder itself included) that resolves outside
 * `root`, as a path relative to `dir`, or undefined. A hub publishes only
 * source.path, and a link would otherwise carry files from beside it.
 */
function linkOutside(dir: string, root: string): string | undefined {
  const realRoot = realpathSync(root);
  const outside = (path: string) => {
    try {
      return !isInside(realpathSync(path), realRoot);
    } catch {
      return false; // a dangling link publishes nothing
    }
  };
  if (outside(dir)) return '.';
  const walk = (current: string): string | undefined => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isSymbolicLink()) {
        if (outside(full)) return relative(dir, full);
      } else if (entry.isDirectory()) {
        const found = walk(full);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(dir);
}

/**
 * The first page file of these sections whose route is `apiBase` or lies below
 * it (`<section>/<rest>.md`, `<rest>/index.md` or a folder `<rest>`), so an
 * API reference never hides a page of its own project.
 */
function pageUnder(sections: SectionConfig[], apiBase: string): string | undefined {
  for (const section of sections) {
    const base = section.basePath!;
    const prefix = base === '/' ? '/' : base + '/';
    if (apiBase !== base && !apiBase.startsWith(prefix)) continue;
    const rest = apiBase === base ? '' : apiBase.slice(prefix.length);
    const candidates = rest === ''
      ? ['index.md', 'index.mdx']
      : [`${rest}.md`, `${rest}.mdx`, rest];
    for (const candidate of candidates) {
      const full = resolve(section.docsDir, candidate);
      if (existsSync(full)) return `${section.label}/${candidate}`;
    }
  }
  return undefined;
}

/**
 * A hub project's source could not be used. Thrown for a required project
 * (the default); for `required: false` the scan prints it and goes on.
 */
export class HubSourceError extends Error {}

function reportHubFailure(project: HubProject, what: string, message: string): void {
  if (project.required === false) {
    console.warn(`  ⚠ Hub ${what} "${project.name}" left out (required: false): ${message}`);
    return;
  }
  throw new HubSourceError(
    `Hub ${what} "${project.name}": ${message}. ` +
      `Fix the source, or set "required": false on this hub project to build without it.`,
  );
}

/** Base path of host section `i`, computed the way `resolveSections` does. */
function sectionBasePath(s: SectionConfig, i: number): string {
  return s.basePath ?? (i === 0 ? '/' : '/' + slugify(s.label));
}

/**
 * Every section and API reference must have its own base path, and no API
 * reference may sit inside another one (its catch-all route would hide it).
 */
function assertUniqueBasePaths(
  sections: { basePath: string; owner: string }[],
  apiSpecs: { basePath: string; owner: string }[],
): void {
  const seen = new Map<string, string>();
  for (const entry of [...sections, ...apiSpecs]) {
    const other = seen.get(entry.basePath);
    if (other) {
      throw new Error(
        `Base path "${entry.basePath}" is used twice: by ${other} and by ${entry.owner}. ` +
          'Give one of them another base path (for a hub tab: placement.basePath; for an API reference: openapi.basePath).',
      );
    }
    seen.set(entry.basePath, entry.owner);
  }
  for (const api of apiSpecs) {
    for (const other of apiSpecs) {
      if (other !== api && other.basePath.startsWith(api.basePath + '/')) {
        throw new Error(
          `The API reference of ${other.owner} at "${other.basePath}" lies inside the one of ${api.owner} at "${api.basePath}", which would hide it. Move one of them.`,
        );
      }
    }
  }
}

/**
 * Every API reference the site renders: the site's own `openapi` (when it
 * generates pages) followed by those of hub projects (after `scanHubProjects`).
 */
export function resolveApiSpecs(config: ClearifyConfig, root: string): ResolvedApiSpec[] {
  const specs: ResolvedApiSpec[] = [];
  if (config.openapi?.spec && config.openapi.generatePages !== false) {
    specs.push({
      id: 'api',
      label: 'API Reference',
      specPath: resolve(root, config.openapi.spec),
      basePath: config.openapi.basePath ?? '/api',
      owner: 'openapi.spec',
    });
  }
  // A reference's navigation id must not equal a section's id (the sidebar
  // and the sitemap key on it), nor another reference's.
  const taken = new Set(
    config.sections && config.sections.length > 0 ? config.sections.map((s) => slugify(s.label)) : ['default'],
  );
  return [...specs, ...(config.hubApiSpecs ?? [])].map((spec) => {
    let id = spec.id;
    for (let n = 2; taken.has(id); n++) id = `${spec.id}-${n}`;
    taken.add(id);
    return { ...spec, id };
  });
}

/** Where the build publishes an API reference's spec file: `<basePath>/openapi.json`. */
export function specFileUrl(spec: Pick<ResolvedApiSpec, 'basePath'>): string {
  return `${spec.basePath.replace(/\/+$/, '')}/openapi.json`;
}

/**
 * Read a declared OpenAPI spec (JSON) and dereference its `$ref`s. Throws with
 * the owner named when the file is missing, is YAML, or is not a valid spec:
 * a declared reference never disappears silently.
 */
export async function loadApiSpec(spec: Pick<ResolvedApiSpec, 'specPath' | 'owner'>): Promise<Record<string, any>> {
  const where = `OpenAPI spec of ${spec.owner} (${spec.specPath})`;
  if (!existsSync(spec.specPath)) throw new Error(`${where} not found.`);
  const content = readFileSync(spec.specPath, 'utf-8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (err) {
    const hint = /\.ya?ml$/i.test(spec.specPath) ? ' Clearify reads JSON specs only: convert the YAML file to JSON.' : '';
    throw new Error(`${where} is not valid JSON: ${err instanceof Error ? err.message : err}.${hint}`);
  }
  if (!parsed || typeof parsed !== 'object' || typeof (parsed as any).paths !== 'object' || (parsed as any).paths === null) {
    throw new Error(`${where} has no "paths" object, so it is not an OpenAPI document.`);
  }
  // The parser checks the document (an external reference fails here); the
  // page gets the local references inlined with recursive schemas cut, so the
  // spec can be embedded as JSON (see openapi-cycles.ts). A local reference
  // that does not resolve is left as it is.
  const { dereference } = await import('@scalar/openapi-parser');
  const { schema, errors } = await dereference(parsed as Record<string, any>);
  if (!schema || (errors && errors.length > 0)) {
    const first = errors?.[0]?.message ?? 'unknown error';
    throw new Error(`${where} could not be dereferenced: ${first}.`);
  }
  return inlineRefsKeepingCycles(parsed as Record<string, any>);
}

export async function scanHubProjects(config: ClearifyConfig, root: string): Promise<ClearifyConfig> {
  const hasGitTabOrNested =
    config.hub?.projects?.some(
      (p) =>
        p.source.kind === 'git' &&
        (p.placement.kind === 'tab' || p.placement.kind === 'nested'),
    ) ?? false;

  if (!config.hub?.scan && !hasGitTabOrNested) {
    return config;
  }

  const scannedProjects: HubProject[] = [];

  if (config.hub?.scan) {
    const { globbySync } = await import('globby');
    const pattern = config.hub.scan;
    const configPaths = globbySync(pattern, { cwd: root, absolute: true });

    for (const configPath of configPaths) {
      try {
        const childConfig = await loadUserConfig(dirname(configPath));
        if (!childConfig.hubProject) continue;

        const name = childConfig.name ?? basename(dirname(configPath));
        const hp = childConfig.hubProject;
        const href = childConfig.siteUrl;
        scannedProjects.push({
          name,
          description: hp.description,
          repo: hp.repo,
          status: hp.status,
          // An icon file is relative to the project and shipped from its folder.
          icon: hp.icon,
          iconRoot: dirname(configPath),
          tags: hp.tags,
          group: hp.group,
          source: { kind: 'none' },
          placement: { kind: 'card', href: href ?? '#' },
        });
      } catch {
        // Skip configs that fail to load
      }
    }
  }

  // Manual projects override scanned ones by name
  const manualNames = new Set((config.hub?.projects ?? []).map((p) => p.name));
  const merged = [
    ...scannedProjects.filter((p) => !manualNames.has(p.name)),
    ...(config.hub?.projects ?? []),
  ];

  for (const project of merged) {
    // Reject reserved source kinds at build time with a clear error.
    if (isReservedSource(project.source)) {
      throw new Error(
        `Hub project "${project.name}": source.kind "${project.source.kind}" is reserved and not implemented. ` +
          `Use source.kind "none" or "git".`,
      );
    }
    if (project.openapi && (project.source.kind !== 'git' || project.placement.kind !== 'tab')) {
      throw new Error(
        `Hub project "${project.name}": openapi needs source.kind "git" and placement.kind "tab", ` +
          `because the spec is read from the cloned docs folder and served under the tab.`,
      );
    }
  }

  // CLEARIFY_HUB_CACHE_DIR wins, so a run can use a fresh cache without
  // editing the hub's config (the hub canary does).
  const cacheDir = process.env.CLEARIFY_HUB_CACHE_DIR
    ? resolve(process.env.CLEARIFY_HUB_CACHE_DIR)
    : config.hub?.cacheDir
      ? resolve(root, config.hub.cacheDir)
      : resolve(root, 'node_modules/.cache/clearify-remote');
  const { resolveRemoteSource } = await import('./remote.js');

  // Tab placements with a git source: clone the repo, read its config, and add
  // its sections to the host's sections.
  const embedSections: { section: SectionConfig; owner: string }[] = [];
  const productKeys = new Set<string>();
  const hubApiSpecs: ResolvedApiSpec[] = [];
  for (const project of merged) {
    // Set again below only when the tab is pulled.
    delete project.homePath;
    delete project.productKey;
    if (project.source.kind !== 'git' || project.placement.kind !== 'tab') continue;
    const placement = project.placement;
    // Ties the tab's sections and API reference to its switcher entry.
    let productKey = slugify(project.name) || 'product';
    for (let n = 2; productKeys.has(productKey); n++) productKey = `${slugify(project.name) || 'product'}-${n}`;
    productKeys.add(productKey);
    const { kind: _kind, ...gitSource } = project.source;

    let localPath: string;
    try {
      ({ localPath } = await resolveRemoteSource(gitSource, cacheDir));
    } catch (err) {
      reportHubFailure(project, 'tab', err instanceof Error ? err.message : String(err));
      continue;
    }

    // Read the project's own clearify config to discover its sections. A sparse
    // clone holds only the root files and `source.path`, so a config that
    // imports from elsewhere in its repo cannot load. Then `source.path`, the
    // folder the hub itself declared, is the one section; without a
    // `source.path` the project's draft sections could not be told apart from
    // its public ones, so that is a failure.
    const hasConfigFile = CONFIG_FILES.some((f) => existsSync(resolve(localPath, f)));
    let remoteSections: SectionConfig[];
    if (!hasConfigFile) {
      const docsDir = gitSource.path ?? './docs';
      console.log(`  Hub tab "${project.name}": no clearify config in the repository, using "${docsDir}" as its only section.`);
      remoteSections = [{ label: project.name, docsDir }];
    } else {
      try {
        const remoteConfig = await loadUserConfig(localPath, { throwOnError: true });
        // A config that declares no docs folder leaves the choice to the hub:
        // its single section is source.path, as for a repository without a
        // config. Only a folder the module declares is checked against it.
        remoteSections = remoteConfig.sections ?? [
          { label: remoteConfig.name ?? project.name, docsDir: remoteConfig.docsDir ?? gitSource.path ?? './docs' },
        ];
      } catch (err) {
        const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
        if (!gitSource.path) {
          reportHubFailure(project, 'tab', `its clearify config could not be loaded (${reason}), and without source.path its public docs folder is unknown`);
          continue;
        }
        console.warn(
          `  ⚠ Hub tab "${project.name}": its clearify config could not be loaded (${reason}); ` +
            `using source.path "${gitSource.path}" as its only section.`,
        );
        remoteSections = [{ label: project.name, docsDir: gitSource.path }];
      }
    }

    // Filter sections based on placement.sections. Every label listed must
    // exist, so a typo cannot drop a section silently.
    const filter = placement.sections ?? 'public';
    if (Array.isArray(filter)) {
      const unknown = filter.filter((label) => !remoteSections.some((s) => s.label === label));
      if (unknown.length > 0) {
        reportHubFailure(
          project,
          'tab',
          `placement.sections names ${unknown.map((l) => `"${l}"`).join(', ')}, which the project does not have (it has ${remoteSections.map((s) => `"${s.label}"`).join(', ')})`,
        );
        continue;
      }
    }
    const filtered = remoteSections.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'public') return !s.draft;
      return filter.includes(s.label);
    });

    if (filtered.length === 0) {
      reportHubFailure(
        project,
        'tab',
        `no section to show (placement.sections is ${JSON.stringify(filter)}; the project has ${remoteSections.map((s) => `"${s.label}"${s.draft ? ' (draft)' : ''}`).join(', ') || 'none'})`,
      );
      continue;
    }

    // Only source.path is published: a section of the project's own config
    // that lies outside it (its config says ./docs, the hub clones
    // docs/public) would publish files the hub never chose.
    const publishRoot = resolve(localPath, gitSource.path ?? '.');
    const pulled: SectionConfig[] = [];
    let problem: string | undefined;
    for (const [i, s] of filtered.entries()) {
      const docsDir = s.docsDir.startsWith('/') ? s.docsDir : resolve(localPath, s.docsDir);
      if (!isInside(docsDir, publishRoot)) {
        problem = `docs folder "${s.docsDir}" of section "${s.label}" lies outside source.path "${gitSource.path ?? '.'}", and only that folder is published`;
        break;
      }
      if (!isDirectory(docsDir)) {
        problem = `docs folder "${s.docsDir}" of section "${s.label}" is not in the clone of ${gitSource.repo} (ref ${gitSource.ref ?? 'main'}, path ${gitSource.path ?? 'whole repository'})`;
        break;
      }
      const link = linkOutside(docsDir, publishRoot);
      if (link) {
        problem = `docs folder "${s.docsDir}" of section "${s.label}" ${link === '.' ? 'is a link' : `holds a link (${link})`} to files outside source.path "${gitSource.path ?? '.'}"`;
        break;
      }
      if (countPages(docsDir) === 0) {
        problem = `docs folder "${s.docsDir}" of section "${s.label}" has no .md or .mdx pages`;
        break;
      }
      const label = s.label === 'Documentation' ? project.name : s.label;
      let basePath: string;
      if (placement.basePath) {
        // The first imported section is the project's home at the base path;
        // every other one goes below it, at its own base path or its label.
        const own = s.basePath && s.basePath !== '/' ? s.basePath : '/' + slugify(label);
        basePath = i === 0 ? placement.basePath : placement.basePath + own;
      } else {
        basePath = s.basePath ?? '/' + slugify(label);
      }
      pulled.push({ label, docsDir, basePath, draft: s.draft, sitemap: s.sitemap, exclude: s.exclude, product: productKey });
    }
    if (problem) {
      reportHubFailure(project, 'tab', problem);
      continue;
    }

    if (project.openapi) {
      const docsRoot = resolve(localPath, gitSource.path ?? '.');
      const specPath = resolve(docsRoot, project.openapi.spec);
      if (!isInside(specPath, docsRoot)) {
        reportHubFailure(project, 'tab', `openapi.spec "${project.openapi.spec}" points outside the cloned docs folder "${gitSource.path ?? '.'}"`);
        continue;
      }
      if (!existsSync(specPath)) {
        reportHubFailure(project, 'tab', `openapi.spec "${project.openapi.spec}" is not in the cloned docs folder "${gitSource.path ?? '.'}"`);
        continue;
      }
      // A symbolic link in the clone must not reach a file outside it.
      if (!isInside(realpathSync(specPath), realpathSync(docsRoot))) {
        reportHubFailure(project, 'tab', `openapi.spec "${project.openapi.spec}" is a link to a file outside the cloned docs folder`);
        continue;
      }
      const tabBase = pulled[0].basePath!;
      const apiSpec: ResolvedApiSpec = {
        id: `${slugify(project.name)}-api`,
        label: `${project.name} API`,
        specPath,
        basePath: project.openapi.basePath ?? (tabBase === '/' ? '/api' : `${tabBase}/api`),
        owner: `hub project "${project.name}"`,
        product: productKey,
      };
      // Read and check the spec now, so `required: false` covers a bad spec too.
      try {
        await loadApiSpec(apiSpec);
      } catch (err) {
        reportHubFailure(project, 'tab', err instanceof Error ? err.message : String(err));
        continue;
      }
      const hidden = pageUnder(pulled, apiSpec.basePath);
      if (hidden) {
        reportHubFailure(project, 'tab', `its page "${hidden}" lies inside its API reference at "${apiSpec.basePath}", which would hide it; set openapi.basePath or move the page`);
        continue;
      }
      hubApiSpecs.push(apiSpec);
    }

    for (const section of pulled) embedSections.push({ section, owner: `hub project "${project.name}"` });
    // The hub home's card and the product switcher link here.
    project.homePath = pulled[0].basePath;
    project.productKey = productKey;
    console.log(`  Hub tab "${project.name}": ${pulled.length} section(s) pulled at ${pulled.map((s) => s.basePath).join(', ')}`);
  }

  // Process nested-placement projects with git source: clone their repos,
  // then overlay their docs into the target section's docsDir via a staging
  // directory. Group injections by target section label.
  const injectionsBySection = new Map<string, Map<string, string>>();
  const hostLabels = new Set((config.sections ?? []).map((s) => s.label));

  for (const project of merged) {
    if (project.source.kind !== 'git' || project.placement.kind !== 'nested') continue;
    const placement = project.placement;
    const { kind: _kind, ...gitSource } = project.source;

    if (!hostLabels.has(placement.into)) {
      reportHubFailure(project, 'nested', `target section "${placement.into}" is not one of this site's sections`);
      continue;
    }

    let localPath: string;
    let cached: boolean;
    try {
      ({ localPath, cached } = await resolveRemoteSource(gitSource, cacheDir));
    } catch (err) {
      reportHubFailure(project, 'nested', err instanceof Error ? err.message : String(err));
      continue;
    }

    // Without its own docsPath a nested project publishes source.path.
    const docsPath = placement.docsPath ?? gitSource.path ?? 'docs';
    const absoluteDocsPath = resolve(localPath, docsPath);
    const publishRoot = resolve(localPath, gitSource.path ?? '.');
    if (!isInside(absoluteDocsPath, publishRoot)) {
      reportHubFailure(project, 'nested', `docs path "${docsPath}" lies outside source.path "${gitSource.path ?? '.'}", and only that folder is published`);
      continue;
    }
    if (!isDirectory(absoluteDocsPath)) {
      reportHubFailure(project, 'nested', `docs path "${docsPath}" is not in the clone of ${gitSource.repo}`);
      continue;
    }
    const nestedLink = linkOutside(absoluteDocsPath, publishRoot);
    if (nestedLink) {
      reportHubFailure(project, 'nested', `docs path "${docsPath}" ${nestedLink === '.' ? 'is a link' : `holds a link (${nestedLink})`} to files outside source.path "${gitSource.path ?? '.'}"`);
      continue;
    }
    if (countPages(absoluteDocsPath) === 0) {
      reportHubFailure(project, 'nested', `docs path "${docsPath}" has no .md or .mdx pages`);
      continue;
    }

    if (!injectionsBySection.has(placement.into)) {
      injectionsBySection.set(placement.into, new Map());
    }
    const slugifiedName = slugify(project.name);
    const relPath = placement.group
      ? `projects/${placement.group}/${slugifiedName}`
      : `projects/${slugifiedName}`;
    injectionsBySection.get(placement.into)!.set(relPath, absoluteDocsPath);

    console.log(`  Hub nested "${project.name}": ${cached ? 'cached' : 'cloned'} to ${relPath}`);
  }

  // For each affected section, build a staging overlay and rewrite its docsDir
  const modifiedSections = config.sections ? [...config.sections] : undefined;

  if (injectionsBySection.size > 0 && modifiedSections) {
    for (const [sectionLabel, injections] of injectionsBySection) {
      const sectionIdx = modifiedSections.findIndex((s) => s.label === sectionLabel);
      const section = modifiedSections[sectionIdx];
      const sectionId = slugify(section.label);
      const originalDocsDir = section.docsDir.startsWith('/')
        ? section.docsDir
        : resolve(root, section.docsDir);
      const stagingDir = resolve(root, `node_modules/.cache/clearify-inject/${sectionId}`);

      buildStagingOverlay(stagingDir, originalDocsDir, injections);

      modifiedSections[sectionIdx] = {
        ...section,
        docsDir: stagingDir,
      };

      console.log(
        `  Hub inject: staging overlay for "${sectionLabel}" → ${stagingDir}`,
      );
    }
  }

  // The host's own sections (or its single default one) and the API
  // references, checked for clashing base paths with their owners named.
  const hostSections = (config.sections && config.sections.length > 0)
    ? config.sections.map((s, i) => ({ basePath: sectionBasePath(s, i), owner: `section "${s.label}"` }))
    : embedSections.length > 0 ? [] : [{ basePath: '/', owner: 'the site' }];
  assertUniqueBasePaths(
    [...hostSections, ...embedSections.map(({ section, owner }) => ({ basePath: section.basePath!, owner: `${owner} (section "${section.label}")` }))],
    [
      ...resolveApiSpecs({ ...config, hubApiSpecs: [] }, root).map((s) => ({ basePath: s.basePath, owner: s.owner })),
      ...hubApiSpecs.map((s) => ({ basePath: s.basePath, owner: `the API reference of ${s.owner}` })),
    ],
  );

  // Merge embed sections into host config
  const finalSections = [...(modifiedSections ?? config.sections ?? []), ...embedSections.map((e) => e.section)];
  const sectionsChanged = embedSections.length > 0 || injectionsBySection.size > 0;

  return {
    ...config,
    ...(sectionsChanged ? { sections: finalSections } : {}),
    ...(hubApiSpecs.length > 0 ? { hubApiSpecs } : {}),
    hub: {
      ...config.hub,
      projects: merged,
    },
  };
}

export { defineConfig } from '../types/index.js';
