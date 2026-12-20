---
title: Internal docs behind a sign-in
description: Build a second site with your internal sections and serve it only to people who signed in
order: 8
summary: How `clearify build --internal` builds design docs, plans and runbooks into their own site, what it does to keep that site out of search engines, and the usual ways to put it behind a sign-in (Cloudflare Access, host password protection, an identity-aware proxy, an edge function calling your own login).
type: documentation
tags: [clearify, internal, security, deployment]
projects: [clearify]
---

# Internal docs behind a sign-in

Your public site is built from the sections you declared public. Design docs, plans and runbooks usually live in draft sections (`draft: true`, for example `docs/internal`) and are never part of `clearify build`. To read them in a browser, build them into a **second site** and serve that site only to people who signed in.

```bash
pnpm exec clearify build              # public site -> docs-dist/
pnpm exec clearify build --internal   # public + draft sections -> docs-dist-internal/
```

## What the internal build does

- Includes every section, draft ones too, with the same navigation and search.
- Writes to `internal.outDir` (default `./docs-dist-internal`). The build refuses an `internal.outDir` that is, contains or sits inside `outDir`, so a public deploy can never carry internal pages.
- Marks every page `noindex, nofollow`, writes a `robots.txt` that disallows everything, and writes no `sitemap.xml`.
- Writes no `llms.txt`, `llms-full.txt` or Markdown copies of pages unless you set `internal.llmsTxt: true`: they hold every page and are the easiest files to copy whole.
- Uses `internal.siteUrl` for canonical links, never your public `siteUrl`.
- Prints a reminder that the output must be served behind a sign-in.
- Leaves out any of your `headTags` that name an address (a canonical link, `og:url`, a robots tag), and never puts the `internal` options into the public site's scripts.

The config is shared with the public build, so it still needs a public `siteUrl` (or `generateLlmsTxt: false`).

```ts
export default defineConfig({
  siteUrl: 'https://docs.example.com',
  sections: [
    { label: 'Documentation', docsDir: './docs/public' },
    { label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true },
  ],
  internal: {
    siteUrl: 'https://internal-docs.example.com',
    // outDir: './docs-dist-internal',
    // llmsTxt: false,
  },
});
```

**Clearify adds no sign-in.** `noindex` keeps well-behaved search engines away; it does not stop anyone who knows the address. And a crawler that obeys `robots.txt` never fetches a page, so it never sees that page's `noindex`: send `X-Robots-Tag: noindex` from the gate as well, as the example below does. Who may read the site is decided by the host in front of it.

## Putting it behind a sign-in

Pick the one that matches where you deploy and who your readers are. Whatever you pick, it must cover **every file** of the site (the search index and scripts carry page text too) and **every address** the host gives the deployment, not only your custom domain.

| Option | Good for | Notes |
|---|---|---|
| [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) in front of a Cloudflare Pages project | Teams already on Cloudflare | Protect the custom domain and the `*.pages.dev` addresses. Free for small teams. |
| [Vercel deployment protection](https://vercel.com/docs/deployment-protection) or [Netlify password protection](https://docs.netlify.com/security/secure-access-to-sites/password-protection/) | A quick shared password or team login | Check that the plan you are on covers production deployments. |
| An identity-aware proxy such as [oauth2-proxy](https://oauth2-proxy.github.io/oauth2-proxy/) in front of any static server | Self-hosting, your own identity provider (Google, GitHub, OpenID Connect) | Serve `docs-dist-internal/` from a plain file server behind the proxy. |
| An edge function that calls your own login | Teams with their own sign-in service and session cookie | See the example below. |

### Example: a Cloudflare Pages Function calling your own login

Deploy `docs-dist-internal/` to its own Pages project and add `functions/_middleware.ts`. The `functions/` folder sits in the folder you run `wrangler pages deploy docs-dist-internal` from, never inside `docs-dist-internal/`: the next build empties that folder, and the site would then be served without the gate. A middleware runs before every file the project serves, on every address of the project, which a rule on the custom domain alone would not cover.

```ts
// functions/_middleware.ts
const LOGIN = 'https://login.example.com';
const SITE = 'https://internal-docs.example.com';

export const onRequest: PagesFunction = async (ctx) => {
  try {
    const url = new URL(ctx.request.url);
    // Only the custom domain carries the session cookie.
    if (url.origin !== SITE) return Response.redirect(`${SITE}${url.pathname}${url.search}`, 302);

    const verify = await fetch(`${LOGIN}/api/session`, {
      headers: { cookie: ctx.request.headers.get('cookie') ?? '' },
      signal: AbortSignal.timeout(3000),
    });
    if (verify.status === 401) {
      return Response.redirect(`${LOGIN}/login?return_to=${encodeURIComponent(url.href)}`, 302);
    }
    if (!verify.ok) return new Response('Sign-in service unavailable, try again shortly', { status: 503, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    const session = (await verify.json()) as { canReadInternalDocs?: boolean };
    if (session.canReadInternalDocs !== true) return new Response('No access to the internal docs', { status: 403, headers: { 'Cache-Control': 'no-store' } });

    const res = await ctx.next();
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'private, no-store');
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  } catch {
    // Fail closed: an error never serves the files.
    return new Response('Sign-in check failed', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
};
```

Rules worth keeping whatever your login is:

- **Fail closed.** A timeout or an error from the login service answers an error page, never the docs. Never call `passThroughOnException()`.
- **No shared caching.** Set `Cache-Control: private, no-store` on every response the gate lets through.
- **Mind the platform's own fallback.** On the Workers Free plan, Cloudflare can be set to serve the static files without running Functions once the daily Functions allowance is used up ("fail open"). Set the project to fail closed, or use a paid plan.
- **Keep the public check separate.** Never run `clearify check --public` against the internal output, and never point a public deploy at `docs-dist-internal/`.
