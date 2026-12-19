---
title: Search
description: How the built-in search finds pages, sections and API operations, and what a reader loads to use it
order: 7
summary: Clearify builds the search index with the site. It finds pages, their sections and API operations, loads only when a reader opens search, and in a hub searches one product at a time or all of them.
type: documentation
tags: [clearify, search]
projects: [clearify]
---

# Search

Every Clearify site has search in its header. There is nothing to configure and no outside service: the index is built with the site and served with it.

## Opening search

- Click **Search docs** in the header.
- Press `/` anywhere outside a text field.
- Press `Cmd+K` on a Mac, or `Ctrl+K` elsewhere. The same keys close it again.

Type to search. `Up` and `Down` move through the results, `Enter` opens one and `Esc` closes the dialog.

## What is found

- **Pages**, by title, `description` (or `summary`) and the text before their first section. An [overview page](./getting-started.md#overview-pages) is found by its summary, audience, features and access text too.
- **Sections of a page**: every `##` and `###` heading with the text below it, up to the next one, also inside a component, list or quote. A result opens the page at that heading. Deeper headings count as text of their section.
- **API operations** of every OpenAPI reference (the [`openapi` option](./configuration.md#options), and [one per hub project](./configuration.md#an-api-reference-per-project)), by method, path, summary, operation id and tag. A result opens the reference at the operation.

Words match from their start, so `refu` finds "refund". A match in a heading ranks first, then one in the page title, then one in the text. Code blocks are not searched.

Search covers the pages the build publishes: a public build leaves draft sections out of the index as it leaves them out of the site, and [`clearify build --internal`](./internal-docs.md) includes them.

## Search in a hub

In a [hub](./hub-model.md), the index is split by product: one part per product built into the hub, and one for the hub's own pages. Opening search on a product's page searches that product; a row of buttons above the results switches to another product or to **All products**. When the product has no match, the dialog offers to search all products.

A site without products has one part and shows no buttons.

## What a reader loads

The index is not part of the page. It is fetched the first time a reader opens search, and in a hub only the part being searched. Until then a page loads nothing for search beyond the button in the header. If loading fails (the reader went offline, for example), the dialog says so and offers to try again.
