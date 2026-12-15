---
title: Public and internal documentation, kept apart by construction
summary: >
  After the email editor docs site published its internal roadmap and changelog (client name, mail
  provider, an operator's address), this plan sets how Clearify sites separate public from internal
  documentation. The public site is built from an allow list only (shipped in Clearify 2.3.0), internal
  docs are read on an access-protected surface, public changelogs are curated pages rather than the
  engineering log, and continuous integration fails a build that would publish a deny-listed name or a
  file outside the declared public sections. Marlin decided D1 on 2026-12-14 (the internal site is gated
  by auth-brain, section 7) and D2 to D4 on 2026-12-15 (scan the public repositories first, curated
  changelogs for Clearify and the Storage Brain SDK, a neutral example client); the rest is decided here.
type: plan
status: completed
date: 2026-12-13
tags: [clearify, docs, security, leak-prevention, changelog, roadmap, cloudflare-pages, auth-brain]
projects: [clearify, email-editor, receipt-ocr-app, erp-suite, auth-brain]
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

1. **The public site is built from an allow list.** Only `docs/public/**` (sections without `draft: true`) and root files a site explicitly opts into. This is Clearify's default since 2.3.0, and the hub clones only `docs/public` of each project. Draft sections are never built for production. A page's own `status` (the document lifecycle field) does not change what is published: the folder is the allow list, and the internal build must show draft plans (corrected 2026-12-15; an earlier version said a `status: draft` page was left out, which Clearify never did).
2. **Internal docs stay docs-as-code in the repository** (`docs/internal/`, `docs/plans/`), next to the code they describe, so agents read them offline. They are read on a second, internal Clearify site gated by auth-brain (decision D1, section 7), never on the public site.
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
| The deny list itself lives outside the repositories, in Infisical (one secret holding the term list, read by the existing docs-deploy machine identity), because several of these repositories are public on GitHub and a list of client names is itself a leak. | The deny list leaking the names it guards. | Done 2026-12-15: secret `DOCS_DENY_TERMS` in Infisical project Infrastructure, `prod`, folder `/ci-cd/docs-deploy`, which the docs-deploy identity already reads, so no Terraform change. One entry per line, `<category>:<term>` (a plain term, matched case-insensitively with diacritics and `ß` folded) or `<category>:re:<regex>`; categories `client`, `partner`, `operator`, `host`. Reports name the entry's number and category, never the term. |
| gitleaks over `docs/public` in the docs workflow. | Tokens or keys pasted into a public page. | Docs workflows. |
| Retired routes: a Clearify `redirects` option written to `_redirects`, replacing the three hand-written workflow steps from 2026-12-13. Removing a page from a public site also deletes the old Pages deployments that still carry it. | Asset retention and hash-address deployments keeping a removed page online for a week or forever. | Clearify, plus a runbook line in `docs/public/deployment.md`. |
| `clearify init` scaffolds `docs/internal` as `draft: true` and writes no opt-in for root files (shipped in 2.3.0 as commented hints). | A new project starting with the unsafe layout. | Done. |

Not built, on purpose: per-page `public: true` flags (one more thing to forget; the folder is the allow list) and a separate private source repository per project (too heavy for a solo founder with about 15 repositories; GitHub's model fits a large docs team).

## 5. Phases

1. **Done 2026-12-13**: allow-list default, consumers bumped, redirects, old deployments deleted.
2. **Leak check** (one branch in Clearify, about 300 lines): `check --public`, deny-file scan, tests that seed a name into `docs/public` and into a draft section and assert the right one fails. Built 2026-12-15 together with `pnpm verify` (typecheck, unit tests, build, the end-to-end run) as Clearify's first CI check. Then one small pull request per docs workflow (email editor, receipts, hub, Clearify's own site) wiring it in with the Infisical term list.
3. **Redirects option** in Clearify, replacing the workflow steps; deployment runbook.
4. **Internal surface** per decision D1 and section 7: one branch in Clearify (the generic internal build and the "behind a sign-in" docs page), one in auth-brain (the gate in the SDK, the host on the sign-in allow list, the app grant), then one in the hub (the internal build and its Pages project). Not started until this plan update is merged.
5. **Curated public changelogs** per decision D3.

Progress (2026-12-15): phase 2 done (Clearify 2.4.x `check --public`; the email editor, receipts and hub docs workflows run it with the Infisical list and gitleaks, also on pull requests); phase 3 done (Clearify 2.5 `redirects`); phase 5 done (release notes for Clearify and the Storage Brain SDK, enforced at release); phase 4 done: Clearify 2.6 `build --internal` released; the gate released as `createStaticSiteGate` in `@marlinjai/auth-brain-sdk` 2.1.0 (auth-brain#282); the hub's internal build deployed to internal-docs.lumitra.co, every deploy followed by a check that each address answers only through the gate; every hub source contributes its internal sections, nested under its tab.

**Marlin's yes of 2026-12-15 to the production steps of the internal site**, carried out the same day: the app `internal-docs` granted to Lumitra's company and its workspace "Internal docs" created in production auth-brain; the Cloudflare Pages project `internal-docs` created with `fail_open = false` for production and preview, its custom domain internal-docs.lumitra.co and the CNAME in the lumitra.co zone (Terraform, marlinjai/infra `deployments/internal-docs`). The pinned company id is kept in Infisical (infrastructure project, `/ci-cd/docs-deploy`, `INTERNAL_DOCS_COMPANY_ID`), never in a repository. Rollback: `tfrun.sh destroy` in that Terraform directory, and revoking the grant.

Deviations from the visitor table below, decided while building (say so if you disagree): a request on `*.pages.dev` or a hash address gets a `302`, not a `301`, so no browser caches the redirect for good; the gate checks workspace membership before the second factor, so a person without access is refused at once instead of being sent through a step-up first.

## 6. Decisions for Marlin

**D1. Where do you read internal docs (design docs, plans, runbooks) in a browser?** Decided by Marlin on 2026-12-14, see section 7.
Today they are only readable in the repositories (GitHub or locally). The public sites can no longer show them.
- A. A second Clearify site per hub with the internal sections included, behind a sign-in gate. First proposed with Cloudflare Access; on Marlin's question "why not gate it through auth-brain, our own auth service?" the gate is auth-brain (section 7).
- B. Render them inside the Agentic OS, per project, next to the roadmap that is moving there. Best long term, but new product work in the Agentic OS.
- C. Nothing: read them in the repository.
- **Answer: A, gated by auth-brain**; B can replace it later without moving any files.

**D2. Seven repositories are public on GitHub, so their internal notes are public there no matter what the docs sites do.** Public: receipt-ocr-app, storage-brain, framer-clone (Lumitra Sites), data-table, analytics-platform, brain-core, clearify. Private: email-editor, ERP-suite, auth-brain, lumitra-studio. Each public one carries `docs/internal`, `docs/plans`, `ROADMAP.md` and `CHANGELOG.md`.
- A. Run the deny-list scan (phase 2) over those repositories first, then decide per repository; a repository with client or operator details goes private or has the notes moved out.
- B. Make every repository that is not meant as open source private now.
- C. Keep them public as they are.
- **Recommendation: A**, because it answers the question with evidence and touches nothing until you have seen the result. Whether these are open source products is your call, which is why this is a question.
- **Answer (Marlin, 2026-12-15): A.** The scan ran the same day over fresh clones of all seven repositories (current files per area and all of git history, counts only). Results went to Marlin through the coordinator, never into a repository or pull request. Hostnames and examples in current files were fixed where they were live on a public site or on npm; repositories whose plans or roadmap name a client wait for Marlin's per-repository call, because fixing current files leaves the names in git history. No visibility was changed by the scan.
- **Marlin's decision on the result (2026-12-15):** framer-clone, storage-brain and receipt-ocr-app are now private on GitHub (anonymous view answers 404); data-table, analytics-platform, brain-core and clearify stay public. framer-clone's current files still get the client names removed (roadmap, plans, a spec folder name), at low priority, because its contents may feed public docs later. The hub (docs.lumitra.co) clones the now private repositories with read-only deploy keys, added by the suite docs overhaul.

**D3. Should products with outside readers get a curated public changelog?**
Example: the email editor's users would see "June: scheduled sends, breaking: none" instead of commit-level notes naming clients.
- A. Yes, for the email editor, Clearify and Storage Brain (the ones with outside users or a published software development kit, SDK); a hand-written `docs/public/changelog.md` updated at release.
- B. No public changelog for now.
- **Recommendation: A for Clearify and the Storage Brain SDK** (npm users read release notes) **and B for the email editor until it has outside users.**
- **Answer (Marlin, 2026-12-15): A for Clearify and the Storage Brain SDK only**, a hand-written `docs/public/changelog.md` updated at release; none for the email editor.

**D4. The email editor's public docs name the pilot client.**
`docs/public/mail-contract.md` uses the pilot client as the example client in five places (for example as the `"app"` value of a JSON example). It is live on docs.email-editor.lumitra.co today. This was not part of the roadmap and changelog leak and was left untouched.
- A. Replace it with a neutral example ("Example Shop website").
- B. Keep it: the relationship with the client is public and you are fine naming it.
- **Recommendation: A**, because public docs should not depend on a client relationship staying public, and an example name loses nothing.
- **Answer (Marlin, 2026-12-15): A**, "Example Shop" (email-editor #385).

## 7. The internal docs site, gated by auth-brain (D1, decided 2026-12-14)

**What Marlin decided.** The internal Clearify site is not behind Cloudflare Access. It is gated by auth-brain, the shared Lumitra login at `auth.lumitra.co`, with the same session check every `lumitra.co` app uses: the shared session cookie (`lumitra_session`, set for all of `lumitra.co`) is verified against auth-brain on every request, the way the inbox does after amendment B2 of the hosted mailboxes build plan (the inbox uses the shared cookie and checks the company on every request). Only members of Lumitra's own company get in. Signed-out visitors go to the shared login and come back to the page they asked for.

Why this beats Cloudflare Access: one login and one member list for everything Lumitra runs, a person removed from the company loses the docs on their next request (no second list in Cloudflare to forget), and the second factor rule is the shared login's.

### How it is built

- **Two builds from one hub.** The public site stays exactly as it is (allow list, section 3). The internal site is a second build of the hub with the internal sections (`docs/internal`, `docs/plans`) included, deployed to its own Cloudflare Pages project at `internal-docs.lumitra.co`. It must sit under `lumitra.co`, or the browser never sends the shared cookie.
- **How the internal build is made.** Today the hub workflow clones only `docs/public` of each project, and Clearify drops `draft: true` sections from a production build (`src/node/build.ts`). Clearify has no `--config` flag; it reads `clearify.config.*` from the folder it runs in. So the internal build runs from its own folder in the hub (for example `internal/`) with its own config that declares the internal folders as ordinary sections, and its own clone step that also fetches `docs/internal` and `docs/plans`. Unverified until the build: whether that works without a Clearify change; if it does not, a small Clearify branch comes first. The internal build deploys only to the internal Pages project, in a separate workflow job whose deploy step names that project literally, never to a public project. The blocked-names scan does not run on it (the names are expected there); gitleaks does.
- **The gate is a Pages Function, not a zone Worker route.** A `functions/_middleware.ts` in the internal Pages project runs before every file it serves: pages, the search index, `llms.txt`, the sitemap, images. It runs on every address of that project too, including `*.pages.dev` and each old deployment's hash address, which a Worker bound to the custom domain would not cover. No `_routes.json` may exclude anything from it.
- **No credential for the check.** auth-brain's `/api/sessions/verify` takes only the visitor's cookie (read in code on 2026-12-14), so the internal Pages project holds no secret for the gate. The Software Development Kit (SDK) call has no timeout of its own, so the gate passes it a `fetch` with a 3 second limit.
- **The gate uses the shared login's package, not its own code.** The suite sign-in standard (`knowledge-base/standards/suite-app-sign-in.md`, rule 9) calls an app that reads auth-brain's verify endpoint with its own code a defect. `@marlinjai/auth-brain-sdk` already verifies a session from a Worker (`verifySession`, plain `fetch`, and it throws on an outage instead of answering "no session", read in code on 2026-12-14). What it lacks is the app-grant matching (`matchWorkspaces`, today only in `@marlinjai/auth-brain-nextjs`) and the login redirect. So the auth-brain branch adds a small static-site gate to the SDK, `createStaticSiteGate({ app, requireAmr })`, sharing that matching code rather than copying it, and the internal site's middleware is a few lines calling it. Unverified: whether the matching code imports anything Node-only; it moves only if it runs in the Workers runtime.
- **Membership is the gate, as for every app, and it is workspace membership.** The shared matching (`matchWorkspaces`, read in code on 2026-12-14) admits a session only through a workspace of a company that holds the app grant: a granted company with no workspace admits nobody. So auth-brain gets an app slug `internal-docs` granted to Lumitra's company, and Lumitra's company gets one workspace, "Internal docs". Company owners and admins are admins of it by inheritance; a plain company member is invited to that workspace directly (plain members never inherit, per the sign-in standard). No list of addresses in the site.
- **Lumitra's company is also pinned.** The gate is configured with Lumitra's company id and admits only memberships in that company, so a grant given to a client's company by mistake still opens nothing. Decided here (the coordinator's brief says "only members of Lumitra's own company", and the grant alone would rest on nobody ever granting it elsewhere), say so if you disagree.
- **Second factor required** (`requireAmr: ['mfa']`): the internal pages carry client names and an operator's street address, the reason for this plan. A session without a second factor is sent to the shared login's step-up page, then back. Decided here, say so if you disagree.
- **The host goes on the sign-in allow list.** auth-brain sends a person back after sign-in only to an `https` address on a registered app host (`safeReturnTo`). `internal-docs.lumitra.co` is registered with the app slug, or every sign-in would land on the portal instead of the page.
- **Fail closed at the platform level, not only in the code.** Cloudflare's Pages documentation (read 2026-12-14) says a project on the Workers Free plan can be set to "fail open" when its daily allowance of Functions requests (100,000) runs out, which serves the static files without running the gate. The internal project is set to "fail closed" (an error page instead), and the build checks that setting first; moving it to the paid Workers plan removes the daily limit altogether. The gate never calls `passThroughOnException`, and wraps its whole body so any exception answers the 503 page below, never the files. A `_headers` file does not apply to responses a Function returns, so the gate sets `Cache-Control` and `X-Robots-Tag` itself.
- **Freshness.** Verify answers may be cached in the isolate for 30 seconds at most, the same bound the shared cookie mode gives other apps, so a removed member is out within 30 seconds.

### Clearify itself stays free of any sign-in (decided 2026-12-14)

Clearify is a public npm package, and most people who use it for internal docs will have no Lumitra login and no `lumitra.co` address. So the auth-brain gate never goes into Clearify: it lives in `@marlinjai/auth-brain-sdk` and in the hub's internal Pages project, and Clearify does not depend on auth-brain. Clearify's part is generic and works for anyone:

- **Building an internal site is a Clearify feature**: a second build that includes the internal sections, writes into its own output folder, marks every page `noindex`, writes no sitemap and no `llms.txt` unless asked, and prints a warning that the output must be served behind a sign-in.
- **Who may read it is the host's job.** Clearify's documentation gets a page "Internal docs behind a sign-in" with the usual options: Cloudflare Access, Vercel or Netlify password protection, an identity-aware proxy (for example oauth2-proxy in front of any static host), or a small edge function calling the team's own login, with the Lumitra gate as the worked example.
- **Lumitra sites on another domain** (a customer's own domain) do not get the shared cookie, which is set only for `lumitra.co`. There the gate signs in through auth-brain's OpenID Connect provider instead, as the suite sign-in standard prescribes for off-domain apps (rule 2). Not built until such a site exists.

### Every path a visitor can take

| Situation | What the gate answers |
|---|---|
| Signed in, member of Lumitra's company, second factor done | The page, with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`, so no shared cache and no search engine ever holds it. |
| No cookie, or a cookie auth-brain does not recognise | `302` to `https://auth.lumitra.co/login?return_to=` plus the full address asked for; after sign-in the person lands on that page. |
| Session expired | The same as no cookie: auth-brain answers "no session", the gate sends the person to sign in and back. |
| Signed in without a second factor | `302` to the shared login's step-up page with the same return address. If the step-up comes back still without one, a `403` page says a second factor is required and links to the security settings, never a loop. |
| Signed in, but with no membership of the "Internal docs" workspace in Lumitra's company | `403` page: "Signed in as `name@example.com`, which has no access to Lumitra's internal docs", with links to switch account and to sign out. No redirect, so no loop. |
| auth-brain down, timing out (3 seconds) or answering an error | `503` page: "The sign-in service cannot be reached right now, so the internal docs are not shown. Try again in a minute", with `Retry-After` and `no-store`. Never the docs: the gate fails closed. |
| Request on `*.pages.dev` or a hash address | `301` to the same path on `internal-docs.lumitra.co`, where the cookie exists. A request that never reaches the custom domain is never served the docs. |
| Signing out | The shared sign-out ends the session everywhere; the next request on the internal site goes to the login. |

Agents keep reading the files in the repositories and are not affected.

### Tests and proof

- In the auth-brain branch: unit tests for each row of the table above against a stubbed verify endpoint (outage, timeout, expired, no grant, no second factor, granted), including a test that the outage path never calls the asset handler.
- After the internal site is deployed: a browser run on the automation profile signed in as a Lumitra member (page shown), signed out (login, then back to the same page), and a `curl` without a cookie on the custom domain, on `pages.dev` and on a hash address, each with no internal content in the body. The signed-in run needs a session with a second factor; if the automation profile has none, that one step goes to Marlin (a passkey or code only he can give).
- **Proven 2026-12-15** (browser runs, headless):
  - Signed in as a Lumitra member with a second factor (the automation profile): pages load with `private, no-store` and `noindex`, including the hub's internal pages and each source's plans and internal sections.
  - Signed out (a clean browser profile): the auth-brain login, with the page asked for as the return address; after sign-in, back on that page.
  - `*.pages.dev` and a deployment's hash address: `302` to the custom domain.
  - Signed in to another company, with a second factor (coordinator's decision, carried out the same day): a throwaway account was invited into a throwaway company with no `internal-docs` grant. Its password and authenticator secret were generated inside the browser and never printed. Its session carried `amr: ["mfa"]`, one company, not Lumitra, no grant. The home page, two plan pages, `llms.txt` and a `pages.dev` address all answered `403` "No access" with `private, no-store` and no docs content in the body. The company's organization was then deleted (immediate erasure, none left on a search), and the account's erasure was raised: its session died at once (verify answers `401`, the site sends it to the login) and the account is removed when the 14-day undo window ends on 2026-12-29. Nobody may sign in as it before then, because a sign-in cancels the erasure.

### Who each protection protects against

| Protection | Protects against |
|---|---|
| The gate on every file, every address of the project | Anyone on the internet reading internal pages, the search index or `llms-full.txt` by guessing a path or a deployment address. |
| Company membership with an app grant | A person with a Lumitra login who is not in Lumitra's own company (a client's user, for example). |
| Second factor | A stolen or guessed password of a member. |
| Fail closed on outage, `no-store` | A cache or an auth-brain outage serving the pages without a check. |

