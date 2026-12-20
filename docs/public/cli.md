---
title: Command line
description: Every clearify command and option, what it does and when it fails
order: 4
summary: Reference for the clearify command line, dev, build, check, init and openapi:generate, with every option, its default and its exit status.
type: documentation
tags: [clearify, cli, reference]
projects: [clearify]
---

# Command line

Run the commands from the folder that holds `clearify.config.ts` (or `.mjs`), through your package manager:

```bash
pnpm exec clearify <command> [options]
```

`clearify --help` lists the commands, `clearify <command> --help` the options of one, and `clearify --version` prints the installed version. Every command that can fail exits with status `1` and says why, so continuous integration (CI) stops on it.

## clearify dev

Starts the development server; a page you save reloads in the browser. The [admin panel](./admin-panel.md) is only served here.

| Option | Default | What it does |
|--------|---------|--------------|
| `--port <port>` | `port` from the config, else `4747` | The port to listen on. |
| `--host` | off | Listens on every network interface, so another device on your network can open the site. |

When `siteUrl` is set (and `generateLlmsTxt` is not `false`), the dev server also serves the [Markdown copy](./llms-txt.md) of each page at its address plus `.md`.

## clearify build

Builds the static site: one pre-rendered HTML file per page, the search index, `sitemap.xml`, `robots.txt`, `404.html`, `_redirects` when the config has `redirects`, and, unless `generateLlmsTxt` is `false`, the [Markdown copies and llms files](./llms-txt.md) for AI agents. The output goes to `outDir` (default `./docs-dist`).

| Option | What it does |
|--------|--------------|
| `--internal` | Builds the draft sections too, into `internal.outDir` (default `./docs-dist-internal`), with every page marked `noindex`, a `robots.txt` that disallows everything and no sitemap. Serve it behind a sign-in; see [Internal docs](./internal-docs.md). |

The build fails, and exits `1`, when the config is invalid, when a hub tab that is `required` (the default) cannot be cloned or has no pages, or when an OpenAPI spec it needs (the standard JSON description of an HTTP application programming interface, or API) is missing.

## clearify check

Checks the docs. Without options it reads the Markdown sources: every internal link must name an existing page or file, and every page's frontmatter must be valid. Broken links are listed with their file and line, with a suggestion when a page of a similar name exists.

| Option | What it does |
|--------|--------------|
| `--frontmatter` | Checks only the frontmatter, not the links. |
| `--built [dir]` | Checks the built site instead of the sources: every internal link and anchor of every page must resolve to a built page, file or heading. Run it after `clearify build`; `dir` defaults to `outDir`. It runs on its own, not together with `--public` or `--frontmatter`. |
| `--public` | Checks the built output before you deploy it: every page must come from a public section, so a draft page cannot slip into the public site. See [Deployment](./deployment.md). |
| `--deny-file <path>` | With `--public`: also fails when any built file contains a term from this list. One entry per line: a plain term, `<category>:<term>`, or `<category>:re:<regular expression>`, where the category is `client`, `partner`, `operator`, `person`, `host` or `term` (any other prefix is read as part of a plain term). Matching ignores case and accents; lines starting with `#` are comments. Without `--public` it is refused. |

A typical CI step runs all three kinds:

```bash
pnpm exec clearify check            # sources: links and frontmatter
pnpm exec clearify build
pnpm exec clearify check --built    # built pages: links and anchors
pnpm exec clearify check --public   # built output: public sections only
```

## clearify init

Sets up Clearify in a project. Each file is only created when it does not exist yet:

- `docs/public/` with `index.md` and `getting-started.md`;
- `docs/internal/` with an `index.md`, for internal docs (skip with `--no-internal`);
- `CHANGELOG.md` and `ROADMAP.md`;
- `clearify.config.ts`;
- `.claude/rules/clearify-docs.md`, writing guidance for AI coding agents (skip with `--no-claude-rules`).

| Option | Default | What it does |
|--------|---------|--------------|
| `--no-internal` | | Does not create `docs/internal/`. |
| `--no-claude-rules` | | Does not create `.claude/rules/clearify-docs.md`. |
| `--hub` | off | Also registers the project with a documentation hub; see below. |
| `--hub-token <token>` | | A GitHub personal access token for the hub's calls to GitHub, instead of signing in through the browser (needed when `CLEARIFY_GITHUB_CLIENT_ID` is not set). |
| `--secret-mode <mode>` | `prompt` | How the project's `HUB_DISPATCH_TOKEN` secret is set: `prompt` asks, `auto` writes it through GitHub's API, `manual` prints the steps for GitHub's settings page, `skip` leaves it alone (when it is managed elsewhere). |
| `--secret-pat <token>` | | The token to store as `HUB_DISPATCH_TOKEN` with `auto`. Other users of the machine can see command arguments, so prefer `prompt`, which asks for it hidden. |
| `--rotate-secret` | off | With `auto`: writes `HUB_DISPATCH_TOKEN` even when the repository already has one. |

### Registering with a hub

`clearify init --hub` asks for the hub repository (`owner/repo`), signs in to GitHub, adds the project to the hub's `clearify.data.json` as a tab pulled from `docs/public`, and writes `.github/workflows/docs-trigger.yml`, which asks the hub to rebuild when this project's docs change. The [hub model](./hub-model.md) explains the parts and the three ways to set the secret.

Running it again is safe: a project the hub already lists is left exactly as the hub configured it (base path, group, icon, API reference), and existing local files are kept. To rotate the dispatch secret:

```bash
pnpm exec clearify init --hub --secret-mode=auto --rotate-secret
```

## clearify openapi:generate

Writes an OpenAPI spec from a NestJS application, for the API reference (the `openapi` option in [Configuration](./configuration.md)). It needs `@nestjs/core`, `@nestjs/common` and `@nestjs/swagger` installed in the project.

| Option | Default | What it does |
|--------|---------|--------------|
| `--module <path>` | `./src/app.module.ts` | The application's root module. |
| `--output <path>` | `./docs/openapi.json` | Where the spec is written. |
| `--title <title>` | `API Documentation` | The spec's `info.title`. |
| `--description <text>` | | The spec's `info.description`. |
| `--api-version <version>` | `1.0.0` | The spec's `info.version`. |

If a package is missing or the application cannot start, it says so and exits `1`.
