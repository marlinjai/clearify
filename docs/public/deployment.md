---
title: Deployment
description: How to deploy a Clearify documentation site
order: 7
summary: Deploy your Clearify docs site to Cloudflare Pages, Vercel, Netlify, or any static host.
type: documentation
tags: [clearify, deployment, cloudflare, ci-cd]
projects: [clearify]
---

# Deployment

Clearify builds a fully static site to `docs-dist/` (configurable via `outDir` in `clearify.config.ts`). This means you can deploy it anywhere that serves static files.

```bash
pnpm exec clearify build
# Output: docs-dist/
```

## Check the output before you deploy

`clearify check --public` reads the built `docs-dist/` and fails (exit code 1) when it would publish something you did not declare public. Run it after `clearify build` and before the upload step, in every deploy workflow. On a hub it reads the hub projects again the way the build did (from the same cache, so with the same network access and credentials), because their tab pages and API references belong in the output too.

```bash
pnpm exec clearify build
pnpm exec clearify check --public --deny-file "$RUNNER_TEMP/deny.txt"
```

It checks two things:

1. **Every page comes from a public section.** Each `index.html` in the output must belong to a section without `draft: true`, to a root file the site opted into (`includeChangelog`, `includeRoadmap`), or to the API reference; the build's own `404.html` is allowed too. A page from anywhere else fails the check, whatever put it there.
2. **No blocked term appears anywhere in the output** (with `--deny-file`). Every emitted file is scanned: pages, scripts, the search index, `sitemap.xml`, `llms.txt` and `llms-full.txt`, and the file names themselves. Use it for names that must never reach a public site: client and partner names, people's names and addresses, internal hostnames.

The deny file holds one entry per line, with a category from `client`, `partner`, `operator`, `person`, `host` and `term`. A line without one of those prefixes is a plain term as a whole (category `term`), so a colon inside a name is fine. Lines starting with `#` are comments. A plain term also matches when it is wrapped onto the next line, or written with HTML entities or JSON escapes (`&amp;`, `\u00e9`).

```text
# <category>:<term>        a plain term: case, diacritics and ß do not matter
client:Example Client
operator:Jane Example
# <category>:re:<regex>    a regular expression, case-insensitive
host:re:\b[a-z0-9-]+\.internal\.example\b
```

A finding names the file, the line, the entry number and its category, never the term or the matched text, and any part of a path that matches is shown as `[blocked]`. The check also fails when the output has no `index.html` (the build did not run or wrote elsewhere) or holds a symbolic link, which it never follows; binary files (images, fonts) are counted, not scanned. That keeps the list out of CI logs, which are public for a public repository. For the same reason, **keep the deny file out of the repository**: store it in your secrets manager and write it to a temporary file outside the checkout in the workflow (`$RUNNER_TEMP` on GitHub Actions). An empty or missing deny file fails the check rather than passing it.

## Removing or renaming a page

A static host can keep a removed page online: Cloudflare Pages may serve a file that a new deployment no longer has for up to a week in each data centre ([asset retention](https://developers.cloudflare.com/pages/configuration/serving-pages/#asset-retention)), and a cache purge does not clear it. Every old deployment also stays reachable at its own address (`<hash>.<project>.pages.dev`). So when a page goes away:

1. **Redirect its path** with the `redirects` option, so the old address answers with the redirect instead of the old file:

   ```ts
   export default defineConfig({
     redirects: [
       { from: '/roadmap', to: '/' },
       { from: '/roadmap/*', to: '/' },
       { from: '/guides/old-name', to: '/guides/new-name', status: 301 },
     ],
   });
   ```

   Clearify writes them to `docs-dist/_redirects`. The host uses the **first** rule that matches, so put specific paths before a splat; the build fails on two rules for the same path, on a rule an earlier splat hides, on `:splat` without a `*` in `from`, and past Cloudflare's limits (2,000 static and 100 dynamic rules, [redirects](https://developers.cloudflare.com/pages/configuration/redirects/)).

   Remove the page from the docs too: as long as its file is in a public section, it is still built, listed in the search index, the sitemap and `llms.txt`.
2. **If the page must not be readable any more** (it held something private), delete the old deployments that still carry it: in the Cloudflare dashboard (Workers and Pages, the project, Deployments) or with the Cloudflare API, every deployment except the current production one. A redirect does not reach those addresses.

## Cloudflare Pages (Recommended)

Cloudflare Pages gives you global CDN, automatic HTTPS, and preview deployments on pull requests, all on the free tier.

### GitHub Actions Workflow

Create `.github/workflows/deploy-docs.yml`:

```yaml
name: Deploy Docs

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      deployments: write
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - run: pnpm exec clearify build

      # Fail before upload if the output holds anything not declared public.
      - run: pnpm exec clearify check --public

      # Fail on a link or #anchor that names nothing in the output.
      - run: pnpm exec clearify check --built

      - name: Deploy to Cloudflare Pages
        run: pnpm exec wrangler pages deploy docs-dist/ --project-name=my-docs
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

### Setup

1. Create a Cloudflare Pages project in the dashboard (or let the first deploy create it).
2. Generate an API token at **Cloudflare Dashboard > My Profile > API Tokens** with `Cloudflare Pages: Edit` permission.
3. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets in GitHub.
4. Replace `my-docs` in the workflow with your project name.

> If your build command differs (e.g., `pnpm run docs:build` that wraps `clearify build`), adjust the workflow step accordingly.

### Preview Deployments

To get preview URLs on pull requests, add a second trigger:

```yaml
on:
  push:
    branches: [main]
  pull_request:
```

Wrangler automatically creates a preview deployment when the branch is not `main`.

## Vercel

Vercel works out of the box with static output.

**Build settings:**

| Setting          | Value                      |
| ---------------- | -------------------------- |
| Framework Preset | Other                      |
| Build Command    | `pnpm exec clearify build` |
| Output Directory | `docs-dist`                |
| Node.js Version  | 22                         |

Or deploy manually:

```bash
pnpm exec clearify build
npx vercel deploy docs-dist/ --prod
```

## Netlify

**Build settings:**

| Setting          | Value                      |
| ---------------- | -------------------------- |
| Build Command    | `pnpm exec clearify build` |
| Publish Directory| `docs-dist`                |

Or add a `netlify.toml`:

```toml
[build]
  command = "pnpm exec clearify build"
  publish = "docs-dist"

[build.environment]
  NODE_VERSION = "22"
```

## Unknown addresses answer 404

The build writes `404.html`: a "page not found" page with the site header, a search button, the pages whose addresses come closest, and a link home. It is kept out of search engines (`noindex`, no canonical address). Cloudflare Pages, Netlify, Vercel and GitHub Pages serve it with status 404 for any address that is not a page, so a mistyped or retired link no longer shows the home page. On your own server, point the not-found response at it, for example `error_page 404 /404.html;` in Nginx.

## Any Static Host

Clearify outputs plain HTML, CSS, and JS. Serve `docs-dist/` with any static file server:

```bash
pnpm exec clearify build

# Local preview
npx serve docs-dist

# Or rsync to a server
rsync -avz docs-dist/ user@server:/var/www/docs/
```

Works with GitHub Pages, AWS S3 + CloudFront, Firebase Hosting, Fly.io, or a plain Nginx or Caddy server: anything that can serve static files.
