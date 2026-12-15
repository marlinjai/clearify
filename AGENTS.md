# Clearify: notes for agents

- **One check command:** `pnpm verify` runs the typecheck, the unit tests, the build and the
  `check --public` end-to-end run (`scripts/check-public-e2e.mjs`). CI runs the same command
  (`.github/workflows/verify.yml`). Run the focused part locally before a push.
- Clearify is a public npm package and a public repository. Never write a client, partner or
  operator name into code, tests, docs, commit messages or pull request text; test fixtures use
  invented names.
- Plans live in `docs/plans/`, the roadmap in `ROADMAP.md` (generated from the Agentic OS, never
  edited by hand).
