---
title: Hub Model
description: How Clearify aggregates documentation from multiple repos into a single hub site
summary: Source + placement axes, sparse checkout, the dispatch rebuild pipeline, and `clearify init --hub`.
order: 5
tags: [hub, embed, dispatch, multi-repo]
type: documentation
projects: [clearify]
---

# Hub Model

## What a hub is

A hub is one Clearify site that aggregates documentation from many repositories. Instead of every project running its own standalone docs deployment, each project owns a `docs/public/` folder and registers itself with the hub. The hub clones only the docs from each registered repo, assembles them into a single site, and deploys once.

The model exists to fight drift. When every project ships its own docs site, you end up with N Cloudflare Pages projects, N deploy workflows, N domains, and N chances for something to be stale. Versioning across sites diverges. Cross-project links rot. Global search never works. The hub flips that: one deployment, one domain (e.g. `docs.example.com`), one search index, one sidebar that sees every project. Each sub-repo still owns its markdown. The hub just pulls and renders.

Contrast with the "every project runs its own docs" pattern: there you maintain N pipelines, pay for N static hosts, and users have to know which project lives where. With the hub model, users open one site and find everything. Developers push docs to their own repo, a dispatch fires, the hub rebuilds. That's it.

## Two axes: source and placement

Every entry in the hub's `hub.projects` array has two independent fields that together describe how the project integrates:

1. **`source`** describes where the content comes from.
2. **`placement`** describes how it shows up in the hub UI.

They are orthogonal: you can clone a repo for its docs (source: git) but present it as a simple link card (placement: card). The schema accepts that combination, but the build does not clone a card's repository today: the card links out. See the full schema in `HubProject` in `src/types/index.ts`.

### Source kinds

| `source.kind` | Behavior |
|---------------|----------|
| `none` | No content pulled. Use with `placement: card` for pure external links. |
| `git` | Sparse-clone a repo subdirectory. Fields: `repo` (required), `ref` (default `main`), `path` (the folder to check out, usually `docs/public`; without it the whole repository is cloned), `sparse` (default `true` when `path` is set). Required by default for `tab` and `nested` placements: see [Required sources](./configuration.md#required-sources). |
| `url` | Reserved for future remote-docs fetch. Typed but rejected at runtime. |
| `inline` | Reserved for future inline markdown. Typed but rejected at runtime. |

### Placement kinds

| `placement.kind` | Behavior |
|------------------|----------|
| `card` | Grid entry only, clicking the card links to `placement.href` (external URL). No new tab. |
| `tab` | Full tab in the hub nav, rendering the cloned sections. Optional `placement.sections` narrows which sections to import (`all`, `public`, or an explicit list); optional `placement.basePath` fixes its URL ([Choosing a tab's URL](./configuration.md#choosing-a-tabs-url)); the project's `openapi` adds an API reference ([An API reference per project](./configuration.md#an-api-reference-per-project)). |
| `nested` | Folded into an existing hub section as a subfolder. Requires `placement.into` (the target section's label). Optional `placement.docsPath` (subdir in the cloned repo) and `placement.group` (subfolder name). |

### Common combinations

| Situation | `source` | `placement` |
|-----------|----------|-------------|
| External docs site, just a card link | `none` | `card` |
| First-party project, full structure preserved as a tab | `git` | `tab` |
| Many small projects aggregated into one section | `git` | `nested` |
| Standalone product: card links out (the `git` source is not cloned today) | `git` | `card` |

### Examples

Card linking to external docs (the build does not clone a card's `git` source today):

```typescript
{
  name: 'Example Receipts',
  description: 'Receipt scanning and expense tracking',
  status: 'active',
  source: {
    kind: 'git',
    repo: 'https://github.com/example-org/receipts.git',
    ref: 'main',
    path: 'docs/public',
  },
  placement: {
    kind: 'card',
    href: 'https://receipts-docs.example.com',
  },
}
```

First-party project rendered as a hub tab:

```typescript
{
  name: 'Example Storage',
  description: 'File storage and processing service',
  status: 'active',
  source: {
    kind: 'git',
    repo: 'https://github.com/example-org/storage.git',
    ref: 'main',
    path: 'docs/public',
  },
  placement: { kind: 'tab', sections: 'public', basePath: '/storage' },
  openapi: { spec: 'openapi.json' },
}
```

Its pages are served under `/storage` and the spec at `docs/public/openapi.json` in its repository becomes the reference at `/storage/api`.

Nested under an existing section:

```typescript
{
  name: 'Example Core',
  description: 'Shared infrastructure for the example services',
  status: 'active',
  source: {
    kind: 'git',
    repo: 'https://github.com/example-org/core.git',
  },
  placement: {
    kind: 'nested',
    into: 'Architecture',
    docsPath: 'docs',
    group: 'Services',
  },
}
```

External link card, no clone:

```typescript
{
  name: 'Acme API',
  description: 'Third-party API we integrate with',
  status: 'active',
  source: { kind: 'none' },
  placement: { kind: 'card', href: 'https://api.example.com/docs' },
}
```

## Sparse checkout

Hubs only ever need `docs/public/` from each repo. Cloning the full tree is wasteful: a 500MB monorepo with a 2MB docs folder should not pull 500MB every build. Clearify clones only the specified `path` via `git sparse-checkout` whenever `RemoteGitSource.path` is set. This is the default for the `tab` entries scaffolded by `clearify init --hub`.

The expected shape in config:

```typescript
git: {
  repo: 'https://github.com/example-org/storage.git',
  ref: 'main',           // branch, tag, or SHA
  path: 'docs/public',   // triggers sparse checkout
  sparse: true,          // optional, defaults to true when path is set
}
```

The clone command Clearify runs is equivalent to:

```bash
git clone --no-checkout --depth 1 --filter=blob:none --branch main <repo> <cache>
git -C <cache> sparse-checkout set --no-cone /docs/public/ /clearify.config.ts /clearify.config.js /clearify.config.mjs /clearify.data.json /package.json
git -C <cache> checkout
```

Since 2.7.1 the checkout uses non-cone patterns (`/docs/public/` plus the root `clearify.config.*`, `clearify.data.json` and `package.json`), so files beside the docs folder, such as `docs/*.md`, are not checked out at all. Each checkout shape gets its own cache folder, so a sparse build never reuses a full clone or an older cone-mode clone. A section of the project's config that lies outside `source.path`, or a link inside the docs folder that points outside it, fails the build. `source.path` itself must be a folder inside the repository (no `..`, no leading `/`).

Result: one directory per repo in the cache, containing only `docs/public/` and the root config files. Fast clone, small disk footprint, no ambiguity about which subtree is the docs source.

Clones live in `node_modules/.cache/clearify-remote/<slug>/` by default. Override with `hub.cacheDir` in config.

## The dispatch rebuild pipeline

This is the mechanism that keeps the hub in sync. A sub-repo pushes a doc change, the hub rebuilds within minutes, the new content is live. No polling, no webhook service, just GitHub's built-in `repository_dispatch` event.

### End-to-end flow

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant Sub as Sub-repo (e.g. storage)
    participant GH as GitHub API
    participant Hub as Hub repo (docs-hub)
    participant Pages as docs.example.com

    Dev->>Sub: git push (docs/** change)
    Sub->>Sub: docs-trigger.yml runs
    Sub->>GH: POST /repos/example-org/docs-hub/dispatches<br/>event_type: docs-update
    GH->>Hub: repository_dispatch event
    Hub->>Hub: deploy-docs.yml runs
    Hub->>Sub: git clone (sparse, docs/public)
    Hub->>Pages: wrangler pages deploy
    Pages-->>Dev: Rebuilt site live
```

### The three pieces

**1. Sub-repo workflow: `docs-trigger.yml`**

Fires on every push to main that touches `docs/**` or `clearify.config.ts`. Does no build of its own, just a single curl to GitHub's dispatch endpoint.

```yaml
name: Docs Trigger

on:
  push:
    branches: [main]
    paths:
      - 'docs/**'
      - 'clearify.config.ts'

jobs:
  notify-hub:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger hub rebuild
        run: |
          curl --fail-with-body -X POST \
            -H "Authorization: token ${{ secrets.HUB_DISPATCH_TOKEN }}" \
            -H "Accept: application/vnd.github.v3+json" \
            https://api.github.com/repos/example-org/docs-hub/dispatches \
            -d '{"event_type": "docs-update"}'
```

`clearify init --hub` generates this file for you. The hub `owner/repo` is baked into the curl URL at scaffold time.

**2. Hub workflow: `deploy-docs.yml`**

Listens for `repository_dispatch` of type `docs-update` (and also runs on direct pushes to the hub repo itself). Clones nothing itself: Clearify handles all the sub-repo clones internally when you run `docs:build`.

```yaml
on:
  push:
    branches: [main]
  repository_dispatch:
    types: [docs-update]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pnpm run docs:build
      - run: npx wrangler pages deploy docs-dist --project-name=example-docs
```

During `docs:build`, Clearify reads `clearify.data.json`, walks `hub.projects`, and for every entry with `source.kind: 'git'` runs the sparse-checkout flow from the section above. Each project's docs get pulled fresh at build time, so what ships is always current.

**3. The secret: `HUB_DISPATCH_TOKEN`**

A GitHub Personal Access Token with `Contents: Write` scope on the hub repo (classic tokens: `repo` scope). Stored as a GitHub Actions secret on every sub-repo. The curl call above reads it from `secrets.HUB_DISPATCH_TOKEN`. Without it, the dispatch call gets 401 and the hub never rebuilds.

There are three paths to get this secret onto every sub-repo. See below.

## Provisioning HUB_DISPATCH_TOKEN

This secret is the one thing that has to be on every sub-repo for hub mode to work. There are three paths to get it there. They trade automation for setup cost. Pick the one that matches where you are.

### Decision tree

```
Starting a new hub, one or two sub-repos?
  -> Path 1: Manual. Click through GitHub UI. Move on.

Onboarding a handful of sub-repos, comfortable with a CLI?
  -> Path 2: CLI-assisted. Run clearify init --hub --secret-mode=auto.

Operating a hub with 5+ sub-repos, care about rotation?
  -> Path 3: Terraform. Declare the repos, apply once, rotate in one place.
```

You can mix paths. Start with Manual on repo 1, graduate to Terraform when you have 5. The secret itself is identical: a PAT with `Contents: Write` on the hub repo. What differs is who writes it onto each sub-repo.

### Path 1: Manual (GitHub UI)

Lowest-ceremony path. For one-off onboarding.

1. Create a fine-grained PAT at https://github.com/settings/personal-access-tokens/new. Scope: `Contents: Read and write` on the hub repo only. Expiration: 90 days.
2. Copy the token to your secret manager (you reuse it for every sub-repo and for rotation).
3. In the sub-repo, Settings: Secrets and variables: Actions: New repository secret. Name `HUB_DISPATCH_TOKEN`, value the PAT.
4. Push a doc change. Confirm `Docs Trigger` runs green.

Stop using this path when you have added the same PAT to 3+ repos by hand. Switch to Path 3.

### Path 2: CLI-assisted (`clearify init --hub --secret-mode=auto`)

The CLI scaffolds config and workflow files, updates the hub registry, and writes the Actions secret on the sub-repo via the GitHub Secrets API (libsodium sealed-box encryption, handled internally).

Prerequisites (see [Installation](./installation.mdx#prerequisites-for-hub-mode)): either `CLEARIFY_GITHUB_CLIENT_ID` set to a GitHub OAuth App client ID (device flow), or a pasted PAT via `--hub-token`.

```bash
# Option A: OAuth device flow (recommended for humans)
export CLEARIFY_GITHUB_CLIENT_ID=Iv1.abc123
pnpm exec clearify init --hub --secret-mode=auto

# Option B: Pass a PAT directly, no OAuth App needed
pnpm exec clearify init --hub --hub-token $GITHUB_PAT --secret-mode=auto

# Interactive menu (default): choose auto/manual/skip at runtime
pnpm exec clearify init --hub
```

Flags:

- `--secret-mode <mode>`: `prompt` (default, interactive menu), `auto` (encrypt + PUT via Secrets API), `manual` (print UI instructions), `skip` (leave to Terraform).
- `--secret-pat <pat>`: PAT value to store as `HUB_DISPATCH_TOKEN`. Visible in `ps`; prefer `--secret-mode=prompt` for a hidden input.
- `--hub-token <pat>`: PAT used for GitHub API calls (registry write, secret write). Use this when `CLEARIFY_GITHUB_CLIENT_ID` is not set.
- `--rotate-secret`: overwrite an existing `HUB_DISPATCH_TOKEN` instead of skipping.

The CLI prompts for the hub repo, authenticates (device flow or the passed `--hub-token`), adds a `HubProject` entry to the hub's `clearify.data.json` (a project the hub already lists is left exactly as it is), writes `.github/workflows/docs-trigger.yml` (and `clearify.config.ts` only when there is none; it gets no `hubProject` block, add that yourself), and (unless `--secret-mode=skip`) provisions `HUB_DISPATCH_TOKEN` on the sub-repo.

Stop using this path when you operate a hub with 5+ sub-repos and need atomic rotation. Switch to Path 3.

### Path 3: Terraform (`github_actions_secret`)

Recommended for 5+ sub-repos or any operator who cares about rotation correctness. One Terraform deployment declares every sub-repo, one `terraform apply` writes the same secret value to all of them.

Example, in your infrastructure repository (say `hub-dispatch/github.tf`):

```hcl
locals {
  hub_repos = toset(["example-shop", "example-ledger", "example-mail"])
}

resource "github_actions_secret" "hub_dispatch_token" {
  for_each        = local.hub_repos
  repository      = each.value
  secret_name     = "HUB_DISPATCH_TOKEN"
  plaintext_value = var.hub_dispatch_token
}
```

`var.hub_dispatch_token` comes from your secret manager (Infisical, Vault, etc).

Onboarding a new sub-repo:

1. Run `clearify init --hub --secret-mode=skip` in the new project. Config and workflow written.
2. Add the new repo name to `local.hub_repos` in the Terraform file.
3. Apply:
   ```bash
   cd hub-dispatch
   terraform apply
   ```
4. The new repo now has `HUB_DISPATCH_TOKEN`. Dispatch will fire on the next doc push.

Commit the Terraform change in the same PR as the sub-repo's config, so the pipeline turns on and the infra is in sync in one reviewable unit.

## Rotation

The PAT in `HUB_DISPATCH_TOKEN` is long-lived write access to the hub repo. Treat it like any production secret: rotate every 90 days, and immediately if a sub-repo is archived, transferred, or forked to an untrusted party.

### General flow

1. Create a new PAT with the same permissions (`Contents: Write` on the hub repo).
2. Update it everywhere (see per-path instructions).
3. Verify: push a doc change on one sub-repo, confirm the hub's `Deploy Docs` run fires.
4. Revoke the old PAT at https://github.com/settings/personal-access-tokens.

### Per-path rotation

- **Path 1 (Manual):** update the secret on each sub-repo by hand. Painful above 2 repos. Migrate to Path 3 before your first rotation.
- **Path 2 (CLI-assisted):** in each sub-repo, run `clearify init --hub --secret-mode=auto --rotate-secret` and paste the new PAT when asked. It writes the new value through the Secrets API, keeps the hub's entry for the project as it is, and skips local files that exist. Faster than Path 1, still per repo.
- **Path 3 (Terraform):** update the PAT value in your secret manager, run `terraform apply` in its folder. Every sub-repo in `local.hub_repos` gets the new value atomically.

This is the core reason Path 3 exists. A 10-repo hub goes from a 20-minute manual rotation to a 30-second apply.

## Troubleshooting

### Which provisioning path am I on?

Before debugging the dispatch, identify how the secret got onto the sub-repo. Different paths fail differently.

- Check your Terraform (the `hub-dispatch` example above, or wherever yours lives). If the sub-repo is in `local.hub_repos`, you are on Path 3. Debug by running `terraform plan` and checking for drift.
- Check your shell history (or ask the person who onboarded the repo) for `clearify init --hub --secret-mode=auto`. If it was used, you are on Path 2.
- Otherwise, you are on Path 1. The secret was clicked in by hand. Go to Settings: Secrets and variables: Actions on the sub-repo and confirm `HUB_DISPATCH_TOKEN` is listed.

Common mode of failure per path:
- Path 1: the operator forgot to add the secret after running `clearify init --hub`. Symptom: the `Docs Trigger` run fails with 401.
- Path 2: OAuth token expired or the OAuth App lost `repo` scope. Symptom: re-running `clearify init --hub --secret-mode=auto --rotate-secret` errors on the secret-write step.
- Path 3: the repo name is missing from `local.hub_repos` or the apply was never run. Symptom: secret is simply absent.

### "My docs don't appear on the hub"

Walk the pipeline from the bottom up:

1. **Did the sub-repo dispatch fire?** Open the sub-repo's Actions tab. The `Docs Trigger` workflow should have a green run for the commit that changed docs. If it's missing, check that your changes actually match the path filter (`docs/**` or `clearify.config.ts`). If it's red, the most common cause is `HUB_DISPATCH_TOKEN` missing or expired.

2. **Did the hub receive it?** Open the hub repo's Actions tab. Look for a `Deploy Docs` run triggered by `repository_dispatch` right after your sub-repo's dispatch. If nothing shows up and the sub-repo's run is green, check that the hub's workflow listens for `repository_dispatch` with the type `docs-update`; a bad token fails the sub-repo's run instead (the generated workflow's curl uses `--fail-with-body`).

3. **Did the hub build succeed?** If the `Deploy Docs` run failed, check the step logs: a tab or nested project that cannot be cloned, or whose docs folder is missing or empty, fails the build with `Hub tab "<name>": <cause>`. Only a project marked `required: false` is left out with a warning instead.

4. **Check secret existence.** Go to the sub-repo's Settings: Secrets and variables: Actions. `HUB_DISPATCH_TOKEN` should be listed. If not, you forgot step 3 in the onboarding checklist (add the repo to `local.hub_repos` and apply).

### "Hub build fails for one project"

A tab or nested project with a `git` source is required by default, so a problem with it stops the build with a line like:

```
Build failed: Hub tab "Example Storage": Failed to clone remote repo ... Fix the source, or set "required": false on this hub project to build without it.
```

Common causes:

- **Ref doesn't exist.** Test with `git ls-remote <repo> <ref>` locally. If that returns empty, the branch, tag, or SHA in the registry is stale.
- **Private repo, no auth.** The build environment needs credentials. For public repos, this doesn't apply. For private ones, the hub workflow needs a deploy key or GitHub App token.
- **Path doesn't exist in the repo.** The message says `docs folder "..." is not in the clone`. Check that the sub-repo actually has `docs/public/` (or whatever `path` is set), and that every public section of its config lies inside that path.
- **No pages.** `has no .md or .mdx pages`: the folder exists but is empty, or holds only other files.

### "Stale docs after push"

Hub clones are cached in `node_modules/.cache/clearify-remote/<slug>/`. For floating refs like `main`, Clearify does a `git fetch origin <ref> --depth 1` on every build, so staleness should not happen in CI (CI starts from a fresh checkout anyway). Locally, if you're running `clearify dev` against hub config and something seems cached, blow the directory away:

```bash
rm -rf node_modules/.cache/clearify-remote
```

Pinned refs (40-char SHA or semver tag) skip the fetch step entirely and are treated as immutable. Change the `ref` field in the registry to invalidate.

### "The dispatch curl returned 401"

`HUB_DISPATCH_TOKEN` is missing, expired, or lacks `Contents: Write` on the hub repo. Rotate it (see [Rotation](#rotation)): for Path 3, update the value in your secret manager and run `terraform apply` again.

## Related

- [Configuration](./configuration.md) for the full `hub` config reference (manual project list, `hub.scan`, `HubProject` fields).
- [Getting Started](./getting-started.md) for `clearify init` basics without the hub flow.
