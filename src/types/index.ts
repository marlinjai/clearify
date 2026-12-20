export interface RemoteGitSource {
  repo: string;
  ref?: string;
  path?: string;
  sparse?: boolean;
}

export interface SectionConfig {
  label: string;
  docsDir: string;
  basePath?: string;
  draft?: boolean;
  sitemap?: boolean;
  exclude?: string[];
  git?: RemoteGitSource;
  /** Set by the build for a hub tab's section: its project's product key. */
  product?: string;
}

export interface ResolvedSection {
  id: string;
  label: string;
  docsDir: string;
  basePath: string;
  draft: boolean;
  sitemap: boolean;
  exclude: string[];
  /** The hub project this section came from; undefined for the site's own. */
  product?: string;
}

export interface SectionNavigation {
  id: string;
  label: string;
  basePath: string;
  navigation: NavigationItem[];
  /** The hub project it belongs to; undefined for the site's own sections. */
  product?: string;
  /** An API reference is shown inside its product's sidebar, not as a section. */
  kind?: 'docs' | 'api';
}

export interface ClearifyConfig {
  name: string;
  docsDir: string;
  outDir: string;
  port: number;
  siteUrl?: string;
  sections?: SectionConfig[];
  theme: {
    /**
     * Accent colour (hex, for example "#52FFA5"). Links, the active section,
     * gradients and highlights follow it in light and dark mode; text on a
     * primary fill switches to a dark ink when white would be hard to read.
     * Without it the built-in indigo palette is used.
     */
    primaryColor?: string;
    mode: 'light' | 'dark' | 'auto';
  };
  logo?: {
    light?: string;
    dark?: string;
  };
  /**
   * The browser tab icon: a path relative to the project root (shipped with
   * the build) or a URL. Defaults to the logo (`logo.dark`, else `logo.light`).
   */
  favicon?: string;
  navigation?: NavigationItem[] | null;
  exclude?: string[];
  mermaid?: {
    strategy?: 'client' | 'build';
  };
  openapi?: {
    spec: string;
    basePath?: string;
    generatePages?: boolean;
  };
  links?: {
    github?: string;
    [key: string]: string | undefined;
  };
  hub?: HubConfig;
  hubProject?: HubProjectPartial;
  customCss?: string;
  headTags?: string[];
  includeReadme?: boolean;
  /**
   * Publish the repository's root `CHANGELOG.md` as `/changelog`.
   * Default `false`: only the declared sections are published. A root
   * changelog is often an internal engineering log; opt in only when it is
   * written for readers of the site.
   */
  includeChangelog?: boolean;
  /**
   * Publish the repository's root `ROADMAP.md` as `/roadmap`.
   * Default `false`: only the declared sections are published. A root
   * roadmap is usually an internal planning document; opt in only when it is
   * written for readers of the site.
   */
  includeRoadmap?: boolean;
  /**
   * When true (default), `clearify build` writes `llms.txt` and
   * `llms-full.txt` into the output directory for AI agents and crawlers.
   * Requires `siteUrl` to be set. Set to `false` to skip generation.
   */
  generateLlmsTxt?: boolean;
  /**
   * "Was this page helpful?" at the end of every page, off unless an
   * endpoint is set. Each answer is sent as a JSON `POST` to `endpoint`:
   * `{ page, title, helpful, comment? }`.
   */
  feedback?: {
    /** An `https://` address, or a path on this site (`/api/feedback`). */
    endpoint: string;
  };
  /**
   * Redirects written to `<outDir>/_redirects` at build time (Cloudflare Pages
   * and Netlify read this file). Use them for pages you remove or rename: a
   * static host can keep serving a removed file for days (Cloudflare Pages
   * keeps it up to a week per data centre, see
   * https://developers.cloudflare.com/pages/configuration/serving-pages/#asset-retention),
   * so the old path must point somewhere. The host uses the first rule that
   * matches; a rule hidden by an earlier splat fails the build. Default status 301.
   */
  redirects?: RedirectRule[];
  /**
   * Options for `clearify build --internal`, the build that includes draft
   * sections (internal docs, plans). Its output must be served behind a
   * sign-in; Clearify itself adds none.
   */
  internal?: InternalBuildConfig;
  /**
   * Set by the hub scan: the API references of hub projects, with absolute
   * spec paths. Not a user option, and never sent to the browser.
   */
  hubApiSpecs?: ResolvedApiSpec[];
}

export interface InternalBuildConfig {
  /** Output folder of the internal build. Default `./docs-dist-internal`; must differ from `outDir`. */
  outDir?: string;
  /** Production address of the internal site, for canonical links. Never the public `siteUrl`. */
  siteUrl?: string;
  /** Write `llms.txt` and `llms-full.txt` into the internal build. Default `false`. */
  llmsTxt?: boolean;
}

export interface RedirectRule {
  /** A path on this site, starting with "/". A trailing `*` matches the rest. */
  from: string;
  /** A path on this site (`:splat` inserts what `*` matched) or an http(s) URL. */
  to: string;
  status?: 301 | 302 | 303 | 307 | 308;
}

export interface NavigationItem {
  label: string;
  path?: string;
  icon?: string;
  badge?: string;
  badgeColor?: string;
  children?: NavigationItem[];
}

/**
 * Document type vocabulary. Source of truth:
 * knowledge-base/standards/document-lifecycle.md (the single contract both
 * the Session Dashboard and Clearify read). Keep this union in sync with the
 * "Type" table in that standard. `category` (the legacy field) and its values
 * (`internal`, `research`, `decision`) were reconciled away in favor of `type`.
 */
export type DocType =
  | 'readme'
  | 'documentation'
  | 'plan'
  | 'roadmap'
  | 'changelog'
  | 'handover';

/**
 * Document status vocabulary. Source of truth:
 * knowledge-base/standards/document-lifecycle.md.
 *
 * For `type: plan` this tracks the workflow lifecycle (all six values).
 * For `type: documentation` only `draft` is meaningful (omitted = published).
 * Status is optional on every type and a missing status is never filtered.
 */
export type DocStatus =
  | 'draft'
  | 'decided'
  | 'in-progress'
  | 'completed'
  | 'archived'
  | 'rejected';

export interface PageFrontmatter {
  title?: string;
  description?: string;
  icon?: string;
  order?: number;
  summary?: string;
  /** See {@link DocType}. Inferred from path when omitted. */
  type?: DocType;
  tags?: string[];
  projects?: string[];
  /** See {@link DocStatus}. Missing status is treated as unset (not filtered). */
  status?: DocStatus;
  date?: string;
}

export interface RouteEntry {
  path: string;
  filePath: string;
  frontmatter: PageFrontmatter;
  sectionId?: string;
  componentPath?: string;
  redirectTo?: string;
}

/**
 * Where a hub project's content comes from.
 *
 * `none`: no content pulled, card links out only.
 * `git`: sparse-clone a repo subdirectory.
 * `url`: reserved for future remote-docs fetch, not implemented.
 * `inline`: reserved for future inline markdown, not implemented.
 */
export type HubProjectSource =
  | { kind: 'none' }
  | {
      kind: 'git';
      repo: string;
      /** branch, tag, or SHA. Default: 'main' */
      ref?: string;
      /** subdirectory to sparse-checkout. Default: 'docs/public' */
      path?: string;
      /** defaults to true when path is set */
      sparse?: boolean;
    }
  | { kind: 'url'; url: string }
  | { kind: 'inline'; markdown: string };

/**
 * How a hub project shows up in the hub UI.
 *
 * `card`: grid entry that links to an external href.
 * `tab`: full tab in the hub nav, rendering the cloned sections.
 * `nested`: folded into an existing hub section as a subfolder.
 */
export type HubProjectPlacement =
  | { kind: 'card'; href: string }
  | {
      kind: 'tab';
      sections?: 'all' | 'public' | string[];
      /**
       * URL prefix the hub gives this project, for example "/storage". A single
       * pulled section is served at it; with several, each section's own base
       * path is appended to it ("/storage" plus "/internal"). Without it the
       * path comes from the project's own section base path or its label, so
       * renaming the hub entry would move its URLs.
       */
      basePath?: string;
    }
  | { kind: 'nested'; into: string; docsPath?: string; group?: string };

export interface HubProject {
  /**
   * Set by `hub.scan`: the folder an image `icon` path is relative to (the
   * scanned project's own). Used at build time and removed before the
   * config reaches the browser.
   */
  iconRoot?: string;
  /**
   * Set by the build for a tab that was pulled: the address its pages start
   * at, which the project card on the hub home links to.
   */
  homePath?: string;
  /** Set by the build with `homePath`: the key its sections and API reference carry. */
  productKey?: string;
  name: string;
  description: string;
  repo?: string;
  status?: 'active' | 'beta' | 'planned' | 'deprecated';
  icon?: string;
  tags?: string[];
  group?: string;
  hubUrl?: string;
  hubName?: string;
  source: HubProjectSource;
  placement: HubProjectPlacement;
  /**
   * A `git` source that fails to clone, or whose docs folder is missing or has
   * no pages, fails the build. Default `true`. Set `false` to build without the
   * project instead (a warning is printed).
   */
  required?: boolean;
  /**
   * An OpenAPI spec shipped in the project's cloned docs folder, rendered as
   * an API reference. Only for `tab` placements.
   */
  openapi?: HubProjectOpenAPI;
}

export interface HubProjectOpenAPI {
  /** JSON spec path, relative to the cloned docs folder (`source.path`). */
  spec: string;
  /** Where the reference is served. Default: the tab's base path plus `/api`. */
  basePath?: string;
}

/** One API reference the site renders: the site's own `openapi` or a hub project's. */
export interface ResolvedApiSpec {
  /** Section id of the reference's navigation (`api` for the site's own spec). */
  id: string;
  label: string;
  /** Absolute path of the JSON spec. */
  specPath: string;
  basePath: string;
  /** Who declared it, for error messages: `openapi.spec` or `hub project "<name>"`. */
  owner: string;
  /** The hub project it belongs to; undefined for the site's own spec. */
  product?: string;
}

/**
 * The subset of HubProject fields a sub-project can declare about itself in
 * `clearify.config.ts`. The hub scanner composes this with the sub-project's
 * `siteUrl` and assigns `source` + `placement` on its own side.
 */
export interface HubProjectPartial {
  description: string;
  repo?: string;
  status?: 'active' | 'beta' | 'planned' | 'deprecated';
  icon?: string;
  tags?: string[];
  group?: string;
  /** URL of the parent hub site, used by the Sidebar back-link. */
  hubUrl?: string;
  /** Display name for the Sidebar back-link. Default: 'Hub'. */
  hubName?: string;
}

export interface HubConfig {
  projects: HubProject[];
  /**
   * Order of the project groups in `<ProjectGrid>`. Groups listed come first,
   * in this order; the others follow in the order they first appear.
   */
  groups?: string[];
  scan?: string;
  cacheDir?: string;
}

/** Tier 1+2 fields that can live in clearify.data.json for visual editing. */
export interface ClearifyDataConfig {
  name?: string;
  siteUrl?: string;
  theme?: {
    primaryColor?: string;
    mode?: 'light' | 'dark' | 'auto';
  };
  logo?: {
    light?: string;
    dark?: string;
  };
  /**
   * The browser tab icon: a path relative to the project root (shipped with
   * the build) or a URL. Defaults to the logo (`logo.dark`, else `logo.light`).
   */
  favicon?: string;
  links?: {
    github?: string;
    [key: string]: string | undefined;
  };
  sections?: SectionConfig[];
  hub?: HubConfig;
}

export function defineConfig(config: Partial<ClearifyConfig>): Partial<ClearifyConfig> {
  return config;
}
