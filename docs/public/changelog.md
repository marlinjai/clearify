---
title: Release notes
description: What changed in Clearify, release by release, and what to do when you upgrade
order: 20
summary: Curated release notes for the @marlinjai/clearify npm package, newest first, written for people who build docs sites with it. The engineering log stays in the repository.
type: changelog
tags: [clearify, changelog, releases]
projects: [clearify]
---

# Release notes

What changed in [`@marlinjai/clearify`](https://www.npmjs.com/package/@marlinjai/clearify), newest first. Each release says whether you need to change anything when you upgrade. Patch releases within a minor version are listed under it.

## 2.19 (2026-12-20)

- **Links in an overview's Get access.** `access` on a `layout: overview` page may hold `[text](address)` links and `` `code` ``; the links resolve like the feature links, so a sign-in page, an install guide or an API key page is one click away. Other Markdown stays as written.
- **Older anchors keep working on an overview page.** `anchors: { features: what-you-can-do, access: getting-access }` gives the template's sections the ids a page had before it moved to the template, so links written elsewhere still land on the right section. See [Overview pages](./getting-started.md#overview-pages).
- **Fixed: `clearify check` misread links on generated references.** An `index.md` in a folder that is itself named `index` (as TypeDoc writes `reference/<package>/index/index.md`) had its links resolved one folder too high, so every link on it was reported as broken.
- **2.19.1: tables on a phone.** A table wider than the screen already scrolled in its own frame, but nothing showed it, and its columns were squeezed to a word per line. Below 640 pixels each column now takes the width its content needs (prose wraps at about 18rem), and shadows at the frame's edges show that there is more to scroll.
- **2.19.2: frontmatter YAML cannot read.** `clearify check` stopped with a parser stack trace, or worse, checked such a page as if it had no frontmatter. It now reports the page, the line and the usual cause (a value with `: ` inside that is not quoted), and `clearify build` stops with the same message.
- **2.19.3: links to your API reference.** `clearify check` reported every link to the site's own generated API reference (its overview, its operations, the published `openapi.json`) as broken, because those pages are generated rather than written. Links at or under the reference's `basePath` now pass; `clearify check --built` still checks each page.

Upgrading: nothing to change. An `access` text that already contained `[` and `](` around an address now shows a link where it showed the brackets.

## 2.18 (2026-12-20)

- **Tabs follow the reader's choice.** Choosing "pnpm" (or "TypeScript") in a `Tabs` or `CodeGroup` shows it in every group that offers it, on every page, and the browser remembers it for the next visit. The clicked tab stays in place while groups above it switch. `sync={false}` opts a group out. See [Tabs](./components.mdx#tabs).
- **Tabs work with the keyboard and screen readers:** tab roles, arrow keys, Home and End, one tab stop per group. A long row of tabs scrolls sideways on a phone instead of widening the page.
- **New: "Was this page helpful?"** at the end of every page, with an optional comment, sent as JSON to `feedback.endpoint`. Off unless you set it. See [Feedback](./configuration.md#feedback).

- **Fixed: lists showed no bullets or numbers.** Markdown lists were indented but had no markers at any width; bullets, numbers and nested levels are back, and task lists show only their checkboxes.
- **Fixed: a page with a project card or a Mermaid diagram rebuilt itself after loading.** A linked `ProjectCard` (as on a hub home) with a repository link nested one link in another, and a diagram rendered differently on the server and in the browser; the browser threw the pre-rendered page away. The whole card stays clickable, and a diagram shows its source until it is drawn.
- **Faster hub builds from large repositories.** A hub tab pulled from git now clones without file contents and fetches only its docs folder's files. A large repository's clone could exceed the 60 second limit on a slow connection and fail the build.

- **2.18.1: a new project builds.** The config `clearify init` writes had no `siteUrl`, so the first `clearify build` (or `dev`) stopped with an error. It now writes `generateLlmsTxt: false` and a commented `siteUrl` line: set your docs address and remove that line to publish `llms.txt` and the Markdown copies.
- **2.18.1: `clearify init --no-internal` and `--no-claude-rules` work.** Both were ignored, so `docs/internal/` and the agent rules file were always created.
- **2.18.1: re-running `clearify init --hub` keeps the hub's entry.** It replaced the project's entry in the hub's `clearify.data.json` with defaults, dropping its base path, group, icon and API reference. That made it unsafe for rotating the dispatch secret, which is what `--secret-mode=auto --rotate-secret` is for; see the [hub model](./hub-model.md#rotation).
- **2.18.1: `clearify openapi:generate --api-version`** sets the spec's version. The old `--version` printed Clearify's own version instead; a failed generation now says why and exits `1`.
- **2.18.1: `clearify check` skips links written as inline code,** such as `` `[Setup](./setup.md)` `` in a sentence about link syntax, instead of reporting them as broken.
- **2.18.1: accordions and tooltips work with the keyboard.** An `Accordion` is the browser's own disclosure, so screen readers announce it and find-in-page opens it; a `Tooltip` shows on keyboard focus, hides with Escape, is read as its word's description, and stays inside a phone's screen. `Columns` with long content no longer overflow.
- **2.18.1: new pages** for the [command line](./cli.md) and [troubleshooting](./troubleshooting.md), and the components page documents `Accordion`, `Columns`, `Frame`, `Badge`, `Tooltip` and `OpenAPI`.

Upgrading: nothing to change. If your pages have `Tabs` whose labels should not be shared across pages, add `sync={false}` to them. From 2.18.1, `openapi:generate --version` is `--api-version`.

## 2.17 (2026-12-20)

- **New: a Markdown copy of every page.** The build publishes each page's Markdown at its address plus `.md` (`/guide/setup.md`, and `/index.md` for the home page), and each page written in Markdown links it at the top as **View as Markdown**. In the copy, links, `module:` links and images are absolute addresses, so it works wherever it is read; MDX imports, exports and `{expressions}` are left out. `clearify dev` serves the copies too. See [Markdown copies and llms.txt](./llms-txt.md).
- **`llms.txt` links the Markdown copies,** and `llms-full.txt` holds the copies, so their links work outside the site too (relative links were left as written before).
- **A hub writes `llms.txt` and `llms-full.txt` per product** beside its pages (`/shop/llms.txt`). The hub's own `llms.txt` lists its own pages and a `## Products` section linking each product's index; its `llms-full.txt` still holds everything.

Upgrading: nothing to change. In a hub, an agent that read only the root `llms.txt` for a product's pages now follows its link under `## Products`. `generateLlmsTxt: false` turns off the copies and the page link with the llms files.

## 2.16 (2026-12-19)

- **2.16.1: API references are less than half the weight.** The parts of a reference that repeat on every row (types, required markers, parameters, responses) and the sidebar's links are styled from the stylesheet instead of each element carrying its own styles. A reference page is about 60 percent smaller (a 161-operation reference went from 6.1 MB to 2.4 MB, 227 KB to 69 KB compressed), and it shows sooner. Nothing looks different.
- **2.16.1: a shared link to a section stays at that section.** Opening an address with an anchor directly (for example a link to one API operation) could end a few hundred pixels past it, once the page's script had loaded and the sidebar scrolled to its current entry. The section now stays below the header until the page has settled, unless the reader scrolls first, and the page jumps to the anchor at once instead of scrolling the whole way smoothly.
- **2.16.1: API reference cards fit a phone.** A long line of code or a long value made an operation card wider than the screen, and what stuck out was cut off. Code examples now scroll inside their own box, and long values, names and paths wrap.

- **Search finds sections and loads only when used.** A result is now a page, a `##` or `###` section of a page (opening the page at that heading), or an API operation. Words match from their start, and heading matches rank first. The index is no longer part of every page's script: it is fetched when a reader first opens search. In a hub it is split per product, search starts in the product being read, and buttons switch to another product or to all of them. Press `/` to open search, besides `Cmd+K` or `Ctrl+K`. See [Search](./search.md). Upgrading: nothing to change, unless your own theme code imports `virtual:clearify/search-index`; that module is now `virtual:clearify/search`, a list of loaders, one per product.
- **Headings written as JSX get anchors.** In an `.mdx` page a heading written as `<h2>` now gets an id like a `##` heading, and an explicit `<h2 id="...">` is never given to another heading. On an overview page a body heading named Features or Get access gets `features-1` or `get-access-1` instead of repeating the template's id (`clearify check` still reports it).
- **Links to a section of another page scroll to it.** Opening an address with an anchor inside the site (a search result, a link such as `./orders.md#refunds`) now shows that section once the page has loaded, and moves keyboard focus there; before, it opened at the top.

## 2.15 (2026-12-17)

- **New: overview pages.** `layout: overview` in a page's frontmatter renders a product's first page from a fixed template, so every product starts the same way:
  - what it is (`summary`) and who it is for (`audience`),
  - Quickstart and Reference buttons,
  - a linked card per feature,
  - how to get access.

  The page's own Markdown follows below. The links resolve like links in the text, `module:` links included. `clearify check` fails on a missing field and on a body that repeats the title or the template's sections. See [Overview pages](./getting-started.md#overview-pages). Nothing changes for pages without `layout`.
- **Readable text on the default accent colour.** The built-in indigo is a shade darker in light mode (`#4f46e5`), and its hover darkens instead of lightening, so white text on buttons, the active section and step numbers reads at 4.5:1 or more. Dark mode now writes dark text on the light indigo; white was 3:1. A site with `theme.primaryColor` is not affected.

## 2.14 (2026-12-17)

- **New: `clearify check --built`.** Run it after `clearify build`. It reads the built site and fails on every internal link or source that names no page or file, on every `#anchor` that is no heading or other `id` on its page, and on a `module:` link the build could not resolve. In a hub it checks across every product and API reference. See [Check links](./getting-started.md#check-links).
- **New: `module:` links between products.** `[Quickstart](module:storage/quickstart#install)` becomes `/storage/quickstart#install` in a hub (the product whose tab sits at `/storage`), and an address on `hubProject.hubUrl` in the product's own site. See [Links and images](./getting-started.md#links-and-images).
- **Anchors of generated references work.** A `.md` page left out raw HTML, so the empty anchors TypeDoc marks its targets with (`<a id="property-actions"></a>`) were missing and every link to them went nowhere. An empty `<a>` with only `id` or `name` is now kept; other raw HTML in a `.md` page is still left out.
- **Project groups can be linked.** Each group heading of `<ProjectGrid>` has the id a Markdown heading of that name would get, so `#libraries-and-tools` reaches the "Libraries and tools" group.
- **`clearify check` reads folder pages and code blocks correctly.** A relative link in an `index.md` or `README.md` was resolved from the parent folder, so it was reported as broken, and a link inside a fenced code block was checked as if it were real. Both are fixed; `module:` links are left to `clearify check --built`.

When you upgrade: add `clearify check --built` after `clearify build` in your deploy workflow. It may report anchors that were broken before and were never checked.

## 2.13 (2026-12-16)

- **2.13.2: long words no longer widen a page on a phone.** A heading that is one long word (a generated reference title such as a function or constant name) and inline code without a break (an address, a hash) made the whole page scroll sideways on a narrow screen. They now break where they have to; code blocks and tables still scroll in their own frame.
- **2.13.1: the API version badge no longer doubles the prefix.** A spec whose `info.version` already reads `v1` showed "vv1". The badge adds "v" only to a version that starts with a digit (`1.0.0` reads "v1.0.0").
- **2.13.1: the package's homepage is the docs site.** npm and the GitHub repository now link https://docs.lumitra.co/clearify instead of the repository itself.
- **Product switcher.** A hub's header names the product of the page and opens a list of every product, grouped by `group` in the order of `hub.groups`. Each product's sidebar holds only its own pages, so the hub no longer shows one pill per project. At 768 pixels and narrower the switcher sits at the top of the sidebar. See [Products](./configuration.md#products).
- **API references sit inside their product.** An API reference used to be a pill of its own next to every product. It is now the "API reference" entry at the end of its product's sidebar (on a site without a hub too), and its tags and operations are listed only on the reference itself. Addresses do not change. Nothing to do when upgrading.

## 2.12 (2026-12-16)

- **Relative links and images work.** Links and images were passed through as written, so `![shot](./images/a.png)` pointed at a file the build never copied, and `[Setup](./setup.md)` opened a `.md` address that answered 404 (generated TypeScript references link this way on every page). They are now resolved against the Markdown file: a page link becomes the page's address, under the section's `basePath` and a hub tab's prefix, with its `#anchor`, and a link without an extension (`./api-reference`) is read beside the page, as its file reads, instead of one level too deep from the page's address ending in a slash; an image or other file beside the Markdown is copied into the output and linked there. A target that does not exist prints a warning naming the page. See [Links and images](./getting-started.md#links-and-images). Nothing to change when upgrading; pages that worked around it with absolute addresses keep working.
- **Breadcrumbs no longer link to missing pages.** A folder without a page of its own (`/guides` above `/guides/setup`) is shown in the breadcrumb but not linked.
- **Hub project cards link to the tab's real address.** A card linked `/<project name>` even when the tab sits at its `placement.basePath` or its own base path; it now links where the build put the tab, and a tab that was not built gets no link.

## 2.11 (2026-12-15)

- **2.11.1: No flash of the wrong theme.** Pages painted light first and switched to dark once the page's script ran, so a dark site showed a white page with an invisible white logo for a moment. A site with `theme.mode` `dark` or `light` now has the theme written into its HTML, and `auto` applies the visitor's choice or the system setting with a small script before the first paint. Upgrading: a site in `auto` mode behind a Content Security Policy that blocks inline scripts adds `'sha256-l+5WRqNIjl2xdMut9GUtVhSRci9C4kMPndDSzjK8FP0='` to `script-src` (see `theme.mode` in [Configuration](./configuration.md)); without it the page paints light until the site's own script runs.
- **2.11.1: The site name is no longer cut off on wide screens.** A logo SVG with only a `viewBox` (no `width` or `height`) stretched across the header; the logo is now 28 pixels high and at most 160 wide, and the name is shortened only when the header runs out of room.
- **2.11.1: Wide tables scroll on phones.** A Markdown table wider than the screen scrolls inside its own frame instead of pushing the whole page sideways. The frame takes keyboard focus, so it can be scrolled without a mouse.
- **API references offer their spec for download.** The build publishes each spec file unchanged at `<basePath>/openapi.json` (for example `/api/openapi.json`) and the reference links it as "Download OpenAPI spec". The file is public like the reference itself.
- **API descriptions render as Markdown.** Descriptions of the API, tags, operations, parameters, responses and schemas were shown as plain text, so backticks, links and lists appeared literally. They are now rendered as CommonMark with GitHub tables; raw HTML in a description is left out, and a link target other than `http`, `https`, `mailto` or a relative path is removed.

## 2.10 (2026-12-15)

- **Unknown addresses answer 404.** The build writes `404.html`, a not-found page with search and a link home, which static hosts serve with status 404 instead of showing the home page. See [Deployment](./deployment.md#unknown-addresses-answer-404).
- **Project icons can be SVG files.** A hub project's `icon` (and `hubProject.icon`) accepts a path to an image file. It is shipped with the build and drawn in the text colour, so it follows light and dark mode.
- **The favicon is your logo.** New option `favicon`; without it the browser tab shows `logo.dark`, else `logo.light`, instead of a book emoji.
- **No theme switch on a fixed theme.** A site with `theme.mode` set to `light` or `dark` no longer shows the light and dark switch.
- **The header fits narrow screens.** Below 640 pixels the search box becomes an icon that opens the same search dialog, and a long site name ends in an ellipsis; nothing overflows on a phone.
- **Pre-rendered pages hydrate as they are.** The browser loaded each page's content only after its first render, so React found the page different from the pre-rendered markup and redrew all of it. The page content now loads first, and the sidebar marks the current page also at an address ending in a slash.

## 2.9 (2026-12-15)

- **A module config without a docs folder no longer fails a hub.** 2.7.1 read a config that sets neither `docsDir` nor `sections` as `./docs` and refused it beside `source.path`. Such a config now gets `source.path`, as a repository without a config does.
- **New: `CLEARIFY_HUB_CACHE_DIR`** overrides `hub.cacheDir`, so a build can clone hub sources into a folder of its own. See [Configuration](./configuration.md).

## 2.8 (2026-12-15)

- **2.8.1: fixes 2.8.0, which could not build any site.** Two files the theme imports were left out of the npm package, so every build failed with `Could not resolve "../../core/theme-css.js"`. Upgrade from 2.8.0 directly; nothing else changes.
- **2.8.2: API references with recursive schemas build.** A schema that refers to itself, directly or through others, failed the whole build with "Converting circular structure to JSON". The reference now shows it once and names it where it repeats.
- **`theme.primaryColor` now colours the site.** Before, it was accepted and never applied: every site was indigo. Links, the active section, gradients, highlights, info callouts and badges now follow it in light and dark mode, and text on a filled accent turns dark when white would be hard to read. See [Configuration](./configuration.md#options).
- **Logo files are shipped with the build.** `logo.light` and `logo.dark` files are copied into the output, so the header no longer points at a file the deploy does not have.
- **Heading anchors work everywhere.** Headings get their ids at build time (GitHub's rule), so `#anchor` links work in pre-rendered pages and after navigating between pages. See [Heading anchors](./configuration.md#heading-anchors).
- **New: `hub.groups`** sets the order of the groups in `<ProjectGrid>`.
- Fixed: a home page titled like the site no longer reads "Example Docs | Example Docs"; breadcrumbs show page titles instead of title-cased slugs; the site name in the header no longer wraps; section pills in the sidebar wrap instead of overflowing.

When you upgrade:

- If you set `theme.primaryColor`, your site now uses it. Without it nothing changes. A value that is not a hex colour (`red`, `rgb(...)`) now fails the build: write it as `#rrggbb`.
- A `clearify.data.json` that does not match the config schema now fails the build with the field named, instead of being ignored silently.
- A `logo.light` or `logo.dark` that is a relative path to a missing file, or a path outside the project root, now fails the build.
- `clearify init`, `clearify init --hub` and the admin panel no longer write a `primaryColor` you did not choose. A config that `clearify init` created with `primaryColor: '#3B82F6'` now turns blue: delete that line to keep the built-in indigo.
- Heading ids follow GitHub's rule. A link written against the old rule (a heading's punctuation turned into `-`, as in `#node-js-setup` for "Node.js setup") now needs the GitHub form (`#nodejs-setup`). Underscores are now kept (`snake_case` was `snake-case`). Headings made only of letters, digits and single spaces keep their ids.

## 2.7 (2026-12-15)

- **Hub sources are required.** A hub tab or nested project with a `git` source now fails the build when it cannot be cloned, when its docs folder is missing or has no pages, or when `placement.sections` matches nothing. Before, it was logged and the project's pages silently disappeared. Mark a project `required: false` to keep the old behaviour for it. See [Required sources](./configuration.md#required-sources).
- **Hub tab pages are pre-rendered.** `clearify build` now reads hub tabs itself, so their pages get their own HTML, and appear in `sitemap.xml` and `llms.txt`. Before, they existed only in the JavaScript bundle.
- **New: `placement.basePath` on hub tabs**, so the hub fixes a project's URL instead of deriving it from the project's name. See [Choosing a tab's URL](./configuration.md#choosing-a-tabs-url).
- **New: an API reference per hub project.** A tab can declare `openapi: { spec }`, a JSON spec in its docs folder, served at the tab's path plus `/api`. A site can hold several references, each loaded only when read. See [An API reference per project](./configuration.md#an-api-reference-per-project).

- **A hub publishes only `source.path` (2.7.1).** A section of the project's own config outside it (for example `docsDir: './docs'` while the hub clones `docs/public`), or a link in the docs folder pointing outside it, fails the build, or leaves the project out with `required: false`. The clone no longer checks out files beside the docs folder, and gets a fresh cache folder. A nested project without `docsPath` now nests `source.path`, and `source.path` must be a folder inside the repository.

When you upgrade:

- A hub build that worked only because a broken tab was skipped now fails with the project's name and the cause. Fix the source, or set `required: false` on that entry.
- An `openapi.spec` that is missing, not valid JSON, or YAML now fails the build instead of leaving the reference out. Convert a YAML spec to JSON.
- Two sections or API references on the same base path now fail with both owners named.

## 2.6 (2026-12-15)

- **New: `clearify build --internal`.** Builds your draft sections (internal docs, plans) into a second site in `docs-dist-internal/`, with every page `noindex`, a `robots.txt` that disallows everything, no sitemap and no llms files. Clearify adds no sign-in: [Internal docs behind a sign-in](./internal-docs.md) lists the usual ways to put one in front.
- **Fixed (2.6.1):** the local dev server's config endpoint no longer returns the `internal` options either, the same as every built page.

Nothing to change when you upgrade.

## 2.5 (2026-12-15)

- **New: the `redirects` option.** Clearify writes the redirects you configure to `_redirects` in the output, for pages you remove or rename, instead of a hand-written workflow step. See [Removing or renaming a page](./deployment.md#removing-or-renaming-a-page).

Nothing to change when you upgrade. If your deploy workflow appends to `docs-dist/_redirects` itself, move those lines into `redirects`: the build now writes that file.

## 2.4 (2026-12-15)

- **New: `clearify check --public`.** Run it after `clearify build` and before you deploy. It fails when the output holds a page from no public section, and with `--deny-file` when any built file (pages, scripts, the search index, the sitemap, `llms.txt`, `llms-full.txt`, file names) contains a name from your deny list: client names, people's names and addresses, internal hostnames. Findings never print the name itself, so the check is safe in the public log of a public repository. See [Deployment](./deployment.md#check-the-output-before-you-deploy).
- 2.4.1: a name wrapped onto the next line, or written with HTML entities or JSON escapes, is found too; an output folder without `index.html` fails instead of passing; symbolic links are reported and never followed.
- Fixed: building from a strict pnpm install no longer fails in the server-render step.
- 2.4.2: `clearify check` resolves relative links such as `./installation.md` the way a browser does, instead of reporting them as broken.

Nothing to change when you upgrade. Add the check to your deploy workflow.

## 2.3 (2026-12-13)

- **Changed default:** the root `CHANGELOG.md` and `ROADMAP.md` are no longer published as `/changelog` and `/roadmap`. Opt in per file with `includeChangelog: true` or `includeRoadmap: true` if they are written for your readers. See [Changelog & Roadmap](./changelog-and-roadmap.md).

When you upgrade: if you relied on those pages, opt in. If you did not, a host that kept the old files (Cloudflare Pages serves removed files for up to a week) should redirect `/changelog` and `/roadmap`.

## 2.2 (2026-09-13 to 2026-11-08)

- The document `type` vocabulary follows the shared document standard: `readme`, `documentation`, `plan`, `roadmap`, `changelog`, `handover`.
- 2.2.1 and 2.2.2: Clearify requires `zod` 4.6.7 or later (the Zod denial-of-service advisory GHSA-mrhx-c7xc-m3w5) and updates dependencies with security alerts.

When you upgrade: run `clearify check --frontmatter` and adjust any `type` it reports as invalid.

## 2.1 (2026-04-19)

- **New: `llms.txt` and `llms-full.txt`** are generated at build time, for AI assistants reading your docs. They need `siteUrl` in the config, or `generateLlmsTxt: false`. See [llms.txt](./llms-txt.md).

## 2.0 (2026-04-19)

- **Breaking, hubs only:** a hub project is described by `source` (where its docs come from) and `placement` (how the hub shows it), replacing `mode`, `href`, `git`, `embedSections`, `injectInto` and `docsPath`. Run `node scripts/migrate-hub-schema.mjs <path-to-clearify.data.json>` from a checkout of the Clearify repository on every hub registry file before upgrading; it is safe to run twice. See [Hub model](./hub-model.md).
- `clearify init --hub` registers a project with a hub and can provision the hub's dispatch token for you.

## Earlier versions

1.x added remote git sections and the hub, the admin panel, Mermaid pre-rendering, the OpenAPI reference pages, the README as landing page and sidebar groups. Upgrading from 1.x to the current version: follow the 2.0 hub migration if you run a hub, then the notes above.
