---
title: Public and internal documentation, kept apart by construction
summary: >
  After the email editor docs site published its internal roadmap and changelog (client name, mail
  provider, an operator's address), this plan sets how Clearify sites separate public from internal
  documentation. The public site is built from an allow list only (shipped in Clearify 2.3.0), internal
  docs are read on an access-protected surface, public changelogs are curated pages rather than the
  engineering log, and continuous integration fails a build that would publish a deny-listed name or a
  file outside the declared public sections. Four decisions are Marlin's; the rest is decided here.
type: plan
status: draft
date: 2026-12-13
tags: [clearify, docs, security, leak-prevention, changelog, roadmap, cloudflare-pages]
projects: [clearify, email-editor, receipt-ocr-app, erp-suite]
---

# Public and internal documentation, kept apart by construction

## 0. Terms

- **Public site**: a Clearify build deployed to Cloudflare Pages on a public address (docs.lumitra.co, docs.email-editor.lumitra.co, docs.receipts.lumitra.co, clearify.lumitra.co).
- **Internal docs**: design docs, plans, runbooks, decision records, roadmaps, the engineering changelog. Today they live in each repository under `docs/internal/`, `docs/plans/`, `ROADMAP.md` and `CHANGELOG.md`.
- **Allow list**: the public site contains only what was explicitly declared public. The opposite, a deny list, publishes everything except what was marked private.
- **Asset retention**: Cloudflare Pages keeps serving a file that was removed from a deployment for up to a week, per data centre, when the new deployment has nothing at that path. A cache purge does not clear it.
- **Agentic OS** (Lumitra OS, os.lumitra.co): Marlin's own platform, tenant-bounded, where roadmaps are moving (plan `knowledge-base/docs/plans/2026-12-13-roadmap-in-agentic-os.md`).

## 1. What happened and what is already fixed

Clearify published every site's root `ROADMAP.md` and `CHANGELOG.md` as `/roadmap` and `/changelog`, with no option to switch it off. On docs.email-editor.lumitra.co that exposed the pilot client, its current mail provider, a partner workspace id and an operator's full name and street address. It was republished on every docs deploy, last on 2026-12-13 15:36.

Fixed on 2026-12-13:

| Change | Where |
|---|---|
| `includeChangelog` / `includeRoadmap`, both default `false`: nothing outside the declared sections is published unless a site opts in. One resolver feeds build, dev server, search, sitemap, `llms.txt` and `clearify check`. | clearify#10, released as 2.3.0 |
| Email editor: stopgap, then bump to 2.3, then redirects for the retired paths (asset retention). | email-editor #366, #368, #369 |
| Receipts docs: bump to 2.3 plus redirects. | receipt-ocr-app #266 |
| Hub (docs.lumitra.co): rebuilt on 2.3 (its workflow installs the latest Clearify), plus redirects. | ERP-suite #9 |
| Old Pages deployments of email-editor-docs, each reachable at its own hash address with the old pages, deleted. | Cloudflare Pages |

What is not fixed by any of that, and is the reason for this plan: the separation still depends on each repository's folder layout and on nobody putting a client name in `docs/public/`. One such case exists today (section 6, decision D4).

## 2. How leading teams do it (research, 2026-12-13)

Sources are linked inline; anything marked "inference" is not stated by the source.

**Two physical stores, sync in one direction.** GitHub's docs are authored in a private `github/docs-internal` repository and mirrored to the public `github/docs`, so unreleased work stays private ([GitHub blog](https://blog.github.com/news-insights/company-news/how-we-open-sourced-docs-github-com/)). AWS authors on internal systems and in 2023 archived its public GitHub docs mirrors, because the manual sync was the expensive part ([AWS News Blog](https://aws.amazon.com/blogs/aws/retiring-the-aws-documentation-on-github/)). Internal writing (Amazon's six-page memos) never enters that pipeline.

**Public by default needs a classification and an internal home.** GitLab's handbook is public by default, with written "internal" and "limited access" categories (customer information, pricing changes, legal, unremediated security issues) and a separate internal handbook site ([GitLab confidentiality levels](https://handbook.gitlab.com/handbook/communication/confidentiality-levels/)). Oxide's design documents (Requests for Discussion, RFDs) carry a per-document visibility, and non-public ones require sign-in ([Oxide RFD 1](https://rfd.shared.oxide.computer/rfd/0001)).

**Hidden is not private.** Mintlify states hidden pages "are not private" ([Mintlify](https://mintlify.com/docs/organize/hidden-pages)); Docusaurus `unlisted` pages ship to production, only `draft` pages do not ([Docusaurus](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs)). Only leaving content out of the build, or authentication, protects anything.

**Public docs are structured by audience.** Medusa builds separate apps for developer docs, resources, API reference, UI and user guide, generates reference pages from source, and runs Vale (a prose linter) on every docs pull request ([Medusa contribution guide](https://docs.medusajs.com/learn/more-resources)). Stripe built Markdoc so writers author content and engineers build validated components, with schema validation in continuous integration (CI) ([Stripe](https://stripe.dev/blog/markdoc)). Apple's DocC documents public symbols by default; internal symbols need an explicit flag ([Apple forums](https://developer.apple.com/forums/thread/681858)).

**Public changelogs and roadmaps are curated products.** Stripe's changelog is per API version with "breaking change" and product columns, written for an integrator deciding whether to upgrade ([Stripe changelog](https://docs.stripe.com/changelog)). Keep a Changelog: "Don't let your friends dump git logs into changelogs" ([keepachangelog.com](https://keepachangelog.com/en/1.1.0/)). GitHub's public roadmap is a separate repository with release phases and a legal disclaimer that it is no commitment ([github/roadmap](https://github.com/github/roadmap)). Inference: a public roadmap is a filtered, disclaimed projection of the internal one, never a copy of the file.

**Leaks come from automation.** Google's internal Search API docs were pushed to a public repository by a bot in 2024 ([The Register](https://www.theregister.com/2024/05/29/internal_google_search_documents/)); ours came from a build step that published two files nobody declared. The safeguards teams use: an allow list for what is built, a deny-list linter (Vale's `existence` rule at level `error`, [Vale](https://docs.vale.sh/checks/existence)), secret scanning (gitleaks, [gitleaks](https://github.com/gitleaks/gitleaks)), and human review of public docs.

Not found in credible sources: how Framer, Canva and Apple author their public docs internally. Canva's engineering blog only says design docs live in a shared Google Drive folder ([Canva](https://www.canva.dev/blog/engineering/how-we-get-things-done/)).

## 3. The model for Marlin's repositories

1. **The public site is built from an allow list.** Only `docs/public/**` (sections without `draft: true`) and root files a site explicitly opts into. This is Clearify's default since 2.3.0, and the hub clones only `docs/public` of each project. Draft sections are never built for production; a `status: draft` page in a public section is not shipped either.
2. **Internal docs stay docs-as-code in the repository** (`docs/internal/`, `docs/plans/`), next to the code they describe, so agents read them offline. They are read on an access-protected surface (decision D1), never on the public site.
3. **The roadmap lives in the Agentic OS**, already decided in the roadmap plan above; `ROADMAP.md` becomes its generated copy. It is never a public page. A public roadmap, if a product wants one, is a short hand-written page in `docs/public/` with a "not a commitment" line.
4. **The root `CHANGELOG.md` is the engineering log** (semantic-release output, internal detail). A product with outside readers gets a curated `docs/public/changelog.md` written for users (decision D3).
5. **A leak check runs in CI on the built output** (section 4), so the safeguard does not depend on the folder layout being right.

## 4. Safeguards (decided here, say so if you disagree)

Each protection names who it protects against, per the global rule.

| Safeguard | Protects against | Build |
|---|---|---|
| Allow-list build (shipped, 2.3.0) | An agent or a release step adding a root file or folder that becomes public by accident (this incident). | Done. |
| `clearify check --public`: fails when the built `docs-dist` contains a route whose source file is outside a non-draft section. | A future Clearify feature or config change reintroducing a deny-list path. | Clearify, one branch. |
| Deny-list scan of the built output: case-insensitive match of client names, partner names, operator names, internal hostnames (Tailscale, admin domains) in every emitted file, including the search index, sitemap and `llms-full.txt`. Fails the docs deploy. | A person or agent writing a client or operator name into a public page. | Clearify `check --public --deny-file <path>`; each docs workflow runs it before `wrangler pages deploy`. |
| The deny list itself lives outside the repositories, in Infisical (one secret holding the term list, read by the existing docs-deploy machine identity), because several of these repositories are public on GitHub and a list of client names is itself a leak. | The deny list leaking the names it guards. | infra (Terraform for the secret path), docs workflows. |
| gitleaks over `docs/public` in the docs workflow. | Tokens or keys pasted into a public page. | Docs workflows. |
| Retired routes: a Clearify `redirects` option written to `_redirects`, replacing the three hand-written workflow steps from 2026-12-13. Removing a page from a public site also deletes the old Pages deployments that still carry it. | Asset retention and hash-address deployments keeping a removed page online for a week or forever. | Clearify, plus a runbook line in `docs/public/deployment.md`. |
| `clearify init` scaffolds `docs/internal` as `draft: true` and writes no opt-in for root files (shipped in 2.3.0 as commented hints). | A new project starting with the unsafe layout. | Done. |

Not built, on purpose: per-page `public: true` flags (one more thing to forget; the folder is the allow list) and a separate private source repository per project (too heavy for a solo founder with about 15 repositories; GitHub's model fits a large docs team).

## 5. Phases

1. **Done 2026-12-13**: allow-list default, consumers bumped, redirects, old deployments deleted.
2. **Leak check** (one branch in Clearify, about 300 lines): `check --public`, deny-file scan, tests that seed a name into `docs/public` and into a draft section and assert the right one fails. Then one small pull request per docs workflow (email editor, receipts, hub, Clearify's own site) wiring it in with the Infisical term list.
3. **Redirects option** in Clearify, replacing the workflow steps; deployment runbook.
4. **Internal surface** per decision D1.
5. **Curated public changelogs** per decision D3.

## 6. Decisions for Marlin

**D1. Where do you read internal docs (design docs, plans, runbooks) in a browser?**
Today they are only readable in the repositories (GitHub or locally). The public sites can no longer show them.
- A. A second Clearify site per hub with the internal sections included, behind Cloudflare Access (sign-in with your account), for example internal.docs.lumitra.co. Cheap to build (about a day), works now, same look as the public docs. Cost: one more site to keep. Note: Access must be its own application on the custom domain, and the `*.pages.dev` address needs protecting too.
- B. Render them inside the Agentic OS, per project, next to the roadmap that is moving there. Best long term (one place, tenant-bounded access, phone-friendly), but it is new product work in the Agentic OS.
- C. Nothing: read them in the repository.
- **Recommendation: A now, B later** when the Agentic OS gets a documents view; A is reversible and B can replace it without moving any files.

**D2. Seven repositories are public on GitHub, so their internal notes are public there no matter what the docs sites do.** Public: receipt-ocr-app, storage-brain, framer-clone (Lumitra Sites), data-table, analytics-platform, brain-core, clearify. Private: email-editor, ERP-suite, auth-brain, lumitra-studio. Each public one carries `docs/internal`, `docs/plans`, `ROADMAP.md` and `CHANGELOG.md`.
- A. Run the deny-list scan (phase 2) over those repositories first, then decide per repository; a repository with client or operator details goes private or has the notes moved out.
- B. Make every repository that is not meant as open source private now.
- C. Keep them public as they are.
- **Recommendation: A**, because it answers the question with evidence and touches nothing until you have seen the result. Whether these are open source products is your call, which is why this is a question.

**D3. Should products with outside readers get a curated public changelog?**
Example: the email editor's users would see "June: scheduled sends, breaking: none" instead of commit-level notes naming clients.
- A. Yes, for the email editor, Clearify and Storage Brain (the ones with outside users or a published software development kit, SDK); a hand-written `docs/public/changelog.md` updated at release.
- B. No public changelog for now.
- **Recommendation: A for Clearify and the Storage Brain SDK** (npm users read release notes) **and B for the email editor until it has outside users.**

**D4. The email editor's public docs name ŌPUNTIA.**
`docs/public/mail-contract.md` uses ŌPUNTIA as the example client in five places (for example `"app": "ŌPUNTIA website"`). It is live on docs.email-editor.lumitra.co today. This was not part of the roadmap and changelog leak and was left untouched.
- A. Replace it with a neutral example ("Example Shop website").
- B. Keep it: the relationship with ŌPUNTIA is public and you are fine naming it.
- **Recommendation: A**, because public docs should not depend on a client relationship staying public, and an example name loses nothing.
