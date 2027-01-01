# Clearify: notes for agents

- **One check command:** `pnpm verify` runs the typecheck, the unit tests, the release-notes
  check, the build, `clearify check` on these docs (`pnpm check:docs`) and the end-to-end runs
  (`scripts/check-public-e2e.mjs`, which also builds a project fresh from `clearify init`, and
  `scripts/hub-build-e2e.mjs`).
  CI runs the same checks as four parallel jobs (`.github/workflows/verify.yml`) to stay under ten
  minutes; `HUB_E2E_PART=site`, `canary` or `baseline` runs one part of the hub run. Run the focused part
  locally before a push.
- Clearify is a public npm package and a public repository. Never write a client, partner or
  operator name into code, tests, docs, commit messages or pull request text; test fixtures use
  invented names.
- Plans live in `docs/plans/`, the roadmap in `ROADMAP.md` (generated from the Agentic OS, never
  edited by hand).
- **Release notes for users:** `docs/public/changelog.md` is the curated, user-facing changelog
  (what changed and what to do when upgrading, no internal detail). Every minor release gets a
  `## <major>.<minor> (date)` entry; `pnpm check:release-notes` fails without one. The root
  `CHANGELOG.md` is semantic-release's engineering log and is never published.
- **Hub canary before a release that changes hub behaviour.** Every merge to `main` publishes to
  npm once `verify.yml` passed on that commit (the release-gate step in `release.yml`), and hubs install the latest release on each deploy, so a stricter rule ships straight into
  their builds (2.7.1 refused a module config without `docsDir` and blocked a hub deploy). A pull
  request that changes a file listed in `HUB_PATHS` (`scripts/check-hub-canary-note.mjs`: the
  files that decide which pages a hub builds, refuses or renames) runs
  `pnpm build && pnpm hub-canary --hub <a real hub checkout> --ref origin/main` first (with
  `--prebuild '<command>'` when the hub's CI generates pages before its build; for the suite hub
  `--prebuild 'python3 scripts/build-changelog.py clearify.data.json docs/public/changelog.md'`) and pastes
  the canary's last line into the description after `Hub canary:`. The canary builds that hub
  with the candidate and with the Clearify the hub pins (each snapshot installs from the hub's
  lockfile, with a fresh clone cache, nothing written into the checkout), fails on a build or `check --public` failure, and fails on a page
  the pinned release builds but the candidate drops (unless `--allow-removed '<why>'`). It also
  fails on an internal link (`href` or `src`) that names no built page or file but works with the
  pinned release; links broken with both are listed as content for the hub to fix. When no
  baseline builds, every broken link fails. Its summary says
  when no comparison was possible. CI fails such a pull request without the line. The canary
  stays a local pre-release aid on purpose: this public repository holds no credential for a
  private hub (decided 2026-12-15). The gate for a hub is its own pull request that bumps its
  pinned Clearify, whose run builds the whole hub before merge.
