---
title: Markdown copies and llms.txt
description: A Markdown copy of every page, and llms.txt and llms-full.txt for AI agents, per product in a hub
order: 7
summary: Every clearify build publishes each page's Markdown at <page address>.md, linked from the page as "View as Markdown", plus /llms.txt and /llms-full.txt so AI agents can find and read the docs. In a hub each product gets its own pair.
type: documentation
tags: [clearify, ai, llms-txt, markdown, discoverability]
projects: [clearify]
---

# Markdown copies and llms.txt

Every `clearify build` publishes your docs as Markdown beside the HTML, for readers who want the source and for AI agents:

- **A copy of every page** at its address plus `.md`: `/guide/setup` has `/guide/setup.md`, and the home page has `/index.md`. Each page written in Markdown links its copy at the top as **View as Markdown**.
- **`/llms.txt`**: an index of the pages, one line each with a summary, linking the Markdown copies. Based on the [llms.txt proposal](https://llmstxt.org/).
- **`/llms-full.txt`**: every page in one file, for an agent that cannot follow links.

`clearify dev` serves the copies too, so the link works while you write.

## What a copy contains

A copy is the page's own Markdown, made to work outside the site:

- links to other pages, `module:` links and links to a section (`#install`) become absolute addresses on your `siteUrl`;
- images and linked files point at the files the build published (a small image the page inlines gets its own file);
- the page starts with its title, and an [overview page](./getting-started.md#overview-pages) starts with its template text (summary, audience, features, access);
- in an `.mdx` page, `import` and `export` lines and `{expressions}` are left out, since they only run in the site; components such as `<Tabs>` stay, with their text.

A link the build could not resolve stays as written; the build has already warned about it, and `clearify check --built` fails on it. An API reference has no Markdown copy: it is generated from the OpenAPI spec, which the reference links for download.

## llms.txt

`llms.txt` lists every page grouped by section, with the first prose paragraph as its summary (or the frontmatter `summary` or `description` when the page has none):

```
# Example Docs

> Everything you need to ship with Example.

## Documentation

- [Getting started](https://docs.example.com/getting-started.md): Install the package and create a first project.
- [Configuration](https://docs.example.com/configuration.md): Every option of the config file.

## Optional

- [Changelog](https://docs.example.com/changelog.md): Release history.
```

Pages with a very high `order` (the root `CHANGELOG.md` and `ROADMAP.md`, when `includeChangelog` or `includeRoadmap` is set) are listed under `## Optional` at the end.

`llms-full.txt` holds each page under its title, with a `Source:` line naming its HTML address, followed by its Markdown copy.

## In a hub

A hub writes one pair of files per product (each `tab` project), beside its pages: `/shop/llms.txt` and `/shop/llms-full.txt`, headed by the project's name and description. The hub's own `/llms.txt` lists the hub's own pages and then a `## Products` section that links each product's `llms.txt`:

```
## Products

- [Example Shop](https://docs.example.com/shop/llms.txt): Orders and carts for an online shop.
```

The hub's `/llms-full.txt` still holds every page of every product in one file.

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `generateLlmsTxt` | `boolean` | `true` | Write the Markdown copies, `llms.txt` and `llms-full.txt` during `clearify build`. |
| `siteUrl` | `string` | - | The site's address, the base of every absolute link. Required when `generateLlmsTxt` is `true`. |
| `internal.llmsTxt` | `boolean` | `false` | The same files for `clearify build --internal`. |

```typescript
import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'Example Docs',
  siteUrl: 'https://docs.example.com',
});
```

If `generateLlmsTxt` is `true` (the default) and `siteUrl` is not set, the build fails and says so. With `generateLlmsTxt: false` none of these files are written and pages show no **View as Markdown** link.

Static hosts choose a file's content type from its extension; most serve `.md` as `text/markdown` or plain text, so it opens in the browser.

## When to turn it off

Set `generateLlmsTxt: false` when:

- the site is private and should not offer the whole text as one easily copied file;
- you maintain `llms.txt` by hand and do not want it overwritten;
- your host cannot serve files beside the pages.

Otherwise leave it on: the files are small next to the HTML, and they make the docs readable for any agent.
