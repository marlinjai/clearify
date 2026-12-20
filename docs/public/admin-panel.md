---
title: Admin Panel
description: Built-in visual editor for managing your Clearify site configuration
order: 5
summary: Guide to the built-in admin panel for managing projects, sections, and site settings through a visual interface during development.
type: documentation
tags: [clearify, admin, configuration, ui]
projects: [clearify]
---

# Admin Panel

Clearify ships with a built-in admin panel: a visual interface for managing your site's configuration without editing files by hand. It's designed for developers and technical writers who prefer a UI over JSON.

> The admin panel is **development-mode only**. It is not included in production builds.

## Accessing the Admin Panel

1. Start the dev server:

```bash
pnpm exec clearify dev
```

2. Click the **gear icon** in the site header, or navigate directly to `/admin`.

The admin panel has three pages accessible from the sidebar: **Projects**, **Sections**, and **Settings**.

## Projects

**Route:** `/admin/projects`

Manage hub projects: the entries that appear on your Hub Mode dashboard.

### Manual projects

These are projects you define explicitly. You can:

- **Add** a new project with the "+ Add Project" button
- **Edit** any project by clicking its row in the table
- **Delete** a project via the trash icon

The project form includes:

| Field | Description |
|-------|-------------|
| Name | Project identifier (required) |
| Description | Short project summary (required) |
| Icon | An emoji, or a path to an image file such as `./assets/icons/shop.svg` |
| Status | `active`, `beta`, `planned`, or `deprecated` |
| Group | Logical grouping for the hub grid |
| Source | `none` (nothing is pulled) or `git` (a sparse clone of the project's docs folder) |
| Placement | `card` (a grid entry that links out), `tab` (the project's own tab in the hub) or `nested` (folded into an existing section) |
| Tags | Comma-separated category tags |

**Fields by source and placement:**

- A **git** source asks for the repository (required), the ref (default `main`) and the docs path in it (default `docs/public`), and whether it is required (on by default: for a tab or nested placement the build fails when it cannot be cloned or has no pages; a card is never cloned, so this does not apply to it).
- A **card** asks for the address it links to (required).
- A **tab** asks which sections to pull (`public` or `all`), an optional base path (`/storage`), and an optional OpenAPI spec in the docs folder with its API base path.
- **Nested** asks for the section label to nest into (required), the docs path in the cloned repository, and an optional group.

The fields match the `hub.projects` options in [Configuration](./configuration.md).

### Auto-discovered projects

Projects found via `hub.scan` appear in a separate read-only table below the manual list. These are managed by their respective child config files: edit the child `clearify.config.ts` to change them.

### Diff preview

Before any save or delete, the admin panel shows a diff preview of the changes that will be written to `clearify.data.json`. You can confirm or cancel.

## Sections

**Route:** `/admin/sections`

Manage documentation sections: the top-level content areas of your site.

### Section list

Sections are displayed as an ordered list. Each entry shows its label, docs directory path, base path, and status badges.

**Key features:**

- **Reorder** sections using the up/down arrow buttons. Order determines navigation priority
- **Add** a section with the "+ Add Section" button
- **Edit** or **Delete** sections with the action buttons on each row
- The **first section** automatically serves as the home page (marked with a "Home" badge)
- Sections marked as **Draft** appear dimmed and are excluded from production builds

### Section form

| Field | Description |
|-------|-------------|
| Label | Display name in the section switcher (required) |
| Docs Directory | Path to the section's markdown files (required), with a folder browser |
| Base Path | URL prefix (auto-generated from the label if left empty) |
| Draft | Toggle to hide the section from public navigation |

The **directory browser** lets you visually navigate your project's folder structure to select a docs directory, rather than typing the path manually.

## Site Settings

**Route:** `/admin/settings`

Configure global site properties.

### General

- **Site name**: displayed in the header and footer
- **Site URL**: production URL for canonical links and SEO

### Theme

- **Primary color**: pick from a color wheel or enter a hex value
- **Color mode**: choose between Light, Dark, or Auto using toggle pills

### Logo

- **Light logo path**: logo image for light mode
- **Dark logo path**: logo image for dark mode

### Links

A key-value editor for header/footer links (e.g. GitHub, Discord). Add, edit, or remove link entries as needed.

All changes show a diff preview before saving.

## How It Works

The admin panel is a React UI that communicates with a REST API served by the Vite dev server.

- **Data file:** All admin changes read from and write to `clearify.data.json` in your project root. This file is merged with `clearify.config.ts` at runtime, and a value in `clearify.data.json` wins over the same field in `clearify.config.ts`, so what the admin panel saves is what the site shows.
- **Auto-reload:** When `clearify.data.json` is updated, Vite's file watcher detects the change and triggers a hot reload automatically.
- **Dev-only:** The API endpoints are only available on the Vite dev server. They are not included in production builds.

## API Reference

The admin panel uses these REST endpoints on the Vite dev server:

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/__clearify/api/config` | Full resolved config (config file + data file + scanned projects merged) |
| `GET` | `/__clearify/api/config/data` | Raw contents of `clearify.data.json` |
| `PUT` | `/__clearify/api/config/data` | Replace `clearify.data.json` entirely |
| `PATCH` | `/__clearify/api/config/data` | Deep-merge a partial update into `clearify.data.json` |
| `GET` | `/__clearify/api/config/schema` | JSON Schema for the data config |
| `GET` | `/__clearify/api/fs/dirs` | List subdirectories (used by the directory picker). Accepts `?root=` query param |

## Future: Git Gateway

A Git-based gateway for editing configuration from deployed sites is planned for a future release. This will allow admin panel access in production by committing changes through the Git API, removing the dev-server requirement.
