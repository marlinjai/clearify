---
title: Configuration
description: How to configure Clearify
order: 4
summary: Configuration reference for Clearify, covering clearify.config.ts options for branding, navigation overrides, theming, and advanced features.
type: documentation
tags: [clearify, configuration, config, theming]
projects: [clearify]
---

# Configuration

Clearify needs little configuration: `clearify init` writes a `clearify.config.ts` you can extend. A site that is published sets `siteUrl` (see [SEO](#seo)):

```typescript
import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'My Project',
  theme: {
    primaryColor: '#8B5CF6',
    mode: 'auto',
  },
});
```

## Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `name` | `string` | the `package.json` name without its scope, else the folder name, title-cased (`example-shop` becomes "Example Shop") | Site name shown in header and footer |
| `docsDir` | `string` | `'./docs'` | Path to docs folder (used when no `sections` defined) |
| `outDir` | `string` | `'./docs-dist'` | Build output directory |
| `port` | `number` | `4747` | Dev server port |
| `siteUrl` | `string` | - | Production URL for canonical links, sitemap, and OG tags |
| `theme.primaryColor` | `string` (hex) | built-in indigo | Accent colour, for example `'#52FFA5'`. Links, the active section, gradients, highlights and focus rings follow it in light and dark mode. Text on a filled accent (buttons, the active section, step numbers) turns to a dark ink tinted with the colour when white would be hard to read. Only hex values are accepted (`#rgb` or `#rrggbb`). One colour serves both modes, so pick one that reads on a light and on a dark background. To set the variables yourself, target `html:root` and `html.dark` in your own CSS. Status colours (Active, Beta, Planned, Deprecated) and HTTP method badges keep their own colours. |
| `theme.mode` | `'light' \| 'dark' \| 'auto'` | `'auto'` | Color scheme. The header shows the light and dark switch only in `auto`; a site set to `light` or `dark` stays in that mode. The theme is set before the first paint: a fixed mode is written into the `<html>` element, and `auto` adds a small inline script at the top of `<head>` that applies the visitor's choice or the system setting (a Content Security Policy that forbids inline scripts adds `'sha256-l+5WRqNIjl2xdMut9GUtVhSRci9C4kMPndDSzjK8FP0='` to `script-src`; without it the page paints light until the site's script runs. The hash changes only when a release note says so). |
| `navigation` | `NavigationItem[]` | `null` | Override auto-generated sidebar navigation |
| `exclude` | `string[]` | `[]` | Glob patterns to exclude files from navigation and routing |
| `mermaid.strategy` | `'client' \| 'build'` | `'client'` | Mermaid rendering strategy (see below) |
| `links` | `Record<string, string>` | - | Links shown in header/footer (e.g. `{ github: 'https://...' }`) |
| `logo` | `{ light?: string; dark?: string }` | - | Logo images for light and dark mode, as paths relative to the project root (`./assets/logo.svg`). The build copies each file into the output as `/_clearify/logo-<hash>.<ext>`, and a relative path to a missing file, or a path outside the project root, fails the build. An `https:` or `data:` URL is used as it is; a path starting with `/` that is not a file in the project is left for your host to serve. |
| `favicon` | `string` | the logo | The browser tab icon: a path relative to the project root (copied into the build) or a URL. Without it the icon is `logo.dark`, else `logo.light`, else a built-in book icon. A path to a missing file fails the build. |
| `customCss` | `string` | - | Path to a custom CSS file to load after built-in styles |
| `headTags` | `string[]` | `[]` | Raw HTML strings injected into the `<head>` of every page (e.g. analytics scripts) |
| `openapi` | `{ spec, basePath?, generatePages? }` | - | OpenAPI spec (JSON) and options for the generated API reference, served at `basePath` (default `/api`) and listed as "API reference" at the end of the sidebar; on the reference itself that entry opens to its overview and tags. A spec that is missing or invalid fails the build. Local `$ref`s are inlined; a schema that contains itself (a filter whose children are filters) is shown once, and where it repeats the reference names it instead of expanding it again. Descriptions are rendered as Markdown (CommonMark with GitHub tables, as OpenAPI defines them); raw HTML in a description is left out and only `http`, `https`, `mailto` and relative link targets are kept. When `generatePages` is `false` no reference is generated and no spec is published. Otherwise the spec file is published unchanged at `<basePath>/openapi.json` and the reference links it as "Download OpenAPI spec", so publish only a spec you mean to make public (`clearify check --public` scans its content only when you pass `--deny-file`). Hub projects can add more references, see [An API reference per project](#an-api-reference-per-project). |
| `includeReadme` | `boolean` | `false` | Use the root `README.md` as the landing page when the primary section has no index page |
| `includeChangelog` | `boolean` | `false` | Publish the root `CHANGELOG.md` as `/changelog`. Off by default: only declared sections are published |
| `redirects` | `{ from, to, status? }[]` | `[]` | Written to `_redirects` in the output (Cloudflare Pages and Netlify read it). `from` is a path (`*` matches the rest), `to` a path (`:splat` inserts it) or an http(s) URL, `status` 301 (default), 302, 303, 307 or 308. See [Deployment](./deployment.md#removing-or-renaming-a-page). |
| `internal` | `{ outDir?, siteUrl?, llmsTxt? }` | `{ outDir: './docs-dist-internal', llmsTxt: false }` | Options for `clearify build --internal`, the build that includes draft sections. Serve it only behind a sign-in. See [Internal docs behind a sign-in](./internal-docs.md). |
| `includeRoadmap` | `boolean` | `false` | Publish the root `ROADMAP.md` as `/roadmap`. Off by default: only declared sections are published |
| `generateLlmsTxt` | `boolean` | `true` | Write a Markdown copy of every page (`<page address>.md`, linked as "View as Markdown"), `llms.txt` and `llms-full.txt` at build time, per product in a hub (see [Markdown copies and llms.txt](./llms-txt.md)). Requires `siteUrl` |
| `feedback` | `{ endpoint }` | off | "Was this page helpful?" at the end of every page, with Yes, No and an optional comment. Each answer is a JSON `POST` to `endpoint` (an `https://` address, a path on the site, or `http://localhost` for testing), see [Feedback](#feedback) |
| `hub` | `HubConfig` | - | Enable Hub Mode for multi-project dashboards (see [Hub Mode](#hub-mode)) |

## Mermaid Diagrams

By default, Mermaid diagrams render client-side using the full Mermaid JS library (~2.1MB). For production sites, you can switch to build-time rendering which pre-renders diagrams to SVGs via Puppeteer and eliminates all Mermaid JS from the client bundle:

```typescript
export default defineConfig({
  mermaid: {
    strategy: 'build',
  },
});
```

Requires Puppeteer as a dev dependency:

```bash
pnpm add puppeteer
```

| Strategy | Client JS | Dark/Light Toggle | Dev Server |
|----------|-----------|-------------------|------------|
| `'client'` (default) | ~2.1MB Mermaid JS | Re-renders on theme toggle | Instant start, diagrams load per-page |
| `'build'` | Zero Mermaid JS | CSS-based toggle (instant) | Starts with client-side, auto-swaps to static SVGs after background warm-up |

## Config File Split

For projects that need a machine-writable data layer (e.g. visual editors, CI pipelines), Clearify supports splitting configuration across two files:

- **`clearify.config.ts`** (code-level options): plugins, custom logic, navigation overrides, mermaid strategy
- **`clearify.data.json`** (data-level options): name, siteUrl, theme, logo, links, sections, hub

When both files exist, they are merged automatically. **JSON values win** for any field present in both files. This lets tooling safely write to `clearify.data.json` without touching the TypeScript config. A `clearify.data.json` that is not valid JSON, or holds a field of the wrong shape, fails the build with the file and the field named (before 2.8 it was ignored as a whole).

### Which fields go where

| `clearify.data.json` (data) | `clearify.config.ts` (code) |
|-----------------------------|-----------------------------|
| `name`, `siteUrl` | `docsDir`, `outDir`, `port` |
| `theme`, `logo`, `links` | `navigation`, `exclude` |
| `sections`, `hub` | `mermaid`, `openapi`, `customCss`, `headTags` |

### Example

**`clearify.data.json`:**

```json
{
  "$schema": "node_modules/@marlinjai/clearify/dist/config-schema.json",
  "name": "My Project",
  "siteUrl": "https://docs.example.com",
  "theme": {
    "primaryColor": "#8B5CF6",
    "mode": "auto"
  },
  "logo": {
    "light": "./assets/logo-light.svg",
    "dark": "./assets/logo-dark.svg"
  }
}
```

**`clearify.config.ts`:**

```typescript
import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  mermaid: { strategy: 'build' },
  customCss: './styles/custom.css',
  navigation: [
    { label: 'Getting Started', path: '/getting-started' },
  ],
});
```

The `$schema` field enables autocomplete and validation in VS Code. It has no effect at runtime.

## Sections

For multi-section docs (e.g. public + internal), use the `sections` array instead of `docsDir`:

```typescript
import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'My Project',
  sections: [
    { label: 'Docs', docsDir: './docs/public' },
    { label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true },
  ],
});
```

### Section options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `label` | `string` | - | Display name in the section switcher pill |
| `docsDir` | `string` | - | Path to this section's markdown files |
| `basePath` | `string` | `'/'` (first) or `'/<id>'` | URL prefix for this section's routes |
| `draft` | `boolean` | `false` | Draft sections are shown in dev but excluded from production builds |
| `sitemap` | `boolean` | `!draft` | Whether to include this section's routes in `sitemap.xml` |
| `exclude` | `string[]` | `[]` | Additional glob patterns to exclude (merged with top-level `exclude`) |
| `git` | `RemoteGitSource` | - | Clone a remote Git repo as the source for this section (see [Remote Sections](#remote-sections)) |

### Remote Sections

A section can pull its docs from a remote Git repository instead of a local directory. Add a `git` field to the section config:

```typescript
export default defineConfig({
  name: 'My Project',
  sections: [
    { label: 'Docs', docsDir: './docs/public' },
    {
      label: 'Design System',
      docsDir: './docs/design-system',
      git: {
        repo: 'https://github.com/example-org/design-system.git',
        ref: 'main',
        path: 'docs',
        sparse: true,
      },
    },
  ],
});
```

When `git` is present, Clearify clones the repository at build/dev time and uses the cloned content as the section's docs directory.

#### RemoteGitSource fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `repo` | `string` | - | Git repository URL (required) |
| `ref` | `string` | `'main'` | Branch, tag, or commit to check out |
| `path` | `string` | - | The folder to check out (enables sparse checkout) |
| `sparse` | `boolean` | `true` when `path` is set | `false` clones the whole repository even with a `path` |

## Heading anchors

Every heading gets an `id` at build time, so a link like `[Install](./setup.md#install-pnpm)` lands on the heading in the pre-rendered page too. The id follows GitHub's rule, the one you see when you link to a heading on GitHub: lower case, punctuation removed, spaces turned into `-` (`Choosing a tab's URL` becomes `choosing-a-tabs-url`). A heading that repeats on the same page gets `-1`, `-2` and so on. A heading with an explicit id keeps it, and no generated id ever takes it. A heading with no letter or digit (`???`) gets `section`.

## SEO

Set `siteUrl` to enable canonical URLs, Open Graph tags, and sitemap generation in production builds:

```typescript
export default defineConfig({
  name: 'My Project',
  siteUrl: 'https://docs.example.com',
});
```

The build generates:
- Per-page `<title>`, `<meta description>`, `<link rel="canonical">`
- Open Graph and Twitter Card meta tags
- JSON-LD structured data (Article schema)
- `sitemap.xml` (respects section `sitemap` option)
- `robots.txt` with sitemap reference

## Hub Mode

For onboarding and provisioning paths, see [Hub Model](./hub-model.md). This section is the config reference.

Hub Mode turns a Clearify site into a project dashboard: ideal for monorepos or multi-project portfolios. It renders a grid of project cards with status badges, descriptions, and links.

Each hub project has two fields (`source` and `placement`) that together control how it connects to the hub. See [Hub Model](./hub-model.md#two-axes-source-and-placement) for the full list of kinds and combinations.

| Common combo | `source.kind` | `placement.kind` | Creates a tab? |
|--------------|---------------|-------------------|----------------|
| External link card | `none` | `card` | No |
| First-party tab | `git` | `tab` | Yes |
| Nested under an existing section | `git` | `nested` | No |
| Card that links out (the `git` source is not cloned today) | `git` | `card` | No |

### Manual project list

List projects explicitly in `hub.projects`:

```typescript
export default defineConfig({
  name: 'Example Docs',
  hub: {
    projects: [
      {
        name: 'Example Storage',
        description: 'File storage & processing service',
        status: 'active',
        icon: '🧠',
        tags: ['cloudflare', 'r2'],
        source: { kind: 'none' },
        placement: { kind: 'card', href: 'https://storage.example.com' },
      },
      {
        name: 'Example Tables',
        description: 'Notion-like database component',
        status: 'beta',
        tags: ['react', 'component'],
        source: { kind: 'none' },
        placement: { kind: 'card', href: 'https://example-tables.example.com' },
      },
    ],
  },
});
```

### Auto-scan (`hub.scan`)

Instead of listing every project manually, point `hub.scan` at child config files. Each child declares a `hubProject` block and the hub assembles the grid automatically:

**Parent config (hub site):**

```typescript
export default defineConfig({
  name: 'Example Docs',
  hub: {
    scan: './projects/*/clearify.config.ts',
  },
});
```

**Child config (e.g. `projects/storage/clearify.config.ts`):**

```typescript
export default defineConfig({
  name: 'Example Storage',
  siteUrl: 'https://storage.example.com',
  hubProject: {
    description: 'File storage & processing service',
    status: 'active',
    icon: '🧠',
    tags: ['cloudflare', 'r2'],
  },
});
```

The scanner uses `name` from the child config and `siteUrl` as the card href, assigning `source: { kind: 'none' }` and `placement: { kind: 'card' }` automatically. Manual `hub.projects` entries override scanned ones by name.

### Hub config options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `hub.projects` | `HubProject[]` | `[]` | Manually listed projects |
| `hub.groups` | `string[]` | - | Order of the project groups in `<ProjectGrid>` and in the product switcher, for example `['Apps', 'Platform', 'Libraries and tools']`. Groups not listed follow in the order they first appear in `hub.projects`. |
| `hub.scan` | `string` | - | Glob pattern to find child `clearify.config.ts` files |
| `hub.cacheDir` | `string` | `'node_modules/.cache/clearify-remote'` | Directory for cloned remote repositories (any project with `source.kind: 'git'`). The environment variable `CLEARIFY_HUB_CACHE_DIR` overrides it for one run, for example to build with a fresh cache. |

### HubProject fields

Required on every entry: `name`, `description`, `source`, `placement`.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `name` | `string` | - | Project name (required in manual mode, auto-detected in scan mode) |
| `description` | `string` | - | Short project description |
| `source` | `HubProjectSource` | - | Where the content comes from (see below) |
| `placement` | `HubProjectPlacement` | - | How it shows up in the hub UI (see below) |
| `required` | `boolean` | `true` | For a `git` source with `tab` or `nested` placement: a source that cannot be cloned, or whose docs folder is missing or has no pages, fails the build. Set `false` to build without it (a warning is printed). See [Required sources](#required-sources). |
| `openapi` | `{ spec, basePath? }` | - | An OpenAPI spec in the project's docs folder, rendered as its API reference. `tab` placement with a `git` source only. See [An API reference per project](#an-api-reference-per-project). |
| `repo` | `string` | - | GitHub repository URL shown as a link on the card |
| `status` | `'active' \| 'beta' \| 'planned' \| 'deprecated'` | `'active'` | Project status badge |
| `icon` | `string` | - | An emoji, or a path to an image file relative to the hub root (`./assets/icons/shop.svg`) or a URL. A file is copied into the build like the logo and drawn at 20 pixels in the text colour, so a one-colour SVG follows light and dark mode. A missing file fails the build. In a scanned project's `hubProject.icon` the path is relative to that project. |
| `tags` | `string[]` | - | Category tags shown on the card |
| `group` | `string` | - | Group name for organizing projects in the hub grid and the product switcher |
| `hubUrl` (in `hubProject`, not here) | `string` | - | URL of the parent hub site (enables sidebar backlink; `module:` links in the project's own site resolve against it, see [Links and images](./getting-started.md#links-and-images)) |
| `hubName` (in `hubProject`, not here) | `string` | `'Hub'` | Display name for the hub backlink (e.g. `'Example Docs'`) |

#### `source` shape

| `kind` | Additional fields |
|--------|-------------------|
| `'none'` | (none) |
| `'git'` | `repo` (required), `ref` (default `'main'`), `path` (the folder to check out, usually `'docs/public'`; without it the whole repository is cloned), `sparse` (default `true` when `path` is set) |
| `'url'` | `url`. Reserved, not implemented; throws at build time. |
| `'inline'` | `markdown`. Reserved, not implemented; throws at build time. |

#### `placement` shape

| `kind` | Additional fields |
|--------|-------------------|
| `'card'` | `href` (required). Card click opens this URL. |
| `'tab'` | `sections?: 'all' \| 'public' \| string[]` (default `'public'`): which sections from the cloned config to import as tabs. `basePath?`: the URL prefix the hub gives the project, see [Choosing a tab's URL](#choosing-a-tabs-url). |
| `'nested'` | `into` (required, target section label), `docsPath?` (default: `source.path`, else `'docs'`; must lie inside `source.path`), `group?` (optional subfolder name). |

### Products

Every `tab` project that was built is a product of the hub:

- **The header's product switcher** names the product of the page you are on and opens a list of every product, grouped by `group` in the order of `hub.groups`, with the hub's own home first. Projects placed as `card` or `nested`, and a tab left out of the build (`required: false`), are not listed. Its links are part of each page's HTML, so search engines and link checks see them; opening the list needs the page's script, and Escape or a click elsewhere closes it. At 768 pixels and narrower the switcher moves to the top of the sidebar.
- **A product's sidebar holds only its own pages.** A project with several sections shows them as pills there, and the hub's own pages keep their sidebar.
- **Its API reference** (`openapi`) is the last sidebar entry, "API reference", below the product's pages. Guide pages show it as one link, and the reference itself opens it to its overview and tags, so a large API does not fill every guide's sidebar.

A site without built hub tabs (no hub, or only `card` and `nested` projects) has no switcher. Its sections stay pills, and its own `openapi` reference is the "API reference" entry, as above.

### Hub backlink

When a sub-project declares `hubProject.hubUrl`, a `← Hub Name` link appears at the top of the sidebar, letting users navigate back to the parent hub:

```typescript
export default defineConfig({
  name: 'Example Storage',
  hubProject: {
    description: 'File storage & processing service',
    hubUrl: 'https://docs.example.com',
    hubName: 'Example Docs',
  },
});
```

### `source: git` + `placement: tab`

Clones a remote project's repository and imports its Clearify sections as new tabs in the hub site. Useful when you want a unified docs site that aggregates content from multiple repos.

```typescript
export default defineConfig({
  name: 'Example Docs',
  hub: {
    projects: [
      {
        name: 'Example Storage',
        description: 'File storage & processing service',
        source: { kind: 'git', repo: 'https://github.com/example-org/storage.git' },
        placement: { kind: 'tab', sections: 'public' },
      },
    ],
  },
});
```

The `placement.sections` field controls which sections from the remote project are imported:

- `'public'` (default): import only non-draft sections
- `'all'`: import every section defined in the remote config
- `string[]`: import specific sections by label (e.g. `['Docs', 'API']`)

Each pulled project becomes a product (see [Products](#products)). Clearify reads the sections from the project's own `clearify.config.*`. A sparse clone holds only `source.path` and the root files `clearify.config.*`, `clearify.data.json` and `package.json`, so a config that imports any other file of its repository cannot load there: the build then prints a warning and uses `source.path` as the project's only section. Without `source.path` that config failure fails the build, because the project's draft sections could not be told apart from its public ones. A repository without a config file uses `source.path` (or `./docs` without one) as its only section, and the build log says so.

#### Required sources

A tab or nested project with a `git` source is required by default. The build fails, naming the project and the cause, when:

- the repository cannot be cloned (wrong URL or ref, a private repository without credentials);
- a section's docs folder is not in the clone (for example `source.path` points to a folder the repository does not have);
- a section of the project's own config lies outside `source.path` (its config says `docsDir: './docs'`, the hub clones `docs/public`): only `source.path` is ever published, so files beside it, such as plans in `docs/`, never reach the hub. A config that sets neither `docsDir` nor `sections` declares no folder, so the hub uses `source.path` for it;
- the docs folder is, or holds, a link to files outside `source.path` (with `sparse: false` those files are on disk, and a link would publish them);
- a docs folder has no `.md` or `.mdx` pages;
- `placement.sections` names a section the project does not have, or matches no section at all;
- its config cannot be loaded and `source.path` is not set (see above);
- a nested project's `into` names a section the hub does not have;
- a declared `openapi.spec` is missing, is not a valid JSON OpenAPI document, or a page of the project lies where the reference would be served.

The same rules apply to `clearify dev`. When a cached clone exists and only the update fails (offline, for example), the stale cache is used with a warning.

To build without a project that is allowed to be missing, set `required: false` on its entry: the build prints `Hub tab "<name>" left out (required: false): <cause>` and carries on.

```typescript
{
  name: 'Example Shop',
  description: 'Orders and carts',
  source: { kind: 'git', repo: 'https://github.com/example/shop.git', path: 'docs/public' },
  placement: { kind: 'tab' },
  required: false,
}
```

#### Choosing a tab's URL

Without `placement.basePath`, a tab's URL comes from the project's own section `basePath`, or from its section label as a slug. A section labelled `Documentation`, or a project without a usable config, takes the hub entry's `name` (`"Example Shop"` becomes `/example-shop`), so renaming the hub entry moves every URL of the project. Set `placement.basePath` to fix it on the hub side:

```typescript
placement: { kind: 'tab', basePath: '/shop' }
```

- A project with one imported section is served at the base path (`/shop`).
- With several sections, the base path is a prefix: the first imported section is served at `/shop`, every other one at `/shop` plus its own base path, or plus its label as a slug (`/shop/guides`).
- A base path starts with `/`, holds segments of letters, digits, `.`, `_` or `-`, and has no trailing `/`.
- Two sections or API references on the same base path fail the build, naming both owners.

#### An API reference per project

A hub project can ship an OpenAPI spec in its docs folder, so the reference is generated in the module's repository and published with its pages:

```typescript
{
  name: 'Example Shop',
  description: 'Orders and carts',
  source: { kind: 'git', repo: 'https://github.com/example/shop.git', path: 'docs/public' },
  placement: { kind: 'tab', basePath: '/shop' },
  openapi: { spec: 'openapi.json' },
}
```

- `spec` is relative to the cloned docs folder (`source.path`) and must stay inside it; a symbolic link to a file outside it is refused. Only JSON is read, and the spec is checked when the hub is scanned, so `required: false` also covers a broken spec.
- The reference is served at the tab's base path plus `/api` (`/shop/api`), or at `openapi.basePath`. Each reference is listed as "API reference" in its product's sidebar, has its operations in search, and is pre-rendered and listed in `sitemap.xml`.
- The spec file is published unchanged at the reference's base path plus `/openapi.json` (`/shop/api/openapi.json`), with a download link on the reference, and its descriptions are rendered as Markdown.
- A site can hold any number of references next to its own top-level `openapi`. Each loads only when it is read.
- A page of the project at the reference's base path or below it fails the build, since the reference would hide it.
- The project's own `openapi` option in its `clearify.config.*` is not used by the hub: declare the spec on the hub entry.

### `source: git` + `placement: nested`

Clones a remote project's docs and symlinks them into an existing section's navigation tree. No new tabs are created. Ideal for aggregating docs from many small projects into a single section.

```typescript
export default defineConfig({
  name: 'Example Docs',
  sections: [
    { label: 'Projects', docsDir: './docs/projects', basePath: '/projects' },
  ],
  hub: {
    projects: [
      {
        name: 'Example Storage',
        description: 'File storage & processing service',
        source: { kind: 'git', repo: 'https://github.com/example-org/storage.git' },
        placement: { kind: 'nested', into: 'Projects', docsPath: 'docs/public', group: 'Services' },
      },
      {
        name: 'Example Tables',
        description: 'Notion-like database component',
        source: { kind: 'git', repo: 'https://github.com/example-org/example-tables.git' },
        placement: { kind: 'nested', into: 'Projects', docsPath: 'docs', group: 'Components' },
      },
    ],
  },
});
```

Clearify creates a staging directory that overlays the injected docs onto the target section's `docsDir` via symlinks. The target section sees the injected files as if they were local, so navigation, search, and routing work normally.

### `source: git` + `placement: card`

The schema accepts it, but the build does not clone a card's repository today: the card links out to `href` and the `source` is not used.

```typescript
{
  name: 'Example Receipts',
  description: 'Receipt scanning and expense tracking',
  source: {
    kind: 'git',
    repo: 'https://github.com/example-org/receipts.git',
    ref: 'main',
    path: 'docs/public',
  },
  placement: { kind: 'card', href: 'https://receipts-docs.example.com' },
}
```

### Sidebar nesting

The sidebar automatically reflects your docs folder structure. Subdirectories create collapsible groups, and nested subdirectories create nested groups:

```
docs/public/
├── index.md                    → Landing page (not in sidebar)
├── getting-started.md          → Top-level link
└── projects/
    ├── index.md                → "Projects" group label (from frontmatter title)
    ├── my-app/
    │   ├── index.md            → "My App" leaf link (if no children)
    │   ├── quickstart.md       → Nested under "My App" group
    │   └── api.md              → Nested under "My App" group
    └── infrastructure/
        ├── index.md            → "Infrastructure" group (from frontmatter title/icon)
        └── service-a/
            ├── setup.md        → Nested under "Service A" inside "Infrastructure"
            └── api.md
```

Use frontmatter in `index.md` to control the group label, icon, and sort order:

```markdown
---
title: Infrastructure
icon: "🏗️"
order: 0
---
```

### Hub components

Hub Mode ships three components that render automatically from the `virtual:clearify/hub` module:

- **`ProjectGrid`**: responsive grid layout (3 columns, collapses to 2 then 1 on smaller screens)
- **`ProjectCard`**: card with name, description, status badge, tags, and optional GitHub link
- **`StatusBadge`**: color-coded status pill (`active` green, `beta` indigo, `planned` amber, `deprecated` red)

## Feedback

Set `feedback.endpoint` to ask readers at the end of every page whether it helped:

```typescript
export default defineConfig({
  feedback: { endpoint: 'https://feedback.example.com/docs' },
});
```

The page shows **Was this page helpful?** with **Yes** and **No**. An answer is sent at once, then the reader can add a comment. Each send is a `POST` with `Content-Type: application/json` and this body:

```json
{ "page": "/guide/setup", "title": "Set up", "helpful": false, "comment": "Step 3 fails on Windows." }
```

`comment` is only present when the reader wrote one (at most 2,000 characters). A comment arrives as a second record repeating the answer, and a reader who changes their answer sends it again, so count records without a comment, and the latest per reader if you need one answer per person.

The endpoint may be an `https://` address, a path on your own site, or `http://localhost` (or `127.0.0.1`) while you test; other `http://` addresses are refused when the config is read. The endpoint answers with any `2xx` status; anything else, or no connection, shows the reader "Could not send" with **Try again**. Nothing else is sent: no cookie and no identifier, though your endpoint sees the reader's address and browser as with any request.

An endpoint on another domain must allow the request with Cross-Origin Resource Sharing (CORS): answer the `OPTIONS` preflight with `Access-Control-Allow-Origin` set to your docs' origin, `Access-Control-Allow-Methods: POST` and `Access-Control-Allow-Headers: Content-Type`. A path on your own site (`/api/feedback`) needs none.

Without `feedback`, no question is shown and nothing is sent.
