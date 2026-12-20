---
title: Getting Started
description: How to set up Clearify in your project
order: 1
summary: Getting started guide for Clearify, covering installation, creating your first docs folder, and running the dev server.
type: documentation
tags: [clearify, getting-started, setup, quickstart]
projects: [clearify]
---

# Getting Started

## Installation

Install Clearify as a dev dependency:

```bash
pnpm add -D @marlinjai/clearify
```

## Scaffold your project

The fastest way to get started:

```bash
pnpm exec clearify init
```

This creates:
- `docs/public/index.md`: your home page
- `docs/public/getting-started.md`: a starter guide
- `docs/internal/index.md`: internal docs section (use `--no-internal` to skip)
- `clearify.config.ts`: project configuration with sections
- `CHANGELOG.md`: a Keep a Changelog formatted changelog
- `ROADMAP.md`: a roadmap with Planned / In Progress / Completed sections

## Start the dev server

```bash
pnpm exec clearify dev
```

Open `http://localhost:4747` to see your docs. The server hot-reloads on every file change.

### Custom port

Override the port with `--port` or in your config:

```bash
pnpm exec clearify dev --port 9999
```

## Adding pages

Create `.md` or `.mdx` files in the `docs/public/` folder. Each file becomes a page. Subfolders become navigation groups.

```
docs/
├── public/                 # User-facing docs
│   ├── index.md            # Home page (/)
│   ├── getting-started.md  # /getting-started
│   └── guides/
│       ├── installation.md # /guides/installation
│       └── configuration.md
└── internal/               # Design docs, decisions (draft)
    └── index.md
```

### Links and images

Write links and images relative to the Markdown file, the way GitHub and editors read them. The build resolves them against the file, not against the page address:

- A link to another page (`[Setup](./setup.md)`, `[Install](../guide/setup.md#install)`, `[Guide](./guide/)`) becomes that page's address, with the section's `basePath` and a hub tab's prefix, and keeps its `#anchor`. A link to a folder (`./guide/`) finds its `index.md`, `index.mdx` or `README.md`; a link to a `README.md` or `index.md` that is not a page itself falls back to its folder's page; a name without an extension (`./setup`) finds `setup.md` or `setup.mdx`, and when there is no such page or file it is read as an address beside the page, the way the file reads, if the site has a page or API reference there: `api.md` at `/shop/api` links `./api-reference` to `/shop/api-reference`, which also reaches pages without a Markdown file, such as an API reference. The browser alone would have resolved it from `/shop/api/`, one level too deep.
- An image or another file beside the Markdown (`![Create a project](./images/create.png)`, `[Price list](./files/prices.pdf)`) is copied into the build output, with a content hash in its name, and the page points at the copy. In an `.mdx` page the same holds for `<img src="./images/create.png" />`, and a page link works in the `href` of any component, such as `<Card href="./setup.md">`.
- A link to another product of a hub is written `module:<module>/<page>`, for example `[Quickstart](module:storage/quickstart#install)`. In a hub, `<module>` is the base path of a section a `tab` project pulled in, without its slash (`storage` for `/storage`, `tools/cli` for `/tools/cli`; the longest one that matches wins), and the link becomes `/storage/quickstart#install`. In a product's own site the link is read against [`hubProject.hubUrl`](./configuration.md#hub-backlink) and becomes `https://docs.example.com/storage/quickstart#install`. A module the hub does not have, or a site with neither a hub nor a `hubUrl`, leaves the link as written with a warning.
- A target that does not exist is left as written, and the build prints a warning that names the page. So is a file outside the docs folder: it is not published. `clearify check --built` fails on both (see [Check links](#check-links)).
- Addresses that start with `/`, `#` or another scheme (`https:`, `mailto:`) are left alone. Reference-style links and images (`![shot][a]` with `[a]: ./images/a.png`) work the same way.

### Check links

Two checks, before and after the build:

- **`clearify check`** reads the Markdown sources: it validates the frontmatter and fails (exit code 1) on a relative or absolute page link that names no page of the site. It skips code blocks, anchors and `module:` links, because only the build knows the other products' pages and the headings' ids.
- **`clearify check --built`** reads the built site (`outDir`, or the folder you name: `clearify check --built docs-dist`). It fails on every internal link or source that names no page or file of the output, on every `#anchor` that is no `id` on its page (`#` and `#top` always work), and on a `module:` link the build could not resolve. In a hub this covers every product and API reference. Run it in CI after `clearify build`.

```bash
pnpm exec clearify build
pnpm exec clearify check --built
```

## Frontmatter

Control page metadata with YAML frontmatter:

```yaml
---
title: My Page Title
description: A brief description for SEO and search
order: 1
icon: "📘"
summary: A short summary shown in search results and cards
type: documentation
tags: [guide, setup]
projects: [my-project]
date: 2026-03-01
---
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `title` | `string` | Filename | Page title shown in sidebar and browser tab |
| `description` | `string` | - | Meta description for SEO and search |
| `order` | `number` | - | Sort position in sidebar (lower = higher) |
| `icon` | `string` | - | Emoji or icon shown next to the page in navigation |
| `summary` | `string` | - | Short summary for search results and card previews |
| `type` | `string` | Inferred from path | One of: `readme`, `documentation`, `plan`, `roadmap`, `changelog`, `handover` |
| `tags` | `string[]` | - | Tags for categorization and search filtering |
| `projects` | `string[]` | - | Related project names (useful in multi-project setups) |
| `status` | `string` | - | For `plan`: `draft`, `decided`, `in-progress`, `completed`, `archived`, `rejected`. `clearify check` validates the value; it does not hide a page. To keep pages out of the public site, put them in a `draft: true` section. |
| `date` | `string` | - | Document date in ISO format (e.g. `2026-03-01`) |
| `layout` | `string` | - | `overview` renders the page as a product overview (see [Overview pages](#overview-pages)). Any other value is an error in `clearify check`. |

### Overview pages

A product's first page answers the same questions everywhere: what it is, who it is for, what it does, how to get it, and where to start. `layout: overview` renders them from the frontmatter in a fixed order, and the page's own Markdown follows below:

```yaml
---
title: Example Shop
layout: overview
summary: Orders, carts and payments for an online shop.
audience: Developers who add a shop to their site or app.
features:
  - title: Orders
    description: List, filter and refund orders.
    href: ./guides/orders.md
  - title: Payments
    href: module:payments/quickstart
access: Install the package, then create an API key in the [dashboard](https://app.example.com).
quickstart: ./quickstart.md
reference: ./api
anchors:
  access: getting-access
---

## How it fits together

Your own sections follow here.
```

The page shows the title, the `summary` as its lead, "For" with the `audience`, a **Quickstart** and a **Reference** button, a **Features** section with one linked card per feature (`description` is optional), and a **Get access** section with the `access` text (a blank line starts a new paragraph; `[text](address)` is a link and `` `code` `` inline code. Other Markdown stays as written, including images, a link's text, and a link whose address has parentheses or a title). `title` and the other fields are required. `summary` doubles as the page description when there is no `description`, and as the page's line in `llms.txt`; search and `llms-full.txt` read the template's text as well as the body.

- The addresses (`quickstart`, `reference`, each `href` and the links in `access`) work like links in the text: relative to the file, a `module:` link, an absolute path or a full URL (see [Links and images](#links-and-images)).
- `anchors` (optional) keeps links to a page's older sections working when it moves to the template: `features` and `access` each take an id or a list of ids, and a link to `#getting-access` then lands on Get access. Ids are lower case letters, digits and single hyphens; one that is the template's own, listed twice, or taken by a body heading (by its text, its number when a heading repeats, or an `id` written on it) fails `clearify check`.
- The template writes the page's `# title` and its `## Features` and `## Get access` sections, so the body starts at `##` with other names. `clearify check` fails on a missing field, on anything but a `##` heading as the body's first content (text there would read as part of Get access; imports, comments and link definitions may come first), on a title heading in the body, and on a body heading at any level whose id would be `features` or `get-access`. The overview's addresses are checked with the rest of the site's links by `clearify check --built`.

## Configuration

Create a `clearify.config.ts` in your project root:

```typescript
import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'My Project',
  sections: [
    { label: 'Docs', docsDir: './docs/public' },
    { label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true },
  ],
  theme: {
    primaryColor: '#52FFA5',
    mode: 'auto',
  },
});
```

### Options

| Option | Default | Description |
|--------|---------|-------------|
| `name` | Auto-detected from `package.json` | Site name shown in header |
| `port` | `4747` | Dev server port |
| `docsDir` | `./docs` | Docs folder path (single-section mode) |
| `sections` | - | Array of `{ label, docsDir, basePath?, draft? }` for multi-section |
| `outDir` | `./docs-dist` | Build output path |
| `exclude` | `[]` | Glob patterns to exclude from navigation |
| `theme.primaryColor` | built-in indigo | Accent colour as hex, see [Configuration](./configuration.md#options) |
| `theme.mode` | `auto` | `light`, `dark`, or `auto` |

## Building for production

```bash
pnpm exec clearify build
```

Outputs a static site to `docs-dist/` with a `sitemap.xml`. Deploy anywhere that serves static files.

## Hub onboarding

A 10-minute walkthrough for the Persona A happy path: solo dev, one sub-repo, joining an existing hub. If you own the hub itself, follow [Hub Model](./hub-model.md) for the architecture first, then come back.

### What you will end up with

Your sub-repo registered on the hub, a `Docs Trigger` workflow wired to fire on every push to `docs/**`, and `HUB_DISPATCH_TOKEN` provisioned so the dispatch call actually hits the hub. One doc push later, the hub rebuilds and your pages are live at the hub's URL.

### Step 1: install and scaffold with `--hub`

From your sub-repo root, install Clearify and run `init --hub`:

```bash
pnpm add -D @marlinjai/clearify
pnpm exec clearify init --hub
```

The CLI prompts for the hub repo as `owner/repo` (e.g. `example-org/docs-hub`), keeps the `clearify.config.ts` that `init` writes (add a `hubProject` block to it yourself, see [Configuration](./configuration.md)), scaffolds `docs/public/`, and generates `.github/workflows/docs-trigger.yml` pointed at the hub you selected. It also appends a `HubProject` entry to the hub's `clearify.data.json` via the GitHub Contents API (requires `CLEARIFY_GITHUB_CLIENT_ID` exported, or pass `--hub-token <pat>`).

### Step 2: commit and push

```bash
git add clearify.config.ts docs/ .github/workflows/docs-trigger.yml
git commit -m "docs: join hub"
git push
```

The push fires `Docs Trigger`. Expect it to turn red on this first run: the secret is not provisioned yet, so the dispatch curl returns 401. That is normal. Fix it in Step 3.

### Step 3: provision the secret

`HUB_DISPATCH_TOKEN` is a GitHub Actions secret on your sub-repo. Three paths to write it, ordered by scale:

- Path 1: Manual (GitHub UI). Fastest for one repo.
- Path 2: CLI-assisted (`clearify init --hub --secret-mode=auto`). Writes it for you.
- Path 3: Terraform (`github_actions_secret`). Best above 5 sub-repos.

Pick one and follow the instructions at [Hub Model: Provisioning HUB_DISPATCH_TOKEN](./hub-model.md#provisioning-hub_dispatch_token). For a solo dev onboarding one sub-repo today, Path 1 takes 2 minutes.

### Step 4: verify the dispatch fires

Make a trivial doc change and push:

```bash
echo "- test entry" >> docs/public/getting-started.md
git commit -am "docs: trigger hub rebuild"
git push
```

Open your sub-repo's Actions tab. `Docs Trigger` should go green within 30 seconds. Open the hub repo's Actions tab. A `Deploy Docs` run triggered by `repository_dispatch` should appear seconds later. When it finishes (3 to 5 minutes for a typical hub build), your page is live on the hub.

If anything fails, jump to [Hub Model: Troubleshooting](./hub-model.md#troubleshooting). The "Which provisioning path am I on?" subsection narrows the diagnosis fast.
