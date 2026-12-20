import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite';
import { setLinkTargets } from '../core/remark-relative-links.js';
import type { IncomingMessage } from 'http';
import { resolve, dirname, sep } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { loadUserConfig, resolveConfig, resolveSections, scanHubProjects, resolveApiSpecs, loadApiSpec, loadDataConfig, writeDataConfig, deepMergeJsonWins, ClearifyDataSchema, specFileUrl } from '../core/config.js';
import { buildSectionData, resolveRootFiles, type SectionData } from '../core/navigation.js';
import type { ClearifyConfig, ResolvedApiSpec, ResolvedSection, RouteEntry, SectionNavigation, NavigationItem } from '../types/index.js';
import { numbered, operationRecords, type SearchRecord } from '../core/search.js';
import { parseOpenAPISpec } from '../core/openapi-parser.js';
import { operationAnchorId } from '../core/openapi-anchors.js';
import { pageMarkdown, markdownCopyPath } from '../core/page-markdown.js';
import { themeOverrideCss } from '../core/theme-css.js';
import { withDescriptionHtml } from '../core/openapi-markdown.js';
import { withThemeBootstrap } from '../core/theme-bootstrap.js';
import { resolveSiteAssets, logoContentType, withFavicon, type LogoAsset } from '../core/logo-assets.js';

const VIRTUAL_CONFIG = 'virtual:clearify/config';
const RESOLVED_VIRTUAL_CONFIG = '\0' + VIRTUAL_CONFIG;

const VIRTUAL_ROUTES = 'virtual:clearify/routes';
const RESOLVED_VIRTUAL_ROUTES = '\0' + VIRTUAL_ROUTES;

const VIRTUAL_NAVIGATION = 'virtual:clearify/navigation';
const RESOLVED_VIRTUAL_NAVIGATION = '\0' + VIRTUAL_NAVIGATION;

/** The list of search shards, each loaded on demand (`virtual:clearify/search/<n>`). */
const VIRTUAL_SEARCH_INDEX = 'virtual:clearify/search';
const RESOLVED_VIRTUAL_SEARCH_INDEX = '\0' + VIRTUAL_SEARCH_INDEX;
const VIRTUAL_SEARCH_SHARD = 'virtual:clearify/search/';
const RESOLVED_VIRTUAL_SEARCH_SHARD = '\0' + VIRTUAL_SEARCH_SHARD;

const VIRTUAL_MERMAID_SVGS = 'virtual:clearify/mermaid-svgs';
const RESOLVED_VIRTUAL_MERMAID_SVGS = '\0' + VIRTUAL_MERMAID_SVGS;

/** One module per API reference (`virtual:clearify/openapi-page/<n>`), so each spec is its own chunk. */
const VIRTUAL_OPENAPI_PAGE = 'virtual:clearify/openapi-page/';
const RESOLVED_VIRTUAL_OPENAPI_PAGE = '\0' + VIRTUAL_OPENAPI_PAGE;

const VIRTUAL_HUB = 'virtual:clearify/hub';
const RESOLVED_VIRTUAL_HUB = '\0' + VIRTUAL_HUB;

const VIRTUAL_ADMIN_ENABLED = 'virtual:clearify/admin-enabled';
const RESOLVED_VIRTUAL_ADMIN_ENABLED = '\0' + VIRTUAL_ADMIN_ENABLED;

/** Walk navigation depth-first, returning the first leaf path. */
function findFirstNavPath(items: NavigationItem[]): string | undefined {
  for (const item of items) {
    if (item.path) return item.path;
    if (item.children) {
      const found = findFirstNavPath(item.children);
      if (found) return found;
    }
  }
  return undefined;
}

const METHOD_COLORS: Record<string, string> = {
  GET: '#22c55e',
  POST: '#3b82f6',
  PUT: '#f59e0b',
  DELETE: '#ef4444',
  PATCH: '#8b5cf6',
};

interface ClearifyPluginOptions {
  /**
   * A config already resolved and hub-scanned by the caller (`clearify build`
   * scans once for its own pre-rendering), so the plugin does not clone again.
   */
  config?: ClearifyConfig;
  /**
   * The internal build: draft sections included, and the client config carries
   * `internal.siteUrl` as its `siteUrl`. Dev always shows drafts.
   */
  internal?: boolean;
  root?: string;
  mermaidSvgs?: Record<string, { lightSvg: string; darkSvg: string }>;
  mermaidStrategy?: 'client' | 'build';
}

/**
 * The config as any browser sees it: the internal build options never leave
 * the build (a public page must not name the internal host), and the internal
 * build's pages use the internal address as their site address.
 */
export function browserConfig(
  config: ClearifyConfig,
  internal = false,
): Omit<ClearifyConfig, 'internal' | 'hubApiSpecs'> & { markdownCopies: boolean } {
  // hubApiSpecs holds absolute paths of the build machine: never sent either.
  const { internal: internalOptions, hubApiSpecs: _hubApiSpecs, ...rest } = config;
  // Each page has a Markdown copy (`<route>.md`) where the build writes the
  // llms files: the public build unless turned off, the internal one on request.
  const markdownCopies = internal ? internalOptions?.llmsTxt === true : config.generateLlmsTxt !== false;
  return internal ? { ...rest, siteUrl: internalOptions?.siteUrl, markdownCopies } : { ...rest, markdownCopies };
}

export function clearifyPlugin(options: ClearifyPluginOptions = {}): Plugin[] {
  let config: ClearifyConfig;
  let userRoot: string;
  let resolvedViteConfig: ResolvedConfig;
  let visibleSections: ResolvedSection[];
  let sectionDataList: SectionData[];
  let allRoutes: RouteEntry[];
  let allSectionNavigations: SectionNavigation[];
  /** Search records per shard: one per hub product, "" for the site's own sections. */
  let searchShards: Map<string, Omit<SearchRecord, 'id'>[]>;

  // Mutable SVG data — starts with provided data or empty, updated in dev warm-up
  let mermaidSvgData: Record<string, { lightSvg: string; darkSvg: string }> =
    options.mermaidSvgs ?? {};

  function getRootFiles() {
    return resolveRootFiles(config, userRoot);
  }

  /** The shard list and every shard, after the pages or specs changed. */
  function invalidateSearch(server: ViteDevServer) {
    for (const mod of server.moduleGraph.idToModuleMap.values()) {
      if (mod.id === RESOLVED_VIRTUAL_SEARCH_INDEX || mod.id?.startsWith(RESOLVED_VIRTUAL_SEARCH_SHARD)) server.moduleGraph.invalidateModule(mod);
    }
  }

  async function refreshDocs() {
    const rootFiles = getRootFiles();
    sectionDataList = visibleSections.map((section) =>
      buildSectionData(section, rootFiles, config.navigation)
    );

    // Flatten all sections' data
    allRoutes = sectionDataList.flatMap((sd) => sd.routes);
    allSectionNavigations = sectionDataList.map((sd) => sd.navigation);

    // Search records, one shard per product, so a reader loads only what
    // they search (the site's own sections are the shard "").
    searchShards = new Map();
    const shard = (key: string | undefined) => {
      const k = key ?? '';
      if (!searchShards.has(k)) searchShards.set(k, []);
      return searchShards.get(k)!;
    };
    for (const sd of sectionDataList) shard(sd.section.product).push(...sd.searchRecords);

    // API references: the site's own spec and one per hub project
    apiSpecs = resolveApiSpecs(config, userRoot);
    // Relative Markdown links resolve to these pages and API references, and
    // copy files only from these folders (core/remark-relative-links.ts).
    setLinkTargets({
      routes: allRoutes,
      apiBasePaths: apiSpecs.map((spec) => spec.basePath),
      // module:<name>/<page> links: the base paths of every section a hub
      // tab pulled in (a tab without its own basePath keeps each section's),
      // or the parent hub.
      modules: visibleSections.filter((section) => section.product !== undefined).map((section) => section.basePath),
      hubUrl: config.hubProject?.hubUrl,
      roots: [
        ...visibleSections.map((section) => section.docsDir),
        ...[rootFiles.readmePath, rootFiles.changelogPath, rootFiles.roadmapPath].filter((p): p is string => !!p).map((p) => dirname(p)),
      ],
    });
    const pageRoutes = [...allRoutes];
    for (const [index, apiSpec] of apiSpecs.entries()) {
      const basePath = apiSpec.basePath;
      const clash = pageRoutes.find((r) => r.path === basePath || r.path.startsWith(basePath + '/'));
      if (clash) {
        throw new Error(
          `The page ${clash.path} (${clash.filePath}) lies inside the API reference of ${apiSpec.owner} at "${basePath}", which would hide it. Move the page or set another openapi basePath.`,
        );
      }
      const specData = await getSpecData(apiSpec);
      const tagGroups = parseOpenAPISpec(specData);
      const sectionId = apiSpec.id;

      const opAnchor = (tag: string, method: string, opPath: string): string =>
        `${basePath}#${operationAnchorId(tag, method, opPath)}`;

      const navItems: NavigationItem[] = tagGroups.map((group) => ({
        label: group.tag,
        children: group.operations.map((op) => ({
          label: `${op.summary}`,
          path: opAnchor(group.tag, op.method, op.path),
          badge: op.method,
          badgeColor: METHOD_COLORS[op.method] ?? 'var(--clearify-primary)',
        })),
      }));

      allSectionNavigations.push({ id: sectionId, label: apiSpec.label, basePath, navigation: navItems, kind: 'api', ...(apiSpec.product ? { product: apiSpec.product } : {}) });

      allRoutes.push({
        path: `${basePath}/*`,
        filePath: '',
        componentPath: VIRTUAL_OPENAPI_PAGE + index,
        frontmatter: { title: apiSpec.label, description: specData.info?.description ?? 'API documentation' },
        sectionId,
      });

      shard(apiSpec.product).push(...operationRecords(tagGroups, basePath, apiSpec.label));
    }

    // Auto-redirect for sections without a route at their basePath
    for (const sectionNav of allSectionNavigations) {
      const bp = sectionNav.basePath;
      const hasRoute = allRoutes.some(
        (r) => r.path === bp || r.path === `${bp}/*`
      );
      if (!hasRoute) {
        const firstPath = findFirstNavPath(sectionNav.navigation);
        if (firstPath) {
          allRoutes.push({
            path: bp,
            filePath: '',
            frontmatter: { title: sectionNav.label },
            sectionId: sectionNav.id,
            redirectTo: firstPath,
          });
        }
      }
    }
  }

  function generateRoutesCode(): string {
    const imports: string[] = [];
    const routeEntries: string[] = [];

    allRoutes.forEach((route, i) => {
      if (route.redirectTo) {
        routeEntries.push(
          `  { path: ${JSON.stringify(route.path)}, redirectTo: ${JSON.stringify(route.redirectTo)} }`
        );
      } else {
        const varName = `Route${i}`;
        if (route.componentPath) {
          imports.push(`const ${varName} = () => import('${route.componentPath}');`);
        } else {
          imports.push(`const ${varName} = () => import(/* @vite-ignore */ '${route.filePath}');`);
        }
        // A page written in Markdown has a copy at <route>.md (see build).
        const markdown = !route.componentPath && /\.mdx?$/i.test(route.filePath);
        routeEntries.push(
          `  { path: ${JSON.stringify(route.path)}, component: ${varName}, frontmatter: ${JSON.stringify(route.frontmatter)}${markdown ? ', markdown: true' : ''} }`
        );
      }
    });

    return `${imports.join('\n')}\nexport default [\n${routeEntries.join(',\n')}\n];`;
  }

  /** Collect all .md/.mdx file paths from visible sections */
  function getAllDocFiles(): string[] {
    const files: string[] = [];
    for (const route of allRoutes) {
      if (route.filePath.endsWith('.md') || route.filePath.endsWith('.mdx')) {
        files.push(route.filePath);
      }
    }
    return files;
  }

  let apiSpecs: ResolvedApiSpec[] = [];
  let logoAssets: LogoAsset[] = [];
  /** The favicon address, a shipped asset or the site's own URL. */
  let faviconHref: string | undefined;
  const specCache = new Map<string, Record<string, any>>();

  /** A declared spec that is missing or invalid fails the build (see loadApiSpec). */
  async function getSpecData(apiSpec: ResolvedApiSpec): Promise<Record<string, any>> {
    const cached = specCache.get(apiSpec.specPath);
    if (cached) return cached;
    const data = await loadApiSpec(apiSpec);
    specCache.set(apiSpec.specPath, data);
    return data;
  }

  async function openApiPageModule(index: number): Promise<string> {
    const apiSpec = apiSpecs[index];
    if (!apiSpec) return 'export default function Missing() { return null; }';
    const specData = await getSpecData(apiSpec);
    return [
      `import React from 'react';`,
      `import OpenAPIPage from '@clearify/theme/components/OpenAPIPage';`,
      `const spec = ${JSON.stringify(withDescriptionHtml(specData))};`,
      `const specUrl = ${JSON.stringify(specFileUrl(apiSpec))};`,
      `export default function ApiReferencePage() { return React.createElement(OpenAPIPage, { spec, specUrl }); }`,
      `export const frontmatter = ${JSON.stringify({ title: apiSpec.label, description: specData.info?.description ?? 'API documentation' })};`,
    ].join('\n');
  }

  const mainPlugin: Plugin = {
    name: 'clearify',
    enforce: 'pre',

    async configResolved(viteConfig) {
      resolvedViteConfig = viteConfig;
      userRoot = options.root ?? process.cwd();
      if (options.config) {
        config = options.config;
      } else {
        const userConfig = await loadUserConfig(userRoot);
        config = resolveConfig(userConfig, userRoot);
        config = await scanHubProjects(config, userRoot);
      }

      const allSections = await resolveSections(config, userRoot);
      const isDev = resolvedViteConfig.command === 'serve';

      // Draft sections included in dev and in the internal build, excluded
      // from the public build
      visibleSections = isDev || options.internal
        ? allSections
        : allSections.filter((s) => !s.draft);

      // Local logo, favicon and hub icon files are served at hashed paths and
      // shipped with the build
      const siteAssets = resolveSiteAssets(config, userRoot);
      logoAssets = siteAssets.assets;
      faviconHref = siteAssets.favicon;
      config = siteAssets.config;

      await refreshDocs();
    },

    generateBundle() {
      for (const asset of logoAssets) {
        this.emitFile({ type: 'asset', fileName: asset.url.slice(1), source: readFileSync(asset.path) });
      }
      // Each API reference's spec file, as written, for its download link
      for (const apiSpec of apiSpecs) {
        this.emitFile({ type: 'asset', fileName: specFileUrl(apiSpec).slice(1), source: readFileSync(apiSpec.specPath) });
      }
    },

    resolveId(id) {
      if (id === VIRTUAL_CONFIG) return RESOLVED_VIRTUAL_CONFIG;
      if (id === VIRTUAL_ROUTES) return RESOLVED_VIRTUAL_ROUTES;
      if (id === VIRTUAL_NAVIGATION) return RESOLVED_VIRTUAL_NAVIGATION;
      if (id === VIRTUAL_SEARCH_INDEX) return RESOLVED_VIRTUAL_SEARCH_INDEX;
      if (id.startsWith(VIRTUAL_SEARCH_SHARD)) return '\0' + id;
      if (id === VIRTUAL_MERMAID_SVGS) return RESOLVED_VIRTUAL_MERMAID_SVGS;
      if (id.startsWith(VIRTUAL_OPENAPI_PAGE)) return '\0' + id;
      if (id === VIRTUAL_HUB) return RESOLVED_VIRTUAL_HUB;
      if (id === VIRTUAL_ADMIN_ENABLED) return RESOLVED_VIRTUAL_ADMIN_ENABLED;
      return null;
    },

    async load(id) {
      if (id === RESOLVED_VIRTUAL_CONFIG) {
        // The internal build options never reach a browser bundle (the public
        // bundle must not name the internal host), and the internal build's
        // client uses the internal address for canonical links.
        return `export default ${JSON.stringify(browserConfig(config, options.internal))};`;
      }
      if (id === RESOLVED_VIRTUAL_ROUTES) {
        return generateRoutesCode();
      }
      if (id === RESOLVED_VIRTUAL_NAVIGATION) {
        return `export default ${JSON.stringify(allSectionNavigations)};`;
      }
      if (id === RESOLVED_VIRTUAL_SEARCH_INDEX) {
        // Each shard is its own chunk, fetched when search needs it.
        const entries = [...searchShards.keys()].map(
          (key, n) => `{ key: ${JSON.stringify(key)}, load: () => import(${JSON.stringify(VIRTUAL_SEARCH_SHARD + n)}) }`,
        );
        return `export default [${entries.join(', ')}];`;
      }
      if (id.startsWith(RESOLVED_VIRTUAL_SEARCH_SHARD)) {
        const n = Number(id.slice(RESOLVED_VIRTUAL_SEARCH_SHARD.length));
        const records = [...searchShards.values()][n];
        if (!records) throw new Error(`clearify: no search shard ${n} (there are ${searchShards.size})`);
        return `export default ${JSON.stringify(numbered(records))};`;
      }
      if (id === RESOLVED_VIRTUAL_MERMAID_SVGS) {
        return `export default ${JSON.stringify(mermaidSvgData)};`;
      }
      if (id.startsWith(RESOLVED_VIRTUAL_OPENAPI_PAGE)) {
        return await openApiPageModule(Number(id.slice(RESOLVED_VIRTUAL_OPENAPI_PAGE.length)));
      }
      if (id === RESOLVED_VIRTUAL_HUB) {
        const hubData = config.hub ?? null;
        return `export default ${JSON.stringify(hubData)};`;
      }
      if (id === RESOLVED_VIRTUAL_ADMIN_ENABLED) {
        const enabled = resolvedViteConfig.command === 'serve';
        return `export default ${enabled};`;
      }
      return null;
    },

    configureServer(server: ViteDevServer) {
      // Serve the logo files at the paths the browser config names
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        const spec = apiSpecs.find((a) => specFileUrl(a) === url);
        if (spec && (req.method === 'GET' || req.method === 'HEAD')) {
          let body: Buffer;
          try {
            body = readFileSync(spec.specPath);
          } catch {
            res.statusCode = 404;
            res.end(`OpenAPI spec not found: ${spec.specPath}`);
            return;
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(body);
          return;
        }
        const asset = logoAssets.find((a) => a.url === url);
        if (!asset) return next();
        res.setHeader('Content-Type', logoContentType(asset.path));
        res.end(readFileSync(asset.path));
      });

      // Watch all section directories
      for (const section of visibleSections) {
        server.watcher.add(section.docsDir);
      }

      // Also watch the root-level files the site opted into
      const rootFiles = getRootFiles();
      for (const rootFile of [rootFiles.changelogPath, rootFiles.roadmapPath, rootFiles.readmePath]) {
        if (rootFile && existsSync(rootFile)) {
          server.watcher.add(rootFile);
        }
      }

      // Watch every OpenAPI spec for live reload
      const specPaths = new Set(apiSpecs.map((spec) => spec.specPath));
      for (const specPath of specPaths) server.watcher.add(specPath);
      server.watcher.on('change', (changedPath: string) => {
        if (!specPaths.has(changedPath)) return;
        specCache.delete(changedPath);
        refreshDocs().then(() => {
          for (const mod of server.moduleGraph.idToModuleMap.values()) {
            if (mod.id?.startsWith(RESOLVED_VIRTUAL_OPENAPI_PAGE)) server.moduleGraph.invalidateModule(mod);
          }
          for (const id of [RESOLVED_VIRTUAL_ROUTES, RESOLVED_VIRTUAL_NAVIGATION]) {
            const mod = server.moduleGraph.getModuleById(id);
            if (mod) server.moduleGraph.invalidateModule(mod);
          }
          invalidateSearch(server);
          server.ws.send({ type: 'full-reload' });
        }, (err) => {
          console.error(`  ${err instanceof Error ? err.message : err}`);
        });
      });

      const mermaidStrategy = options.mermaidStrategy ?? config.mermaid?.strategy ?? 'client';

      // Background mermaid warm-up for build strategy in dev
      if (mermaidStrategy === 'build') {
        let renderer: any = null;

        // Track known mermaid definitions per file for incremental updates
        const fileMermaidHashes = new Map<string, Set<string>>();

        const warmUp = async () => {
          try {
            const { MermaidRenderer } = await import('../core/mermaid-renderer.js');
            const { mermaidContentHash } = await import('../core/mermaid-utils.js');
            const { setPreRenderedMermaidSvgs } = await import('../core/remark-mermaid.js');

            const cacheDir = resolve(userRoot, 'node_modules/.cache/clearify-mermaid');
            renderer = new MermaidRenderer({ cacheDir });
            await renderer.launch();

            // Scan all doc files
            const docFiles = getAllDocFiles();
            const definitions = new Map<string, string>();
            const mermaidRegex = /```mermaid\s*\n([\s\S]*?)```/g;

            for (const filePath of docFiles) {
              if (!existsSync(filePath)) continue;
              const content = readFileSync(filePath, 'utf-8');
              const hashes = new Set<string>();
              let match;
              while ((match = mermaidRegex.exec(content)) !== null) {
                const def = match[1].trim();
                const hash = mermaidContentHash(def);
                definitions.set(hash, def);
                hashes.add(hash);
              }
              fileMermaidHashes.set(filePath, hashes);
            }

            if (definitions.size === 0) {
              console.log('  No mermaid diagrams found.');
              return;
            }

            const rendered = await renderer.renderBatch(definitions);

            // Populate mermaidSvgData
            const svgRecord: Record<string, { lightSvg: string; darkSvg: string }> = {};
            const svgMap = new Map<string, { lightSvg: string; darkSvg: string }>();
            for (const [hash, data] of rendered) {
              svgRecord[hash] = data;
              svgMap.set(hash, data);
            }
            mermaidSvgData = svgRecord;

            // Set remark plugin cache
            setPreRenderedMermaidSvgs(svgMap);

            // Invalidate virtual module and trigger full reload
            const mermaidMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MERMAID_SVGS);
            if (mermaidMod) server.moduleGraph.invalidateModule(mermaidMod);
            server.ws.send({ type: 'full-reload' });

            console.log(`  Mermaid warm-up complete (${rendered.size} diagrams)`);
          } catch (err) {
            console.warn('  Mermaid warm-up failed:', err instanceof Error ? err.message : err);
          }
        };

        // Launch warm-up in background (don't block server startup)
        setTimeout(warmUp, 100);

        // Cleanup on server close
        server.httpServer?.on('close', async () => {
          if (renderer) {
            await renderer.close();
            renderer = null;
          }
        });

        // Incremental re-rendering on file change
        server.watcher.on('change', async (filePath: string) => {
          if (!filePath.endsWith('.md') && !filePath.endsWith('.mdx')) return;
          if (!renderer) return;

          try {
            const { mermaidContentHash } = await import('../core/mermaid-utils.js');
            const { setPreRenderedMermaidSvgs } = await import('../core/remark-mermaid.js');

            const content = readFileSync(filePath, 'utf-8');
            const mermaidRegex = /```mermaid\s*\n([\s\S]*?)```/g;
            const currentHashes = new Set<string>();
            const newDefinitions = new Map<string, string>();
            let match;

            while ((match = mermaidRegex.exec(content)) !== null) {
              const def = match[1].trim();
              const hash = mermaidContentHash(def);
              currentHashes.add(hash);

              // Check if this hash is new or changed
              if (!mermaidSvgData[hash]) {
                newDefinitions.set(hash, def);
              }
            }

            fileMermaidHashes.set(filePath, currentHashes);

            if (newDefinitions.size > 0) {
              const rendered = await renderer.renderBatch(newDefinitions);
              for (const [hash, data] of rendered) {
                mermaidSvgData[hash] = data;
              }

              // Update remark cache with all known SVGs
              const svgMap = new Map(Object.entries(mermaidSvgData));
              setPreRenderedMermaidSvgs(svgMap);

              // Invalidate virtual module
              const mermaidMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MERMAID_SVGS);
              if (mermaidMod) server.moduleGraph.invalidateModule(mermaidMod);
            }
          } catch (err) {
            console.warn('  Mermaid incremental render failed:', err instanceof Error ? err.message : err);
          }
        });
      }

      server.watcher.on('all', (event, path) => {
        const isChangelog = path === rootFiles.changelogPath;
        const isRoadmap = path === rootFiles.roadmapPath;
        const isReadme = path === rootFiles.readmePath;
        const isInSection = visibleSections.some((s) => path.startsWith(s.docsDir));
        if (!isChangelog && !isRoadmap && !isReadme && !isInSection) return;
        if (!path.endsWith('.md') && !path.endsWith('.mdx')) return;

        if (event === 'add' || event === 'unlink' || event === 'change') {
          refreshDocs().then(() => {
            const routesMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ROUTES);
            const navMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_NAVIGATION);
            if (routesMod) server.moduleGraph.invalidateModule(routesMod);
            if (navMod) server.moduleGraph.invalidateModule(navMod);
            invalidateSearch(server);
            // A page added or removed changes where relative links lead, so
            // every compiled page is compiled again.
            if (event !== 'change') {
              for (const mod of server.moduleGraph.idToModuleMap.values()) {
                if (mod.id && /\.mdx?(\?|$)/.test(mod.id)) server.moduleGraph.invalidateModule(mod);
              }
            }

            server.ws.send({ type: 'full-reload' });
          });
        }
      });

      // Watch clearify.data.json for live reload
      const dataJsonPath = resolve(userRoot, 'clearify.data.json');
      server.watcher.add(dataJsonPath);
      server.watcher.on('change', (changedPath: string) => {
        if (changedPath === dataJsonPath) {
          // Invalidate all virtual modules and full-reload
          for (const resolvedId of [
            RESOLVED_VIRTUAL_CONFIG,
            RESOLVED_VIRTUAL_ROUTES,
            RESOLVED_VIRTUAL_NAVIGATION,
          ]) {
            const mod = server.moduleGraph.getModuleById(resolvedId);
            if (mod) server.moduleGraph.invalidateModule(mod);
          }
          invalidateSearch(server);
          server.ws.send({ type: 'full-reload' });
        }
      });

      // --- Admin REST API middleware ---
      function readJsonBody(req: IncomingMessage): Promise<any> {
        return new Promise((resolve, reject) => {
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString()));
            } catch {
              reject(new Error('Invalid JSON'));
            }
          });
          req.on('error', reject);
        });
      }

      // A page's Markdown copy (`<route>.md`), as the build writes it, so
      // the "View as Markdown" link works while writing docs too.
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        // Only where the build writes them, so the preview does not promise more.
        if (!browserConfig(config, options.internal).markdownCopies) return next();
        let pathname = req.url?.split('?')[0] ?? '';
        if (!pathname.endsWith('.md')) return next();
        try {
          pathname = decodeURIComponent(pathname);
        } catch {
          return next();
        }
        const route = allRoutes.find((r) => !r.redirectTo && r.filePath && markdownCopyPath(r.path) === pathname);
        if (!route || !existsSync(route.filePath)) return next();
        const body = pageMarkdown({
          raw: readFileSync(route.filePath, 'utf-8'),
          sourcePath: route.filePath,
          routePath: route.path,
          title: route.frontmatter.title ?? 'Untitled',
          absolute: (path) => path,
          assetUrl: (file) => `/@fs${file.split(sep).join('/').replace(/^\/?/, '/')}`,
        });
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.end(req.method === 'HEAD' ? undefined : body);
      });

      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?') ?? [''];
        const pathname = url[0];
        const query = new URLSearchParams(url[1] ?? '');

        if (!pathname.startsWith('/__clearify/api/')) return next();

        res.setHeader('Content-Type', 'application/json');

        try {
          // GET /__clearify/api/config → full resolved config
          if (req.method === 'GET' && pathname === '/__clearify/api/config') {
            res.end(JSON.stringify(browserConfig(config)));
            return;
          }

          // GET /__clearify/api/config/data → raw clearify.data.json
          if (req.method === 'GET' && pathname === '/__clearify/api/config/data') {
            const data = loadDataConfig(userRoot);
            res.end(JSON.stringify(data));
            return;
          }

          // PUT /__clearify/api/config/data → replace clearify.data.json
          if (req.method === 'PUT' && pathname === '/__clearify/api/config/data') {
            const body = await readJsonBody(req);
            const result = ClearifyDataSchema.safeParse(body);
            if (!result.success) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Validation failed', issues: result.error.issues }));
              return;
            }
            writeDataConfig(userRoot, body);
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          // PATCH /__clearify/api/config/data → merge into clearify.data.json
          if (req.method === 'PATCH' && pathname === '/__clearify/api/config/data') {
            const body = await readJsonBody(req);
            const existing = loadDataConfig(userRoot);
            const merged = deepMergeJsonWins(existing, body);
            const result = ClearifyDataSchema.safeParse(merged);
            if (!result.success) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Validation failed', issues: result.error.issues }));
              return;
            }
            writeDataConfig(userRoot, merged);
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          // GET /__clearify/api/config/schema → return JSON schema
          if (req.method === 'GET' && pathname === '/__clearify/api/config/schema') {
            const pkgDir = dirname(fileURLToPath(import.meta.url));
            const schemaPath = resolve(pkgDir, '../../dist/config-schema.json');
            if (existsSync(schemaPath)) {
              res.end(readFileSync(schemaPath, 'utf-8'));
            } else {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Schema file not found' }));
            }
            return;
          }

          // GET /__clearify/api/fs/dirs → list subdirectories of ?root= param
          if (req.method === 'GET' && pathname === '/__clearify/api/fs/dirs') {
            const rootParam = query.get('root') ?? '.';
            const target = resolve(userRoot, rootParam);
            // Security: ensure target is within userRoot
            if (!target.startsWith(userRoot)) {
              res.statusCode = 403;
              res.end(JSON.stringify({ error: 'Path outside project root' }));
              return;
            }
            if (!existsSync(target)) {
              res.end(JSON.stringify({ dirs: [] }));
              return;
            }
            const dirs = readdirSync(target).filter((entry) => {
              try {
                return statSync(resolve(target, entry)).isDirectory();
              } catch {
                return false;
              }
            });
            res.end(JSON.stringify({ dirs }));
            return;
          }

          // Unknown API route
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Not found' }));
        } catch (err: any) {
          res.statusCode = err.message === 'Invalid JSON' ? 400 : 500;
          res.end(JSON.stringify({ error: err.message ?? 'Internal server error' }));
        }
      });

      // Return post-middleware for SPA fallback on all known route prefixes.
      // This runs after Vite's built-in static file handling, ensuring that
      // direct navigation / page refresh on deep links (e.g. /api, /internal/*)
      // serves the SPA index.html so React Router can handle them client-side.
      return () => {
        server.middlewares.use((req, _res, next) => {
          if (req.method !== 'GET' || !req.headers.accept?.includes('text/html')) {
            return next();
          }
          const url = req.url?.split('?')[0] ?? '';

          // Check section basePaths (skip root "/" to avoid catching everything)
          const sectionMatch = visibleSections.some(
            (s) => s.basePath !== '/' && url.startsWith(s.basePath)
          );

          // Check the API references' base paths
          const apiMatch = apiSpecs.some(
            (spec) => url === spec.basePath || url.startsWith(spec.basePath + '/'),
          );

          if (sectionMatch || apiMatch) {
            req.url = '/index.html';
          }

          next();
        });
      };
    },
  };

  const headInjectionPlugin: Plugin = {
    name: 'clearify-head-injection',
    transformIndexHtml(html) {
      const tags: string[] = [];

      // The theme is set before the first paint: a fixed mode is written into
      // <html>, and in auto mode a small script reads the visitor's choice
      // (or the system setting) before anything renders.
      html = withThemeBootstrap(html, config.theme?.mode ?? 'auto');

      if (config.customCss) {
        const cssPath = resolve(userRoot, config.customCss);
        // In dev, Vite serves files from the FS; use /@fs/ prefix for absolute paths
        const href = `/@fs/${cssPath}`;
        tags.push(`<link rel="stylesheet" href="${href}" />`);
      }

      // theme.primaryColor; a site's own CSS overrides it with html:root / html.dark
      const themeCss = themeOverrideCss(config.theme?.primaryColor);
      if (themeCss) tags.push(`<style data-clearify-theme>${themeCss}</style>`);

      if (config.headTags && config.headTags.length > 0) {
        tags.push(...config.headTags);
      }

      // The favicon (the logo by default) replaces the built-in book icon.
      if (faviconHref) {
        html = withFavicon(html, faviconHref);
      }

      if (tags.length === 0) return html;

      // Inject before closing </head>
      return html.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
    },
  };

  return [mainPlugin, headInjectionPlugin];
}
