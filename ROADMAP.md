# Clearify Roadmap

> Last updated: 2026-04-19, v1.19.0

## v0.2.0 — Done

- [x] Markdown + MDX rendering with Shiki syntax highlighting
- [x] Auto-generated navigation from folder structure
- [x] `clearify.config.ts` for overrides (nav, branding, colors, logo)
- [x] Frontmatter support (`title`, `description`, `order`, `icon`)
- [x] Dev server with hot reload (`clearify dev`)
- [x] Static export (`clearify build`)
- [x] Scaffolding command (`clearify init` — includes CHANGELOG.md)
- [x] Client-side full-text search (custom scored search: title/description/content)
- [x] Responsive default theme with light/dark mode
- [x] Code blocks with copy button + CodeGroup language tabs
- [x] Built-in MDX components: Callout, CodeGroup, Steps, Card, Tabs
- [x] On-this-page TOC sidebar
- [x] Mermaid diagram support (client-side, theme-aware)
- [x] Exclude patterns for navigation filtering
- [x] Configurable port (default 4747)
- [x] CHANGELOG.md auto-detection → `/changelog` page
- [x] README.md auto-inclusion as docs landing page (`includeReadme: true`)
- [x] Claude Code hook for automatic changelog + docs updates

## v1.0 — Production Ready

The gap between v0.2 and v1.0 is **SEO and polish**. Everything below is needed before recommending Clearify for public-facing docs.

### SSG (Static Site Generation) — Critical
- [x] Pre-render HTML per route (`/getting-started/index.html`, etc.)
- [x] Proper `<head>` with title, description, canonical URL per page
- [x] Open Graph + Twitter Card meta tags
- [x] Auto-generated `robots.txt`
- [x] Structured data (JSON-LD for articles)

### Performance
- [x] Build-time Mermaid SVG rendering (`mermaid.strategy: 'build'`) — eliminates ~2.1MB client JS
- [x] Dev server hybrid warm-up with incremental re-rendering

### Navigation Polish
- [x] Active page highlighting in sidebar (color + border indicator)
- [x] Scroll active sidebar item into view on page load
- [x] Breadcrumbs component
- [x] Icon support in sidebar navigation (frontmatter `icon` field rendered as emoji)
- [x] Logo rendering in header (light/dark variants with theme-aware swap)

### Additional Components (Mintlify parity)
- [x] Accordion / AccordionGroup — expandable sections
- [x] Badge — inline status labels
- [x] Tooltip — hover information
- [x] Columns — side-by-side layout (2-4 columns)
- [x] Frame — styled image/content borders

### Developer Experience
- [x] Broken link detection (`clearify check`)
- [x] Custom CSS injection (config `customCss` path)
- [x] Custom `<head>` tags (config `headTags`)
- [x] 404 page improvements (suggest similar pages via Levenshtein matching)

## v1.5 — API Documentation

### OpenAPI Integration (Phase 1 — Done)
- [x] `<OpenAPI>` MDX component (Scalar-based, lazy-loaded)
- [x] `openapi.spec` config option with Zod validation
- [x] Theme token integration (Clearify CSS variables → Scalar)
- [x] Dark/light mode sync via `forceDarkModeState`
- [x] `virtual:clearify/openapi-spec` virtual module for build-time spec loading
- [x] Dev server hot reload on spec file changes

### OpenAPI Phase 2 — Done
- [x] Auto-generated API pages from spec (catch-all route with Scalar pathRouting)
- [x] Sidebar auto-population from OpenAPI tags (with HTTP method badges)
- [x] Search index integration for API endpoints
- [x] NestJS preset (`clearify openapi:generate` CLI command)

## v1.6 — Custom OpenAPI Renderer (Phase 1 — Read-Only)

Replaced `@scalar/api-reference-react` with a fully custom-built renderer using Clearify's design system.

### Custom Renderer — Done
- [x] `ApiHeader` — spec title, version badge, server URL, auth scheme summary
- [x] `TagGroup` — collapsible endpoint groups per OpenAPI tag
- [x] `OperationCard` — two-column layout (docs + code examples), responsive collapse
- [x] `ParameterTable` — grouped parameter display with required badges
- [x] `SchemaViewer` — recursive collapsible JSON Schema tree with `oneOf`/`anyOf` tabs
- [x] `CodeExamples` — tabbed curl/JS/Python snippets with copy-to-clipboard
- [x] `ResponseList` — color-coded status codes with expandable response schemas
- [x] `MethodBadge` — HTTP method pills matching sidebar badge colors
- [x] Built-in snippet generation (no external dependency)
- [x] `$ref` dereferencing at build time via `@scalar/openapi-parser`
- [x] Removed `@scalar/api-reference-react` and all Scalar CSS (~340 lines custom CSS + ~120 lines resets)

## v1.8 — Hub Mode & DX

### Hub Mode — Done
- [x] `HubProject` type and `HubConfig` with `projects` array
- [x] `virtual:clearify/hub` virtual module serving hub data to client
- [x] `ProjectGrid` component — responsive grid layout (3 → 2 → 1 columns)
- [x] `ProjectCard` component — name, description, status badge, tags, repo link
- [x] `StatusBadge` component — color-coded status pills (active/beta/planned/deprecated)
- [x] Hub auto-scan (`hub.scan`) — glob child `clearify.config.ts` files to build project grid
- [x] `hubProject` config option — child projects declare hub metadata in their own config
- [x] Manual `hub.projects` entries override scanned ones by name

### Developer Experience — Done
- [x] `clearify init` scaffolds `.claude/rules/clearify-docs.md` for AI-assisted doc sync
- [x] `--no-claude-rules` flag to skip rules file creation
- [x] Rules content adapts to `--no-internal` flag

## v1.9 — Nested Navigation & Hub Backlinks

### Navigation Improvements — Done
- [x] Multi-level nested sidebar navigation (subdirectories produce proper nested collapsible groups)
- [x] Index page `title` and `icon` used for group labels (instead of folder name title-casing)
- [x] Index-only directories rendered as leaf links (not dropped)

### Hub Backlinks — Done
- [x] `hubProject.hubUrl` and `hubProject.hubName` config options
- [x] Sidebar backlink rendering (`← Hub Name`) at top of sidebar when configured
- [x] Hub project grouping via `hubProject.group`

## v1.10 — Remote Sections & Hub Embed

### Remote Git Sections — Done
- [x] `RemoteGitSource` type — `repo`, `ref`, `path`, `sparse` fields
- [x] `SectionConfig.git` — pull docs from other git repos at build time
- [x] `core/remote` module — `--depth 1` clone, sparse checkout, stale-cache fallback
- [x] Caching in `node_modules/.cache/clearify-remote/{repo-slug}--{ref}/`
- [x] `resolveSections()` made async to support remote resolution

### Hub Embed Mode — Done
- [x] `HubProject.mode: 'embed'` — clone remote project, read its Clearify config, inject sections
- [x] `HubProject.embedSections` filter — `'all'`, `'public'`, or specific labels
- [x] `HubConfig.cacheDir` — override cache location

## v1.11: Auto-Render ROADMAP

### ROADMAP Integration: Done
- [x] Auto-detect `ROADMAP.md` at project root and render at `/roadmap`
- [x] Roadmap entry added to `clearify init` rules template
- [x] Bundle all deps in SSR build for pre-rendering (fixes nested-dep resolution at build time)

## v1.12: Admin Panel & Visual Config Editing

### Admin Panel: Done
- [x] Admin panel for visual config editing (Phases 1-3 of `2026-03-09-visual-config-editing-design.md`)
- [x] Split config into machine-writable data layer (JSON) and code layer (TS)
- [x] Manage hub projects, sections, and settings without hand-editing `clearify.config.ts`

## v1.13: README Auto-Inclusion

### includeReadme: Done
- [x] `includeReadme` config option, auto-includes `README.md` as the docs landing page
- [x] Reverted manual version bump, semantic-release owns versioning end-to-end

## v1.14: Hub Provisioning Simplification

### Hub Register: Done
- [x] `clearify hub-register` simplified, removed in-CLI secret encryption, delegated to Terraform
- [x] `hub-model.md` doc page explaining embed, dispatch, and `init --hub`
- [x] Infra hub registration wiring (Terraform owns `HUB_DISPATCH_TOKEN` lifecycle)
- [x] Harden docs-trigger curl, correct `cacheDir` default in docs (v1.14.2)
- [x] Guard `NotFound` against redirect routes with no frontmatter (v1.14.1)

## v1.15+ : Hub Provisioning CLI (Phase B)

### Hub Provisioning: Shipped
- [x] `--hub-token <pat>` flag (use a PAT directly instead of OAuth device flow)
- [x] `--secret-mode {prompt,auto,manual,skip}` flag to pick the provisioning path
- [x] `--secret-pat <pat>` flag for non-interactive `auto` mode
- [x] `--rotate-secret` flag to overwrite existing `HUB_DISPATCH_TOKEN`
- [x] libsodium sealed-box encryption for the GitHub Secrets API (dynamic import)
- [x] Interactive prompt menu and hidden-password input via `@inquirer/password`
- [x] Graceful degradation when `CLEARIFY_GITHUB_CLIENT_ID` is unset (no silent exit)
- [x] Docs: `hub-model.md` Path 2 marked shipped, real flag names documented

## v2.0 — Try It Out & Auth (OpenAPI Phase 2-3)

### API Playground
- [ ] `TryItPanel` inside `OperationCard` — toggled by "Try It" button See [plan](docs/plans/2026-03-08-openapi-auth-ui-design.md). (2026-11-08)
- [ ] Auto-generated forms from operation parameter + request body schemas (2026-11-08)
- [ ] Configurable proxy URL (`openapi.proxyUrl` config option) (2026-11-08)
- [ ] Response display with status code, headers, syntax-highlighted body (2026-11-08)

### Auth Management
- [ ] `AuthManager` — persistent panel reading `components.securitySchemes` (2026-11-08)
- [ ] Bearer token input, API key input, OAuth2 flow (2026-11-08)
- [ ] Auth state injected into Try It requests and code examples (2026-11-08)
- [ ] Server selector dropdown (from `spec.servers[]`) (2026-11-08)

## v2.1 — Power Features

### API Documentation (Advanced)
- [x] SDK code example generation (cURL, Python, JS) — built into v1.6 custom renderer
- [x] Request/response schema display with nested types — built into v1.6 SchemaViewer

### Content Management
- [x] Multi-section support — pill-based section switcher (Guides / Internal / etc.)
- [x] Unified `docs/public/` + `docs/internal/` folder structure
- [x] Draft sections excluded from production builds
- [x] `clearify init --no-internal` flag
- [ ] Versioned docs — version switcher, separate content per version See [plan](docs/plans/2026-03-08-versioned-docs-architecture.md). (2026-11-08)
- [ ] Reusable snippets — define once, `<Snippet file="path" />` anywhere (2026-11-08)
- [ ] Conditional content — show/hide based on context (version, audience) (2026-11-08)
- [ ] Dropdown menus in header navigation (2026-11-08)

### Search & Discovery
- [x] Keyboard navigation in search results (arrow keys + Enter)
- [x] Section-scoped search result badges
- [ ] Search analytics — track what users search for (2026-11-08)
- [x] `llms.txt` auto-generation for AI discoverability

### Analytics
- [ ] Page view tracking (pluggable: Plausible, Umami, PostHog) (2026-11-08)
- [ ] Inline feedback widget (thumbs up/down per page) (2026-11-08)
- [ ] Popular pages dashboard (2026-11-08)

## v2.5 — In-Place Editing

> See [2026-03-03-in-place-editing-plan.md](../plans/2026-03-03-in-place-editing-plan.md) for full architecture

### Phase 1: Local Dev Editing (quick win)
- [ ] `POST /__clearify/save` endpoint on dev server — writes to `.md` file, Vite HMR reloads See [plan](docs/plans/2026-03-03-in-place-editing-plan.md). (2026-11-08)
- [ ] Editor overlay component (CodeMirror split pane: source + live preview) (2026-11-08)
- [ ] Floating "Edit" button on each page in dev mode (2026-11-08)
- [ ] `editing.dev` config option (2026-11-08)

### Phase 2: Git-Backed Production Editing
- [ ] GitHub OAuth flow for authentication (2026-11-08)
- [ ] Save-to-GitHub via Contents API (browser → GitHub directly, no Clearify backend) (2026-11-08)
- [ ] `editing.provider: 'github'` config with repo, branch, mode (direct commit or PR) (2026-11-08)
- [ ] Remote section awareness — edits to embedded docs target the source repo (2026-11-08)
- [ ] "Saved — rebuilding..." UI with commit link (2026-11-08)
- [ ] Works with every deployment target (static site unchanged) (2026-11-08)

### Phase 3: Instant Preview Layer (premium, only if demand warrants)
- [ ] Worker middleware (`@marlinjai/clearify-edge`) in front of static assets See [plan](docs/plans/2026-03-08-edge-preview-layer-design.md). (2026-11-08)
- [ ] Save drafts to Cloudflare KV (~5ms) for instant visibility (2026-11-08)
- [ ] Async git commit + rebuild in background (2026-11-08)
- [ ] KV cleanup after successful rebuild (TTL-based) (2026-11-08)
- [ ] Server-side markdown rendering at the edge (2026-11-08)
- [ ] Conflict resolution for concurrent edits (2026-11-08)

**Why Phase 3 is different:** It transforms Clearify from a build tool into a runtime platform. The deployed site is no longer purely static — a Worker serves dynamic content from KV while git catches up. Only build this when instant editing becomes a real user demand.

## v3.0 — AI-Native & Ecosystem

### AI Features
- [ ] AI chat over docs — RAG-powered Q&A widget See [plan](docs/plans/2026-03-08-ai-integration-design.md). (2026-11-08)
- [ ] AI-generated summaries per page (2026-11-08)
- [ ] MCP server — expose docs to AI agents (2026-11-08)
- [ ] Markdown export endpoint for LLM consumption (2026-11-08)

### i18n
- [ ] Multi-language support with language switcher (2026-11-08)
- [ ] Per-language navigation and content (2026-11-08)
- [ ] RTL layout support (Arabic, Hebrew) (2026-11-08)

### Ecosystem
- [ ] Plugin system (extend build pipeline, add custom transforms) See [plan](docs/plans/2026-03-08-plugin-system-design.md). (2026-11-08)
- [ ] Community themes (swap default theme) (2026-11-08)
- [ ] Monorepo support (multiple doc sites from one repo) (2026-11-08)
- [ ] Migration tools (import from Mintlify, Docusaurus, GitBook) (2026-11-08)

## Deferred — linked plans, not yet scheduled

- [ ] Public and internal docs kept apart by construction: leak check on the built output (deny list from Infisical), redirects option, internal docs surface, curated public changelogs; four decisions pending with Marlin. See [plan](docs/plans/2026-12-13-public-and-internal-docs.md). (2026-12-13)
- [ ] Decide the disposition of branch `wip/hub-paths-reports-2026-04-18` (still present on
  origin): it preserves 4 hub-model report files from 2026-04-18 that were accidentally bundled
  into the vocabulary pull request and stripped back out. Keep as-is, turn into a proper pull
  request, or drop the branch. Marlin's call. (2026-11-08)

- [ ] Bring the Clearify Pages deployments under Terraform (Cloudflare Pages project + domain + DNS + HUB_DISPATCH_TOKEN + API tokens via Infisical), the last piece of Marlin's stack not in the infra repo. See [plan](docs/plans/2026-04-19-clearify-iac-alignment.md). (2026-11-08)
- [ ] Visual diagram editor: an interactive ReactFlow-based diagram/whiteboard editor with dev-server write-back to source markdown. See [plan](docs/plans/2026-03-01-visual-diagram-editor-plan.md). (2026-11-08)

## Out of Scope

- Managed hosting — deploy anywhere, we don't host for you
- Paid features — Clearify is fully open source
- Real-time collaborative editing (Google Docs style) — one editor at a time
- Built-in user management / roles — rely on git provider permissions
