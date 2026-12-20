import { resolve, relative, basename, dirname, extname } from 'path';
import { readFileSync, existsSync } from 'fs';
import { readMatter } from './frontmatter.js';
import { globbySync } from 'globby';
import type { ClearifyConfig, NavigationItem, PageFrontmatter, RouteEntry, ResolvedSection, SectionNavigation, DocType } from '../types/index.js';
import { docRecords, type SearchRecord } from './search.js';

function toTitleCase(str: string): string {
  return str
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Infer the document `type` from its file path when frontmatter omits it.
 * Mirrors the path-inference rules in the shared contract:
 * knowledge-base/standards/document-lifecycle.md (the single source of truth).
 * Returns undefined when nothing matches, leaving `type` unset (never filtered).
 */
export function inferDocType(filePath: string): DocType | undefined {
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  const file = basename(normalized, extname(normalized));

  // Well-known filenames win first.
  if (file === 'readme') return 'readme';
  if (file === 'changelog' || file === 'changes') return 'changelog';
  if (file === 'roadmap') return 'roadmap';

  // Handovers: filename contains "handover" or lives in a /handovers/ dir.
  if (file.includes('handover') || /\/handovers(\/|$)/.test(normalized)) return 'handover';

  // Plans: pre-implementation docs live under these directories.
  if (/\/(plans|specs|superpowers|research|decisions)(\/|$)/.test(normalized)) return 'plan';

  // Everything else (docs/public/, docs/internal/, default fallback) is documentation.
  return 'documentation';
}

function fileToRoutePath(filePath: string, docsDir: string, basePath: string = '/'): string {
  const rel = relative(docsDir, filePath);
  const ext = extname(rel);
  const withoutExt = rel.slice(0, -ext.length);

  let routePath: string;
  if (withoutExt === 'index') routePath = '/';
  else if (withoutExt.endsWith('/index')) routePath = '/' + withoutExt.slice(0, -'/index'.length);
  else routePath = '/' + withoutExt;

  if (basePath === '/') return routePath;

  // Prefix with basePath
  const prefix = basePath.replace(/\/$/, '');
  return routePath === '/' ? prefix : prefix + routePath;
}

export interface DocFile {
  filePath: string;
  routePath: string;
  frontmatter: PageFrontmatter;
}

/**
 * Lists a section's pages. A page whose frontmatter is not valid YAML stops the
 * build with its file and line; `tolerant` (for `clearify check`, which reports
 * it as a problem on that page) reads such a page as having no frontmatter.
 */
export function scanDocs(docsDir: string, exclude: string[] = [], basePath: string = '/', tolerant = false): DocFile[] {
  const absDocsDir = resolve(docsDir);
  const files = globbySync('**/*.{md,mdx}', {
    cwd: absDocsDir,
    ignore: ['**/node_modules/**', '**/_*', '**/_*/**', ...exclude],
    absolute: true,
  });

  return files.map((filePath) => {
    const content = readFileSync(filePath, 'utf-8');
    let data: Record<string, any>;
    try {
      data = readMatter(content, filePath).data;
    } catch (error) {
      if (!tolerant) throw error;
      data = {};
    }
    const routePath = fileToRoutePath(filePath, absDocsDir, basePath);

    return {
      filePath,
      routePath,
      frontmatter: {
        title: data.title ?? toTitleCase(basename(filePath, extname(filePath))),
        description: data.description,
        icon: data.icon,
        order: data.order,
        summary: data.summary,
        // `type` per the shared contract; inferred from path when omitted.
        type: data.type ?? inferDocType(filePath),
        tags: data.tags,
        projects: data.projects,
        status: data.status,
        date: data.date,
      },
    };
  });
}

export function buildNavigation(docs: DocFile[], basePath: string = '/'): NavigationItem[] {
  // Normalize basePath for grouping: the "root dir" for this section
  const rootDir = basePath === '/' ? '/' : basePath.replace(/\/$/, '');

  // Build a map of index pages for directory label/icon lookup
  const indexPages = new Map<string, DocFile>();
  const nonIndexDocs: DocFile[] = [];

  for (const doc of docs) {
    // Skip the section root index page — it's the landing page, not a nav item
    if (doc.routePath === rootDir || doc.routePath === '/') continue;

    // Check if this is a directory index page (e.g., /projects/lumitra-infra)
    // These become the group's landing page and provide the group label/icon
    const parentDir = dirname(doc.routePath);
    const fileName = basename(doc.filePath, extname(doc.filePath));
    if (fileName === 'index') {
      indexPages.set(doc.routePath, doc);
    } else {
      nonIndexDocs.push(doc);
    }
  }

  // Group non-index files by their immediate parent directory
  const groups = new Map<string, DocFile[]>();
  for (const doc of nonIndexDocs) {
    const dir = dirname(doc.routePath);
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir)!.push(doc);
  }

  // Sort within each group
  for (const files of groups.values()) {
    files.sort((a, b) => {
      const orderA = a.frontmatter.order ?? 999;
      const orderB = b.frontmatter.order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.routePath.localeCompare(b.routePath);
    });
  }

  // Build a tree structure recursively
  function buildGroupChildren(parentDir: string): NavigationItem[] {
    const items: NavigationItem[] = [];

    // Add direct pages in this directory
    const directFiles = groups.get(parentDir) ?? [];
    for (const doc of directFiles) {
      const item: NavigationItem = { label: doc.frontmatter.title!, path: doc.routePath };
      if (doc.frontmatter.icon) item.icon = doc.frontmatter.icon;
      items.push(item);
    }

    // Find subdirectories that are direct children of this directory
    const childDirs = new Set<string>();
    for (const dir of groups.keys()) {
      if (dir !== parentDir && dirname(dir) === parentDir) {
        childDirs.add(dir);
      }
    }
    // Also check index pages for subdirectories that only have an index
    for (const indexPath of indexPages.keys()) {
      const dir = indexPath; // index route IS the directory path
      if (dirname(dir) === parentDir && !childDirs.has(dir)) {
        childDirs.add(dir);
      }
    }

    // Sort child directories, using index page order if available
    const sortedChildDirs = [...childDirs].sort((a, b) => {
      const indexA = indexPages.get(a);
      const indexB = indexPages.get(b);
      const orderA = indexA?.frontmatter.order ?? 999;
      const orderB = indexB?.frontmatter.order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.localeCompare(b);
    });

    for (const childDir of sortedChildDirs) {
      // Use index page title/icon if available, otherwise title-case the folder name
      const indexPage = indexPages.get(childDir);
      const label = indexPage?.frontmatter.title ?? toTitleCase(basename(childDir));
      const children = buildGroupChildren(childDir);

      if (children.length > 0) {
        // Directory with child pages → collapsible group
        const group: NavigationItem = { label, children };
        if (indexPage?.frontmatter.icon) group.icon = indexPage.frontmatter.icon;
        items.push(group);
      } else if (indexPage) {
        // Directory with only an index page → render as a leaf link
        const item: NavigationItem = { label, path: indexPage.routePath };
        if (indexPage.frontmatter.icon) item.icon = indexPage.frontmatter.icon;
        items.push(item);
      }
    }

    return items;
  }

  return buildGroupChildren(rootDir);
}

export function buildRoutes(docs: DocFile[], sectionId?: string): RouteEntry[] {
  return docs.map((doc) => ({
    path: doc.routePath,
    filePath: doc.filePath,
    frontmatter: doc.frontmatter,
    ...(sectionId ? { sectionId } : {}),
  }));
}

export interface SectionData {
  section: ResolvedSection;
  docs: DocFile[];
  navigation: SectionNavigation;
  routes: RouteEntry[];
  /** Search records of the section's pages, numbered per shard by the plugin. */
  searchRecords: Omit<SearchRecord, 'id'>[];
}

export interface RootFileOptions {
  changelogPath?: string;
  roadmapPath?: string;
  readmePath?: string;
}

/**
 * The root-level files (README.md, CHANGELOG.md, ROADMAP.md) a site publishes.
 * Each one is opt-in: nothing outside the declared sections is published
 * unless the config asks for it. Every caller (build, dev server, check)
 * resolves root files through here so they cannot drift apart.
 */
export function resolveRootFiles(
  config: Pick<ClearifyConfig, 'includeReadme' | 'includeChangelog' | 'includeRoadmap'>,
  userRoot: string,
): RootFileOptions {
  return {
    ...(config.includeChangelog ? { changelogPath: resolve(userRoot, 'CHANGELOG.md') } : {}),
    ...(config.includeRoadmap ? { roadmapPath: resolve(userRoot, 'ROADMAP.md') } : {}),
    ...(config.includeReadme ? { readmePath: resolve(userRoot, 'README.md') } : {}),
  };
}

/**
 * Extract the title from a README's first `# heading`.
 * Falls back to "Overview" if no heading is found.
 */
function extractReadmeTitle(content: string): string {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : 'Overview';
}

export function buildSectionData(
  section: ResolvedSection,
  rootFiles?: RootFileOptions,
  customNavigation?: NavigationItem[] | null,
): SectionData {
  const docs = scanDocs(section.docsDir, section.exclude, section.basePath);

  // Attach root-level files only to primary section (basePath = "/")
  if (section.basePath === '/') {
    // Include README.md as the landing/overview page when configured
    if (rootFiles?.readmePath && existsSync(rootFiles.readmePath)) {
      // Only add if there isn't already an index page at the section root
      const hasIndex = docs.some((d) => d.routePath === '/');
      if (!hasIndex) {
        const content = readFileSync(rootFiles.readmePath, 'utf-8');
        const { data } = readMatter(content, rootFiles.readmePath);
        const title = extractReadmeTitle(content);
        docs.unshift({
          filePath: rootFiles.readmePath,
          routePath: '/',
          frontmatter: {
            title: data.title ?? title,
            description: data.description ?? 'Project overview',
            order: -1,
          },
        });
      }
    }

    if (rootFiles?.changelogPath && existsSync(rootFiles.changelogPath)) {
      const content = readFileSync(rootFiles.changelogPath, 'utf-8');
      const { data } = readMatter(content, rootFiles.changelogPath);
      docs.push({
        filePath: rootFiles.changelogPath,
        routePath: '/changelog',
        frontmatter: {
          title: data.title ?? 'Changelog',
          description: data.description ?? 'Release history',
          order: 9999,
        },
      });
    }

    if (rootFiles?.roadmapPath && existsSync(rootFiles.roadmapPath)) {
      const content = readFileSync(rootFiles.roadmapPath, 'utf-8');
      const { data } = readMatter(content, rootFiles.roadmapPath);
      docs.push({
        filePath: rootFiles.roadmapPath,
        routePath: '/roadmap',
        frontmatter: {
          title: data.title ?? 'Roadmap',
          description: data.description ?? 'Planned and upcoming features',
          order: 9998,
        },
      });
    }
  }

  const nav = (section.basePath === '/' && customNavigation) ? customNavigation : buildNavigation(docs, section.basePath);

  const navigation: SectionNavigation = {
    id: section.id,
    label: section.label,
    basePath: section.basePath,
    navigation: nav,
    kind: 'docs',
    ...(section.product ? { product: section.product } : {}),
  };

  const routes = buildRoutes(docs, section.id);
  const searchRecords = docRecords(docs);

  return { section, docs, navigation, routes, searchRecords };
}
