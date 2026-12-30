<!-- aos:generated sha256=a910b9ba838115f7835639682e97fb14dbcdbe1b8b449d190f6808212497e924: this file is written by the Agentic OS (os.lumitra.co), do not edit it by hand. Use `aos roadmap` or os.lumitra.co. -->
# Clearify Roadmap

> Last updated: 2026-04-19, v1.19.0

## v0.2.0 — Done

- [x] Markdown + MDX rendering with Shiki syntax highlighting <!-- aos:LUM-818 -->
- [x] Auto-generated navigation from folder structure <!-- aos:LUM-819 -->
- [x] `clearify.config.ts` for overrides (nav, branding, colors, logo) <!-- aos:LUM-820 -->
- [x] Frontmatter support (`title`, `description`, `order`, `icon`) <!-- aos:LUM-821 -->
- [x] Dev server with hot reload (`clearify dev`) <!-- aos:LUM-822 -->
- [x] Static export (`clearify build`) <!-- aos:LUM-823 -->
- [x] Scaffolding command (`clearify init` — includes CHANGELOG.md) <!-- aos:LUM-824 -->
- [x] Client-side full-text search (custom scored search: title/description/content) <!-- aos:LUM-825 -->
- [x] Responsive default theme with light/dark mode <!-- aos:LUM-826 -->
- [x] Code blocks with copy button + CodeGroup language tabs <!-- aos:LUM-827 -->
- [x] Built-in MDX components: Callout, CodeGroup, Steps, Card, Tabs <!-- aos:LUM-828 -->
- [x] On-this-page TOC sidebar <!-- aos:LUM-829 -->
- [x] Mermaid diagram support (client-side, theme-aware) <!-- aos:LUM-830 -->
- [x] Exclude patterns for navigation filtering <!-- aos:LUM-831 -->
- [x] Configurable port (default 4747) <!-- aos:LUM-832 -->
- [x] CHANGELOG.md auto-detection → `/changelog` page <!-- aos:LUM-833 -->
- [x] README.md auto-inclusion as docs landing page (`includeReadme: true`) <!-- aos:LUM-834 -->
- [x] Claude Code hook for automatic changelog + docs updates <!-- aos:LUM-835 -->

## v1.0 — Production Ready

The gap between v0.2 and v1.0 is **SEO and polish**. Everything below is needed before recommending Clearify for public-facing docs.

### SSG (Static Site Generation) — Critical
- [x] Pre-render HTML per route (`/getting-started/index.html`, etc.) <!-- aos:LUM-836 -->
- [x] Proper `<head>` with title, description, canonical URL per page <!-- aos:LUM-837 -->
- [x] Open Graph + Twitter Card meta tags <!-- aos:LUM-838 -->
- [x] Auto-generated `robots.txt` <!-- aos:LUM-839 -->
- [x] Structured data (JSON-LD for articles) <!-- aos:LUM-840 -->

### Performance
- [x] Build-time Mermaid SVG rendering (`mermaid.strategy: 'build'`) — eliminates ~2.1MB client JS <!-- aos:LUM-841 -->
- [x] Dev server hybrid warm-up with incremental re-rendering <!-- aos:LUM-842 -->

### Navigation Polish
- [x] Active page highlighting in sidebar (color + border indicator) <!-- aos:LUM-843 -->
- [x] Scroll active sidebar item into view on page load <!-- aos:LUM-844 -->
- [x] Breadcrumbs component <!-- aos:LUM-845 -->
- [x] Icon support in sidebar navigation (frontmatter `icon` field rendered as emoji) <!-- aos:LUM-846 -->
- [x] Logo rendering in header (light/dark variants with theme-aware swap) <!-- aos:LUM-847 -->

### Additional Components (Mintlify parity)
- [x] Accordion / AccordionGroup — expandable sections <!-- aos:LUM-848 -->
- [x] Badge — inline status labels <!-- aos:LUM-849 -->
- [x] Tooltip — hover information <!-- aos:LUM-850 -->
- [x] Columns — side-by-side layout (2-4 columns) <!-- aos:LUM-851 -->
- [x] Frame — styled image/content borders <!-- aos:LUM-852 -->

### Developer Experience
- [x] Broken link detection (`clearify check`) <!-- aos:LUM-853 -->
- [x] Custom CSS injection (config `customCss` path) <!-- aos:LUM-854 -->
- [x] Custom `<head>` tags (config `headTags`) <!-- aos:LUM-855 -->
- [x] 404 page improvements (suggest similar pages via Levenshtein matching) <!-- aos:LUM-856 -->

## v1.5 — API Documentation

### OpenAPI Integration (Phase 1 — Done)
- [x] `<OpenAPI>` MDX component (Scalar-based, lazy-loaded) <!-- aos:LUM-857 -->
- [x] `openapi.spec` config option with Zod validation <!-- aos:LUM-858 -->
- [x] Theme token integration (Clearify CSS variables → Scalar) <!-- aos:LUM-859 -->
- [x] Dark/light mode sync via `forceDarkModeState` <!-- aos:LUM-860 -->
- [x] `virtual:clearify/openapi-spec` virtual module for build-time spec loading <!-- aos:LUM-861 -->
- [x] Dev server hot reload on spec file changes <!-- aos:LUM-862 -->

### OpenAPI Phase 2 — Done
- [x] Auto-generated API pages from spec (catch-all route with Scalar pathRouting) <!-- aos:LUM-863 -->
- [x] Sidebar auto-population from OpenAPI tags (with HTTP method badges) <!-- aos:LUM-864 -->
- [x] Search index integration for API endpoints <!-- aos:LUM-865 -->
- [x] NestJS preset (`clearify openapi:generate` CLI command) <!-- aos:LUM-866 -->

## v1.6 — Custom OpenAPI Renderer (Phase 1 — Read-Only)

Replaced `@scalar/api-reference-react` with a fully custom-built renderer using Clearify's design system.

### Custom Renderer — Done
- [x] `ApiHeader` — spec title, version badge, server URL, auth scheme summary <!-- aos:LUM-867 -->
- [x] `TagGroup` — collapsible endpoint groups per OpenAPI tag <!-- aos:LUM-868 -->
- [x] `OperationCard` — two-column layout (docs + code examples), responsive collapse <!-- aos:LUM-869 -->
- [x] `ParameterTable` — grouped parameter display with required badges <!-- aos:LUM-870 -->
- [x] `SchemaViewer` — recursive collapsible JSON Schema tree with `oneOf`/`anyOf` tabs <!-- aos:LUM-871 -->
- [x] `CodeExamples` — tabbed curl/JS/Python snippets with copy-to-clipboard <!-- aos:LUM-872 -->
- [x] `ResponseList` — color-coded status codes with expandable response schemas <!-- aos:LUM-873 -->
- [x] `MethodBadge` — HTTP method pills matching sidebar badge colors <!-- aos:LUM-874 -->
- [x] Built-in snippet generation (no external dependency) <!-- aos:LUM-875 -->
- [x] `$ref` dereferencing at build time via `@scalar/openapi-parser` <!-- aos:LUM-876 -->
- [x] Removed `@scalar/api-reference-react` and all Scalar CSS (~340 lines custom CSS + ~120 lines resets) <!-- aos:LUM-877 -->

## v1.8 — Hub Mode & DX

### Hub Mode — Done
- [x] `HubProject` type and `HubConfig` with `projects` array <!-- aos:LUM-878 -->
- [x] `virtual:clearify/hub` virtual module serving hub data to client <!-- aos:LUM-879 -->
- [x] `ProjectGrid` component — responsive grid layout (3 → 2 → 1 columns) <!-- aos:LUM-880 -->
- [x] `ProjectCard` component — name, description, status badge, tags, repo link <!-- aos:LUM-881 -->
- [x] `StatusBadge` component — color-coded status pills (active/beta/planned/deprecated) <!-- aos:LUM-882 -->
- [x] Hub auto-scan (`hub.scan`) — glob child `clearify.config.ts` files to build project grid <!-- aos:LUM-883 -->
- [x] `hubProject` config option — child projects declare hub metadata in their own config <!-- aos:LUM-884 -->
- [x] Manual `hub.projects` entries override scanned ones by name <!-- aos:LUM-885 -->

### Developer Experience — Done
- [x] `clearify init` scaffolds `.claude/rules/clearify-docs.md` for AI-assisted doc sync <!-- aos:LUM-886 -->
- [x] `--no-claude-rules` flag to skip rules file creation <!-- aos:LUM-887 -->
- [x] Rules content adapts to `--no-internal` flag <!-- aos:LUM-888 -->

## v1.9 — Nested Navigation & Hub Backlinks

### Navigation Improvements — Done
- [x] Multi-level nested sidebar navigation (subdirectories produce proper nested collapsible groups) <!-- aos:LUM-889 -->
- [x] Index page `title` and `icon` used for group labels (instead of folder name title-casing) <!-- aos:LUM-890 -->
- [x] Index-only directories rendered as leaf links (not dropped) <!-- aos:LUM-891 -->

### Hub Backlinks — Done
- [x] `hubProject.hubUrl` and `hubProject.hubName` config options <!-- aos:LUM-892 -->
- [x] Sidebar backlink rendering (`← Hub Name`) at top of sidebar when configured <!-- aos:LUM-893 -->
- [x] Hub project grouping via `hubProject.group` <!-- aos:LUM-894 -->

## v1.10 — Remote Sections & Hub Embed

### Remote Git Sections — Done
- [x] `RemoteGitSource` type — `repo`, `ref`, `path`, `sparse` fields <!-- aos:LUM-895 -->
- [x] `SectionConfig.git` — pull docs from other git repos at build time <!-- aos:LUM-896 -->
- [x] `core/remote` module — `--depth 1` clone, sparse checkout, stale-cache fallback <!-- aos:LUM-897 -->
- [x] Caching in `node_modules/.cache/clearify-remote/{repo-slug}--{ref}/` <!-- aos:LUM-898 -->
- [x] `resolveSections()` made async to support remote resolution <!-- aos:LUM-899 -->

### Hub Embed Mode — Done
- [x] `HubProject.mode: 'embed'` — clone remote project, read its Clearify config, inject sections <!-- aos:LUM-900 -->
- [x] `HubProject.embedSections` filter — `'all'`, `'public'`, or specific labels <!-- aos:LUM-901 -->
- [x] `HubConfig.cacheDir` — override cache location <!-- aos:LUM-902 -->

## v1.11: Auto-Render ROADMAP

### ROADMAP Integration: Done
- [x] Auto-detect `ROADMAP.md` at project root and render at `/roadmap` <!-- aos:LUM-903 -->
- [x] Roadmap entry added to `clearify init` rules template <!-- aos:LUM-904 -->
- [x] Bundle all deps in SSR build for pre-rendering (fixes nested-dep resolution at build time) <!-- aos:LUM-905 -->

## v1.12: Admin Panel & Visual Config Editing

### Admin Panel: Done
- [x] Admin panel for visual config editing (Phases 1-3 of `2026-03-09-visual-config-editing-design.md`) <!-- aos:LUM-906 -->
- [x] Split config into machine-writable data layer (JSON) and code layer (TS) <!-- aos:LUM-907 -->
- [x] Manage hub projects, sections, and settings without hand-editing `clearify.config.ts` <!-- aos:LUM-908 -->

## v1.13: README Auto-Inclusion

### includeReadme: Done
- [x] `includeReadme` config option, auto-includes `README.md` as the docs landing page <!-- aos:LUM-909 -->
- [x] Reverted manual version bump, semantic-release owns versioning end-to-end <!-- aos:LUM-910 -->

## v1.14: Hub Provisioning Simplification

### Hub Register: Done
- [x] `clearify hub-register` simplified, removed in-CLI secret encryption, delegated to Terraform <!-- aos:LUM-911 -->
- [x] `hub-model.md` doc page explaining embed, dispatch, and `init --hub` <!-- aos:LUM-912 -->
- [x] Infra hub registration wiring (Terraform owns `HUB_DISPATCH_TOKEN` lifecycle) <!-- aos:LUM-913 -->
- [x] Harden docs-trigger curl, correct `cacheDir` default in docs (v1.14.2) <!-- aos:LUM-914 -->
- [x] Guard `NotFound` against redirect routes with no frontmatter (v1.14.1) <!-- aos:LUM-915 -->

## v1.15+ : Hub Provisioning CLI (Phase B)

### Hub Provisioning: Shipped
- [x] `--hub-token <pat>` flag (use a PAT directly instead of OAuth device flow) <!-- aos:LUM-916 -->
- [x] `--secret-mode {prompt,auto,manual,skip}` flag to pick the provisioning path <!-- aos:LUM-917 -->
- [x] `--secret-pat <pat>` flag for non-interactive `auto` mode <!-- aos:LUM-918 -->
- [x] `--rotate-secret` flag to overwrite existing `HUB_DISPATCH_TOKEN` <!-- aos:LUM-919 -->
- [x] libsodium sealed-box encryption for the GitHub Secrets API (dynamic import) <!-- aos:LUM-920 -->
- [x] Interactive prompt menu and hidden-password input via `@inquirer/password` <!-- aos:LUM-921 -->
- [x] Graceful degradation when `CLEARIFY_GITHUB_CLIENT_ID` is unset (no silent exit) <!-- aos:LUM-922 -->
- [x] Docs: `hub-model.md` Path 2 marked shipped, real flag names documented <!-- aos:LUM-923 -->

## v2.0 — Try It Out & Auth (OpenAPI Phase 2-3)

### API Playground
- [ ] `TryItPanel` inside `OperationCard` — toggled by "Try It" button See [plan](docs/plans/2026-03-08-openapi-auth-ui-design.md). (2026-11-08) <!-- aos:LUM-924 -->
- [ ] Auto-generated forms from operation parameter + request body schemas (2026-11-08) <!-- aos:LUM-925 -->
- [ ] Configurable proxy URL (`openapi.proxyUrl` config option) (2026-11-08) <!-- aos:LUM-926 -->
- [ ] Response display with status code, headers, syntax-highlighted body (2026-11-08) <!-- aos:LUM-927 -->

### Auth Management
- [ ] `AuthManager` — persistent panel reading `components.securitySchemes` (2026-11-08) <!-- aos:LUM-928 -->
- [ ] Bearer token input, API key input, OAuth2 flow (2026-11-08) <!-- aos:LUM-929 -->
- [ ] Auth state injected into Try It requests and code examples (2026-11-08) <!-- aos:LUM-930 -->
- [ ] Server selector dropdown (from `spec.servers[]`) (2026-11-08) <!-- aos:LUM-931 -->

## v2.1 — Power Features

### API Documentation (Advanced)
- [x] SDK code example generation (cURL, Python, JS) — built into v1.6 custom renderer <!-- aos:LUM-932 -->
- [x] Request/response schema display with nested types — built into v1.6 SchemaViewer <!-- aos:LUM-933 -->

### Content Management
- [x] Multi-section support — pill-based section switcher (Guides / Internal / etc.) <!-- aos:LUM-934 -->
- [x] Unified `docs/public/` + `docs/internal/` folder structure <!-- aos:LUM-935 -->
- [x] Draft sections excluded from production builds <!-- aos:LUM-936 -->
- [x] `clearify init --no-internal` flag <!-- aos:LUM-937 -->
- [ ] Versioned docs — version switcher, separate content per version See [plan](docs/plans/2026-03-08-versioned-docs-architecture.md). (2026-11-08) <!-- aos:LUM-938 -->
- [ ] Reusable snippets — define once, `<Snippet file="path" />` anywhere (2026-11-08) <!-- aos:LUM-939 -->
- [ ] Conditional content — show/hide based on context (version, audience) (2026-11-08) <!-- aos:LUM-940 -->
- [ ] Dropdown menus in header navigation (2026-11-08) <!-- aos:LUM-941 -->
- [x] 2026-12-30: move this app's interface icons to Lucide (lucide-react) at the size and stroke of the icon rule in @marlinjai/suite-theme-core (decided by Marlin 2026-12-30: one icon set across the suite); no hand-drawn icons except the logo (2026-12-30) <!-- aos:LUM-1719 -->

### Search & Discovery
- [x] Keyboard navigation in search results (arrow keys + Enter) <!-- aos:LUM-942 -->
- [x] Section-scoped search result badges <!-- aos:LUM-943 -->
- [ ] Search analytics — track what users search for (2026-11-08) <!-- aos:LUM-944 -->
- [x] `llms.txt` auto-generation for AI discoverability <!-- aos:LUM-945 -->

### Analytics
- [ ] Page view tracking (pluggable: Plausible, Umami, PostHog) (2026-11-08) <!-- aos:LUM-946 -->
- [x] Page feedback widget: "Was this page helpful?" with Yes, No and an optional comment, posted as JSON to feedback.endpoint, off by default (2026-12-21) <!-- aos:LUM-947 -->
- [ ] Popular pages dashboard (2026-11-08) <!-- aos:LUM-948 -->

## v2.5 — In-Place Editing

> See [2026-03-03-in-place-editing-plan.md](../plans/2026-03-03-in-place-editing-plan.md) for full architecture

### Phase 1: Local Dev Editing (quick win)
- [ ] `POST /__clearify/save` endpoint on dev server — writes to `.md` file, Vite HMR reloads See [plan](docs/plans/2026-03-03-in-place-editing-plan.md). (2026-11-08) <!-- aos:LUM-949 -->
- [ ] Editor overlay component (CodeMirror split pane: source + live preview) (2026-11-08) <!-- aos:LUM-950 -->
- [ ] Floating "Edit" button on each page in dev mode (2026-11-08) <!-- aos:LUM-951 -->
- [ ] `editing.dev` config option (2026-11-08) <!-- aos:LUM-952 -->

### Phase 2: Git-Backed Production Editing
- [ ] GitHub OAuth flow for authentication (2026-11-08) <!-- aos:LUM-953 -->
- [ ] Save-to-GitHub via Contents API (browser → GitHub directly, no Clearify backend) (2026-11-08) <!-- aos:LUM-954 -->
- [ ] `editing.provider: 'github'` config with repo, branch, mode (direct commit or PR) (2026-11-08) <!-- aos:LUM-955 -->
- [ ] Remote section awareness — edits to embedded docs target the source repo (2026-11-08) <!-- aos:LUM-956 -->
- [ ] "Saved — rebuilding..." UI with commit link (2026-11-08) <!-- aos:LUM-957 -->
- [ ] Works with every deployment target (static site unchanged) (2026-11-08) <!-- aos:LUM-958 -->

### Phase 3: Instant Preview Layer (premium, only if demand warrants)
- [ ] Worker middleware (`@marlinjai/clearify-edge`) in front of static assets See [plan](docs/plans/2026-03-08-edge-preview-layer-design.md). (2026-11-08) <!-- aos:LUM-959 -->
- [ ] Save drafts to Cloudflare KV (~5ms) for instant visibility (2026-11-08) <!-- aos:LUM-960 -->
- [ ] Async git commit + rebuild in background (2026-11-08) <!-- aos:LUM-961 -->
- [ ] KV cleanup after successful rebuild (TTL-based) (2026-11-08) <!-- aos:LUM-962 -->
- [ ] Server-side markdown rendering at the edge (2026-11-08) <!-- aos:LUM-963 -->
- [ ] Conflict resolution for concurrent edits (2026-11-08) <!-- aos:LUM-964 -->

**Why Phase 3 is different:** It transforms Clearify from a build tool into a runtime platform. The deployed site is no longer purely static — a Worker serves dynamic content from KV while git catches up. Only build this when instant editing becomes a real user demand.

## v3.0 — AI-Native & Ecosystem

### AI Features
- [ ] AI chat over docs — RAG-powered Q&A widget See [plan](docs/plans/2026-03-08-ai-integration-design.md). (2026-11-08) <!-- aos:LUM-965 -->
- [ ] AI-generated summaries per page (2026-11-08) <!-- aos:LUM-966 -->
- [ ] MCP server — expose docs to AI agents (2026-11-08) <!-- aos:LUM-967 -->
- [x] Markdown for LLMs: a Markdown copy of every page at <route>.md (linked as View as Markdown), llms.txt linking the copies, and llms.txt plus llms-full.txt per hub product (static files, no endpoint needed) (2026-12-20) <!-- aos:LUM-968 -->

### i18n
- [ ] Multi-language support with language switcher (2026-11-08) <!-- aos:LUM-969 -->
- [ ] Per-language navigation and content (2026-11-08) <!-- aos:LUM-970 -->
- [ ] RTL layout support (Arabic, Hebrew) (2026-11-08) <!-- aos:LUM-971 -->

### Ecosystem
- [ ] Plugin system (extend build pipeline, add custom transforms) See [plan](docs/plans/2026-03-08-plugin-system-design.md). (2026-11-08) <!-- aos:LUM-972 -->
- [ ] Community themes (swap default theme) (2026-11-08) <!-- aos:LUM-973 -->
- [ ] Monorepo support (multiple doc sites from one repo) (2026-11-08) <!-- aos:LUM-974 -->
- [ ] Migration tools (import from Mintlify, Docusaurus, GitBook) (2026-11-08) <!-- aos:LUM-975 -->

## Deferred — linked plans, not yet scheduled

- [x] Public and internal docs kept apart by construction: leak check on the built output (deny list from Infisical), redirects option, internal docs surface, curated public changelogs; four decisions pending with Marlin. See [plan](docs/plans/2026-12-13-public-and-internal-docs.md). (2026-12-15) <!-- aos:LUM-976 -->
- [ ] Decide the disposition of branch `wip/hub-paths-reports-2026-04-18` (still present on
  origin): it preserves 4 hub-model report files from 2026-04-18 that were accidentally bundled
  into the vocabulary pull request and stripped back out. Keep as-is, turn into a proper pull
  request, or drop the branch. Marlin's call. (2026-11-08) <!-- aos:LUM-977 -->

- [ ] Bring the Clearify Pages deployments under Terraform (Cloudflare Pages project + domain + DNS + HUB_DISPATCH_TOKEN + API tokens via Infisical), the last piece of Marlin's stack not in the infra repo. See [plan](docs/plans/2026-04-19-clearify-iac-alignment.md). (2026-11-08) <!-- aos:LUM-978 -->
- [ ] Visual diagram editor: an interactive ReactFlow-based diagram/whiteboard editor with dev-server write-back to source markdown. See [plan](docs/plans/2026-03-01-visual-diagram-editor-plan.md). (2026-11-08) <!-- aos:LUM-979 -->
- [x] Emit a real 404.html (styled, with search and a link home) so unknown addresses answer 404 instead of the home page (2026-12-15) <!-- aos:LUM-1657 -->
- [x] Header fits narrow screens: below about 640 px search collapses to an icon that opens the search dialog and the site name truncates; no horizontal overflow at 390 px (2026-12-15) <!-- aos:LUM-1658 -->
- [x] Large API references stay light: their repeated rows are styled from the stylesheet (mail reference 6.1 MB to 2.4 MB, 69 KB compressed); splitting into smaller pages was decided against, since it would break every shared operation link (2026-12-20) <!-- aos:LUM-1659 -->
- [x] Relative Markdown links resolve against the source file, not the page address: rewrite ./x, x.md, README.md and index.md links at build time against the section base path and the hub prefix, and cover them in the link checker (2026-12-20) <!-- aos:LUM-1660 -->
- [x] Project icons as SVG files: hub project icon and hubProject.icon accept a path to an SVG, copied into the build like the logo and shown at about 20 px in the text colour (2026-12-15) <!-- aos:LUM-1661 -->
- [x] Theme toggle only when the mode can change: hide it when theme.mode is light or dark (2026-12-15) <!-- aos:LUM-1662 -->
- [x] Favicon from the logo by default (logo.dark, else logo.light), with a favicon option, instead of an emoji (2026-12-15) <!-- aos:LUM-1663 -->
- [x] API reference publishes its spec: copy the OpenAPI file to <basePath>/openapi.json and show a Download OpenAPI spec link on the reference page (2026-12-15) <!-- aos:LUM-1665 -->
- [x] API reference renders descriptions as Markdown (CommonMark, as OpenAPI defines), for operations, parameters and schemas, without raw HTML (2026-12-15) <!-- aos:LUM-1666 -->
- [ ] Mermaid build-time render loads mermaid@12 from cdn.jsdelivr.net at build time (src/core/mermaid-renderer.ts:30): builds need the network and the version floats outside the lockfile, and src/core/mermaid-renderer.test.ts failed once under load (2026-12-16). Load the installed mermaid package into the page instead (2026-12-16) <!-- aos:LUM-1687 -->

## Out of Scope

- Managed hosting — deploy anywhere, we don't host for you
- Paid features — Clearify is fully open source
- Real-time collaborative editing (Google Docs style) — one editor at a time
- Built-in user management / roles — rely on git provider permissions
