import { build as viteBuild, type InlineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mdx from '@mdx-js/rollup';
import remarkGfm from 'remark-gfm';
import { remarkRelativeLinks } from '../core/remark-relative-links.js';
import { remarkHtmlAnchors } from '../core/remark-html-anchors.js';
import remarkFrontmatter from 'remark-frontmatter';
import remarkMdxFrontmatter from 'remark-mdx-frontmatter';
import rehypeShiki from '@shikijs/rehype';
import { rehypeHeadingIds } from '../core/heading-ids.js';
import tailwindcss from '@tailwindcss/vite';
import { resolve, dirname, relative, isAbsolute } from 'path';
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync, copyFileSync, realpathSync } from 'fs';
import { createHash } from 'crypto';
import { basename } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { clearifyPlugin } from '../vite-plugin/index.js';
import { loadUserConfig, resolveConfig, resolveSections, scanHubProjects, resolveApiSpecs } from '../core/config.js';
import { buildSectionData, resolveRootFiles, type SectionData } from '../core/navigation.js';
import { remarkMermaidToComponent, setPreRenderedMermaidSvgs, clearPreRenderedMermaidSvgs } from '../core/remark-mermaid.js';
import { mermaidContentHash } from '../core/mermaid-utils.js';
import type { ClearifyConfig, HubProject, RouteEntry } from '../types/index.js';
import { generateLlmsTxt, generateLlmsFullTxt, type LlmsDocEntry, type LlmsProduct } from '../core/llms-txt.js';
import { pageMarkdown, markdownCopyPath } from '../core/page-markdown.js';
import { writeRedirects } from '../core/redirects.js';
import { internalOutDirProblem } from './internal-out.js';

function findPackageRoot(): string {
  let dir = fileURLToPath(new URL('.', import.meta.url));
  for (let i = 0; i < 10; i++) {
    if (existsSync(resolve(dir, 'package.json'))) return dir;
    const parent = resolve(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function resolveClientPath(...segments: string[]) {
  const packageRoot = findPackageRoot();
  return resolve(packageRoot, 'src', 'client', ...segments);
}

/**
 * Resolve the canonical path for a package, ensuring only one copy is bundled.
 * When the Vite root (src/client/) differs from the user's project root,
 * packages like @mdx-js/react and react can be resolved from two different
 * node_modules trees, creating duplicate React contexts that silently break
 * MDXProvider / useMDXComponents pairing.
 */
function dedupeResolve() {
  const require = createRequire(import.meta.url);
  // Packages that MUST be singletons to avoid duplicate React context issues
  const dedupePkgs = ['@mdx-js/react', 'react', 'react-dom', 'react-router-dom'];
  const alias: Record<string, string> = {};
  for (const pkg of dedupePkgs) {
    try {
      alias[pkg] = dirname(require.resolve(`${pkg}/package.json`));
    } catch {
      // Package not installed — skip
    }
  }
  return { alias, dedupe: dedupePkgs };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function generateSitemap(routes: { path: string }[], siteUrl?: string): string {
  const base = siteUrl?.replace(/\/$/, '') ?? '';
  const urls = routes.map((r) => {
    const loc = base
      ? `${base}${r.path === '/' ? '/' : r.path + '/'}`
      : r.path === '/' ? '/' : r.path + '/';
    return `  <url><loc>${loc}</loc></url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Flatten scanned section data into the shape the llms.txt generators expect.
 * Docs with a very high `order` (CHANGELOG and ROADMAP, when opted in) land in
 * the optional bucket so the main index stays focused on the canonical docs.
 */
function collectLlmsDocs(sections: SectionData[]): (LlmsDocEntry & { filePath: string; product?: string })[] {
  const out: (LlmsDocEntry & { filePath: string; product?: string })[] = [];
  for (const sd of sections) {
    for (const doc of sd.docs) {
      const title = doc.frontmatter.title ?? 'Untitled';
      const optional = (doc.frontmatter.order ?? 0) >= 9000;
      const markdown = existsSync(doc.filePath) ? readFileSync(doc.filePath, 'utf-8') : '';
      out.push({
        title,
        routePath: doc.routePath,
        sectionLabel: sd.section.label,
        markdown,
        optional,
        filePath: doc.filePath,
        product: sd.section.product,
      });
    }
  }
  return out;
}

/** The real path, so a symlinked folder (macOS /var is /private/var) matches. */
function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

/** Source file to published address of every file the client build emitted. */
function emittedFiles(output: unknown, viteRoot: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const bundle of Array.isArray(output) ? output : [output]) {
    for (const item of (bundle as { output?: any[] })?.output ?? []) {
      if (item?.type !== 'asset') continue;
      for (const name of item.originalFileNames ?? []) files.set(realPath(resolve(viteRoot, name)), `/${item.fileName}`);
    }
  }
  return files;
}

/**
 * The Markdown copies of the pages (`<route>.md`) and the llms files: one
 * pair for the whole site, and in a hub one pair per product beside its
 * pages (`/shop/llms.txt`), which the site's llms.txt lists.
 */
function writeMarkdownForAgents(options: {
  config: ClearifyConfig;
  siteUrl: string | undefined;
  outDir: string;
  sections: SectionData[];
  emitted: Map<string, string>;
}) {
  const { config, siteUrl, outDir, sections, emitted } = options;
  const base = (siteUrl ?? '').replace(/\/+$/, '');
  const absolute = (path: string) => `${base}${path}`;
  // A file the bundle inlined (an image under Vite's 4 KB limit) has no
  // address of its own: the copies get one, hashed like the bundle's.
  const copied = new Map<string, string>();
  const assetUrl = (file: string) => {
    const real = realPath(file);
    const known = emitted.get(real) ?? copied.get(real);
    if (known) return known;
    if (!existsSync(real)) return undefined;
    const content = readFileSync(real);
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 8);
    const name = basename(real).replace(/[^\w.-]+/g, '-');
    const dot = name.lastIndexOf('.');
    const address = `/assets/${dot > 0 ? name.slice(0, dot) : name}-${hash}${dot > 0 ? name.slice(dot) : ''}`;
    const target = resolve(outDir, address.slice(1));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    copied.set(real, address);
    return address;
  };

  const docs = collectLlmsDocs(sections);
  for (const doc of docs) {
    // An empty page still gets a copy (its title): the page links it.
    if (!existsSync(doc.filePath)) continue;
    const body = pageMarkdown({
      raw: doc.markdown,
      sourcePath: doc.filePath,
      routePath: doc.routePath,
      title: doc.title,
      absolute,
      assetUrl,
      warn: (message) => console.warn(`  [clearify] ${message}`),
    });
    const path = markdownCopyPath(doc.routePath);
    const target = resolve(outDir, path.slice(1));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
    doc.markdownPath = path;
    doc.body = body;
  }
  console.log(`  Wrote ${docs.filter((d) => d.markdownPath).length} Markdown copies of pages.`);

  const llmsConfig = { ...config, siteUrl };
  const write = (path: string, content: string) => {
    const target = resolve(outDir, path.slice(1));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    console.log(`  Generated ${target} (${formatBytes(Buffer.byteLength(content, 'utf-8'))})`);
  };

  const plan = llmsPlan(config.hub?.projects ?? [], docs);
  for (const { product, home, docs: own } of plan.products) {
    const scope = { name: product.name, description: product.description };
    write(`${home}/llms.txt`, generateLlmsTxt(llmsConfig, own, { scope }));
    write(`${home}/llms-full.txt`, generateLlmsFullTxt(llmsConfig, own, { scope }));
  }
  // llms-full.txt stays the whole site in one file.
  write('/llms.txt', generateLlmsTxt(llmsConfig, plan.listed, { products: plan.products.map((p) => p.product) }));
  write('/llms-full.txt', generateLlmsFullTxt(llmsConfig, docs));
}

/**
 * Which hub products get their own llms files (a `tab` project with pages,
 * served below the site's root, at its base path), and which pages the
 * site's llms.txt lists: its own, and those of a product without files.
 */
export function llmsPlan<D extends { product?: string }>(projects: HubProject[], docs: D[]) {
  const products: { product: LlmsProduct; home: string; docs: D[] }[] = [];
  const written = new Set<string>();
  for (const project of projects) {
    if (!project.productKey || project.placement.kind !== 'tab') continue;
    const own = docs.filter((d) => d.product === project.productKey);
    const home = (project.placement.basePath ?? project.homePath ?? '').replace(/\/+$/, '');
    if (own.length === 0 || !home.startsWith('/')) continue;
    products.push({ product: { name: project.name, llmsPath: `${home}/llms.txt`, description: project.description }, home, docs: own });
    written.add(project.productKey);
  }
  return { products, listed: docs.filter((d) => !d.product || !written.has(d.product)) };
}

function generateRobotsTxt(siteUrl?: string): string {
  const lines = ['User-agent: *', 'Allow: /'];
  if (siteUrl) {
    const base = siteUrl.replace(/\/$/, '');
    lines.push(`Sitemap: ${base}/sitemap.xml`);
  }
  return lines.join('\n') + '\n';
}

/**
 * React's renderToString puts resource hints (`<link rel="preload">` for an
 * image such as the logo) at the start of the markup. Left inside the root
 * element they are nodes the browser render does not have, so hydration fails
 * and React redraws the whole page; in the head they do their job.
 */
export function hoistPreloads(html: string): { body: string; preloads: string[] } {
  const preloads: string[] = [];
  let body = html;
  for (let m = /^<link\s[^>]*>/.exec(body); m; m = /^<link\s[^>]*>/.exec(body)) {
    preloads.push(m[0]);
    body = body.slice(m[0].length);
  }
  return { body, preloads };
}

/** An address no route matches, rendered as the site's 404.html. */
const NOT_FOUND_RENDER_PATH = '/__clearify-not-found__';

function injectSSR(template: string, opts: {
  html: string;
  title: string;
  description: string;
  url: string;
  siteName: string;
  siteUrl?: string;
  customCss?: string;
  headTags?: string[];
  /** The not-found page: no canonical address, kept out of search engines. */
  notFound?: boolean;
}): string {
  const siteBase = opts.siteUrl?.replace(/\/$/, '') ?? '';
  const canonical = siteBase ? `${siteBase}${opts.url}` : opts.url;
  const pageTags = opts.notFound
    ? ['<meta name="robots" content="noindex" />']
    : [
        `<link rel="canonical" href="${canonical}" />`,
        `<meta property="og:url" content="${canonical}" />`,
      ];
  const escapedTitle = escapeHtml(opts.title);
  const escapedDesc = escapeHtml(opts.description);
  const escapedSiteName = escapeHtml(opts.siteName);

  const headTags = [
    `<title>${escapedTitle}</title>`,
    `<meta name="description" content="${escapedDesc}" />`,
    ...pageTags,
    `<meta property="og:title" content="${escapedTitle}" />`,
    `<meta property="og:description" content="${escapedDesc}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="${escapedSiteName}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapedTitle}" />`,
    `<meta name="twitter:description" content="${escapedDesc}" />`,
    `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: opts.title,
      description: opts.description,
      url: canonical,
    })}</script>`,
    ...(opts.customCss ? [`<link rel="stylesheet" href="${escapeHtml(opts.customCss)}" />`] : []),
    ...(opts.headTags ?? []),
  ].join('\n    ');

  const { body, preloads } = hoistPreloads(opts.html);
  return template
    .replace('<title>Documentation</title>', '')
    .replace('<!--clearify-head-->', [headTags, ...preloads].join('\n    '))
    .replace('<!--clearify-outlet-->', body)
    .replace('<div id="root">', '<div id="root" data-clearify-ssr="true">');
}

function getSharedPlugins(userRoot: string, options?: {
  config?: ClearifyConfig;
  mermaidSvgs?: Record<string, { lightSvg: string; darkSvg: string }>;
  mermaidStrategy?: 'client' | 'build';
  internal?: boolean;
}) {
  const plugins: any[] = [
    tailwindcss(),
    ...clearifyPlugin({
      root: userRoot,
      config: options?.config,
      mermaidSvgs: options?.mermaidSvgs,
      mermaidStrategy: options?.mermaidStrategy,
      internal: options?.internal,
    }),
    { enforce: 'pre' as const, ...mdx({
      providerImportSource: '@mdx-js/react',
      remarkPlugins: [remarkMermaidToComponent, remarkRelativeLinks, remarkHtmlAnchors, remarkGfm, remarkFrontmatter, [remarkMdxFrontmatter, { name: 'frontmatter' }]],
      rehypePlugins: [
        rehypeHeadingIds,
        [rehypeShiki, {
          themes: { light: 'github-light', dark: 'github-dark' },
          defaultColor: false,
        }],
      ],
    }) },
    react({ include: /\.(jsx|tsx|md|mdx)$/ }),
  ];

  // When building with strategy 'build', stub out the mermaid library so
  // Vite doesn't bundle the ~2.1MB of dead code from <Mermaid>'s dynamic import.
  if (options?.mermaidStrategy === 'build') {
    plugins.push({
      name: 'clearify-stub-mermaid',
      enforce: 'pre' as const,
      resolveId(id: string) {
        if (id === 'mermaid') return '\0stub:mermaid';
      },
      load(id: string) {
        if (id === '\0stub:mermaid') {
          return 'export default { initialize() {}, render() { return { svg: "" }; } };';
        }
      },
    });
  }

  return plugins;
}

export interface BuildOptions {
  /**
   * The internal build: draft sections included, written to `internal.outDir`,
   * every page marked noindex, robots.txt disallowing everything, no sitemap,
   * and no llms files unless `internal.llmsTxt`. Serve it behind a sign-in.
   */
  internal?: boolean;
}

export async function buildSite(options: BuildOptions = {}) {
  const internal = options.internal === true;
  const userRoot = process.cwd();
  const root = resolveClientPath();
  const userConfig = await loadUserConfig(userRoot);
  // Hub tabs are cloned once here and the result handed to both Vite builds,
  // so their pages are pre-rendered and listed in the sitemap and llms files.
  // A required hub source that cannot be used throws here and fails the build.
  const config = await scanHubProjects(resolveConfig(userConfig, userRoot), userRoot);
  const outDir = resolve(userRoot, internal ? (config.internal?.outDir ?? './docs-dist-internal') : config.outDir);
  const ssrOutDir = resolve(outDir, '.ssr');
  // Canonical links of the internal site never point at the public site.
  const siteUrl = internal ? config.internal?.siteUrl : config.siteUrl;

  // Resolve sections; drafts only in the internal build
  const allSections = await resolveSections(config, userRoot);
  const productionSections = internal ? allSections : allSections.filter((s) => !s.draft);

  if (internal) {
    const problem = internalOutDirProblem({
      userRoot,
      publicOutDir: resolve(userRoot, config.outDir),
      internalOutDir: outDir,
      sourceDirs: allSections.map((s) => s.docsDir),
    });
    if (problem) throw new Error(`clearify build --internal: ${problem} (internal.outDir: ${config.internal?.outDir}, outDir: ${config.outDir}).`);
    console.log('\n  INTERNAL BUILD: draft sections are included. Serve ' +
      `${config.internal?.outDir ?? './docs-dist-internal'} only behind a sign-in; Clearify adds none.\n`);
  }

  const rootFiles = resolveRootFiles(config, userRoot);

  // Build SectionData[] for production sections
  const sectionDataList: SectionData[] = productionSections.map((section) =>
    buildSectionData(section, rootFiles, config.navigation)
  );

  // Merge all routes for pre-rendering
  const allRoutes: RouteEntry[] = sectionDataList.flatMap((sd) => sd.routes);

  // One catch-all route per API reference (the site's own and each hub
  // project's); only its base path is pre-rendered. A missing or invalid spec
  // fails the Vite build below.
  const apiSpecs = resolveApiSpecs(config, userRoot);
  for (const apiSpec of apiSpecs) {
    allRoutes.push({
      path: `${apiSpec.basePath}/*`,
      filePath: '',
      frontmatter: { title: apiSpec.label },
      sectionId: apiSpec.id,
    });
  }

  const mermaidStrategy = config.mermaid?.strategy ?? 'client';
  let mermaidSvgs: Record<string, { lightSvg: string; darkSvg: string }> | undefined;

  // --- Mermaid pre-rendering step (strategy: 'build') ---
  if (mermaidStrategy === 'build') {
    console.log('Building documentation site...\n');
    console.log('  Step 0: Pre-rendering Mermaid diagrams...');

    const { MermaidRenderer } = await import('../core/mermaid-renderer.js');
    const cacheDir = resolve(userRoot, 'node_modules/.cache/clearify-mermaid');
    const renderer = new MermaidRenderer({ cacheDir });

    try {
      await renderer.launch();

      // Scan all route files for mermaid code blocks
      const definitions = new Map<string, string>();
      const mermaidRegex = /```mermaid\s*\n([\s\S]*?)```/g;

      for (const route of allRoutes) {
        if (!route.filePath.endsWith('.md') && !route.filePath.endsWith('.mdx')) continue;
        if (!existsSync(route.filePath)) continue;
        const content = readFileSync(route.filePath, 'utf-8');
        let match;
        while ((match = mermaidRegex.exec(content)) !== null) {
          const def = match[1].trim();
          const hash = mermaidContentHash(def);
          definitions.set(hash, def);
        }
      }

      if (definitions.size > 0) {
        const rendered = await renderer.renderBatch(definitions);

        // Build SVG data for virtual module and remark plugin
        mermaidSvgs = {};
        const svgMap = new Map<string, { lightSvg: string; darkSvg: string }>();
        for (const [hash, data] of rendered) {
          mermaidSvgs[hash] = data;
          svgMap.set(hash, data);
        }

        // Populate remark plugin cache
        setPreRenderedMermaidSvgs(svgMap);

        console.log(`  Pre-rendered ${rendered.size} Mermaid diagrams`);
      } else {
        console.log('  No Mermaid diagrams found.');
      }
    } finally {
      await renderer.close();
    }
  } else {
    console.log('Building documentation site...\n');
  }

  // --- Step 1: Client Build ---
  console.log('  Step 1: Client build...');

  const sharedPluginOptions = {
    config,
    mermaidSvgs,
    mermaidStrategy: mermaidStrategy as 'client' | 'build',
  };

  const { alias: dedupeAlias, dedupe } = dedupeResolve();

  const clientConfig: InlineConfig = {
    root,
    plugins: getSharedPlugins(userRoot, { ...sharedPluginOptions, internal }),
    resolve: {
      alias: { '@clearify': resolve(root, '..'), ...dedupeAlias },
      dedupe,
    },
    build: {
      outDir,
      emptyOutDir: true,
    },
  };

  const clientOutput = await viteBuild(clientConfig);
  const emitted = emittedFiles(clientOutput, root);
  console.log('  Client build complete.');

  // --- Step 2: SSR Build ---
  console.log('  Step 2: SSR build...');

  const ssrConfig: InlineConfig = {
    root,
    plugins: getSharedPlugins(userRoot, { ...sharedPluginOptions, internal }),
    resolve: {
      alias: { '@clearify': resolve(root, '..') },
      dedupe,
    },
    ssr: {
      // Bundle all deps into the SSR output so pre-rendering works in any
      // host project, even if it doesn't have react/react-router installed.
      // The SSR bundle is temporary and deleted after pre-rendering.
      noExternal: true,
    },
    build: {
      outDir: ssrOutDir,
      ssr: resolveClientPath('entry-server.tsx'),
      emptyOutDir: true,
    },
  };

  await viteBuild(ssrConfig);
  console.log('  SSR build complete.');

  // The SSR bundle holds every page's content; it is removed whatever happens.
  try {
    // --- Step 3: Pre-render ---
    console.log('  Step 3: Pre-rendering pages...');

    const template = readFileSync(resolve(outDir, 'index.html'), 'utf-8');
    const ssrModule = await import(resolve(ssrOutDir, 'entry-server.js'));
    const { render } = ssrModule;

    // Copy custom CSS to output directory if configured
    let resolvedCustomCssHref: string | undefined;
    if (config.customCss) {
      const cssSource = resolve(userRoot, config.customCss);
      if (existsSync(cssSource)) {
        const cssFilename = basename(cssSource);
        copyFileSync(cssSource, resolve(outDir, cssFilename));
        resolvedCustomCssHref = '/' + cssFilename;
      }
    }

    // The internal build adds noindex and drops any head tag of the site's own
    // that would point at an address (a canonical link, og:url, a robots tag).
    const internalHeadTags = [
      '<meta name="robots" content="noindex, nofollow" />',
      ...(config.headTags ?? []).filter((t) => !/rel=["']?canonical|og:url|name=["']?robots/i.test(t)),
    ];
    if (internal && internalHeadTags.length - 1 < (config.headTags ?? []).length) {
      console.warn('  headTags: canonical, og:url and robots tags are left out of the internal build.');
    }

    for (const route of allRoutes) {
      // For catch-all routes (e.g., /api/*), only pre-render the base path.
      // The custom OpenAPI renderer handles client-side routing for individual endpoints.
      const renderPath = route.path.endsWith('/*')
        ? route.path.slice(0, -2)
        : route.path;

      try {
        const { html, head } = await render(renderPath);
        const page = injectSSR(template, {
          html,
          title: head.title,
          description: head.description,
          url: renderPath,
          siteName: head.siteName,
          siteUrl,
          customCss: resolvedCustomCssHref,
          headTags: internal ? internalHeadTags : config.headTags,
        });

        if (renderPath === '/') {
          writeFileSync(resolve(outDir, 'index.html'), page);
        } else {
          const dir = resolve(outDir, renderPath.replace(/^\//, ''));
          mkdirSync(dir, { recursive: true });
          writeFileSync(resolve(dir, 'index.html'), page);
        }

        console.log(`    Pre-rendered: ${renderPath}`);
      } catch (err) {
        console.warn(`    Failed to pre-render ${renderPath}:`, err instanceof Error ? err.message : err);
      }
    }

    // --- Step 3a: 404.html ---
    // Static hosts (Cloudflare Pages, Netlify, GitHub Pages) answer an
    // unknown address with 404.html and status 404. Without one, Cloudflare
    // Pages serves the home page with status 200 for every address.
    try {
      const { html, head } = await render(NOT_FOUND_RENDER_PATH);
      const page = injectSSR(template, {
        html,
        title: `Page not found | ${head.siteName}`,
        description: 'This page could not be found.',
        url: '/404.html',
        siteName: head.siteName,
        siteUrl,
        customCss: resolvedCustomCssHref,
        headTags: internal ? internalHeadTags : config.headTags,
        notFound: true,
      });
      writeFileSync(resolve(outDir, '404.html'), page);
      console.log('    Pre-rendered: 404.html');
    } catch (err) {
      throw new Error(`Could not pre-render 404.html: ${err instanceof Error ? err.message : err}`);
    }

    // --- Step 3b: Redirects for retired paths ---
    const redirectCount = writeRedirects(outDir, config.redirects ?? []);
    if (redirectCount > 0) console.log(`  Wrote ${redirectCount} redirect(s) to _redirects`);

    // --- Step 4: Generate robots.txt ---
    writeFileSync(
      resolve(outDir, 'robots.txt'),
      internal ? 'User-agent: *\nDisallow: /\n' : generateRobotsTxt(config.siteUrl),
    );
    console.log('  Generated robots.txt');

    // --- Step 5: Generate sitemap.xml (never for the internal build) ---
    if (!internal) {
      // Only include routes from sections where sitemap is true
      const sitemapSections = new Set(
        productionSections.filter((s) => s.sitemap).map((s) => s.id)
      );
      // Include the API references in the sitemap
      for (const apiSpec of apiSpecs) sitemapSections.add(apiSpec.id);
      const sitemapRoutes = allRoutes
        .filter((r) => !r.sectionId || sitemapSections.has(r.sectionId))
        .map((r) => ({ ...r, path: r.path.endsWith('/*') ? r.path.slice(0, -2) : r.path }));
      const sitemap = generateSitemap(sitemapRoutes, config.siteUrl);
      writeFileSync(resolve(outDir, 'sitemap.xml'), sitemap);
      console.log('  Generated sitemap.xml');
    }

    // --- Step 6: Markdown copies of the pages, llms.txt + llms-full.txt ---
    // The internal build writes them only when asked: they are the easiest
    // files to copy whole, and they list every page.
    const writeLlms = internal ? config.internal?.llmsTxt === true : config.generateLlmsTxt !== false;
    if (writeLlms) writeMarkdownForAgents({ config, siteUrl, outDir, sections: sectionDataList, emitted });
  } finally {
    // --- Step 7: Cleanup SSR build ---
    rmSync(ssrOutDir, { recursive: true, force: true });
  }
  console.log('  Cleaned up SSR build artifacts.');

  // Cleanup mermaid remark cache
  if (mermaidStrategy === 'build') {
    clearPreRenderedMermaidSvgs();
  }

  console.log(`\nBuild complete! Output in ${relative(userRoot, outDir) || '.'}/\n`);
}
