---
title: Clearify
layout: overview
description: An open-source documentation site generator
order: 0
summary: An open-source documentation site generator. Markdown and MDX in a folder become a fast static site with search, dark mode, diagrams and an API (application programming interface) reference, and a hub combines the docs of many projects into one site.
audience: Developers and technical writers who keep documentation in their repository and want a site from it without building one, and teams that publish the docs of several products in one place.
features:
  - title: Markdown and MDX pages
    description: Pages from your folder, with React components such as tabs, steps, cards, accordions and callouts.
    href: ./components.mdx
  - title: Command line
    description: dev, build, check and init, with every option.
    href: ./cli.md
  - title: Built-in search
    description: Pages, their sections and API operations, loaded only when a reader searches.
    href: ./search.md
  - title: API reference
    description: Generated from an OpenAPI spec, at its own address and in search.
    href: ./configuration.md#options
  - title: Docs hub
    description: Combine the docs of many repositories into one site, with a product switcher.
    href: ./hub-model.md
  - title: Internal docs
    description: Draft sections built into a separate site behind a sign-in, kept out of the public one.
    href: ./internal-docs.md
  - title: Markdown copies and llms.txt
    description: A Markdown copy of every page and llms.txt files for AI (artificial intelligence) agents.
    href: ./llms-txt.md
  - title: Admin panel
    description: Edit the site's settings, sections and hub projects in the browser while developing.
    href: ./admin-panel.md
  - title: Changelog and roadmap pages
    description: Publish the root CHANGELOG.md and ROADMAP.md, opt-in.
    href: ./changelog-and-roadmap.md
access: |-
  Clearify is free and open source, published on npm as @marlinjai/clearify. Add it with pnpm add -D @marlinjai/clearify (or npm or yarn), then run pnpm exec clearify init. Node.js 22.18 or later in the 22 line, or 24.11 or later, is required (23 is not supported).
quickstart: ./getting-started.md
reference: ./configuration.md
type: documentation
tags: [clearify, index, documentation-generator]
projects: [clearify]
---

## Quick Start

See [Installation](./installation.mdx) for npm, yarn and the Node.js requirements.

```bash
pnpm add -D @marlinjai/clearify
pnpm exec clearify init
pnpm exec clearify dev
```

That's it! Your docs are live at `http://localhost:4747`.

`clearify init` scaffolds everything you need: a `docs/public/` folder (plus `docs/internal/` for private docs), starter pages, `clearify.config.ts`, `CHANGELOG.md`, and `ROADMAP.md`.

## Configuration

Customize with `clearify.config.ts`:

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
