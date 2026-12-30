---
title: Troubleshooting
description: The messages Clearify prints when something is wrong, what each means and what to do
order: 9
summary: The common Clearify errors and warnings, quoted as printed, with their cause and the fix, for the dev server, the build, the checks, hub tabs and the API reference.
type: documentation
tags: [clearify, troubleshooting, errors]
projects: [clearify]
---

# Troubleshooting

Each entry quotes the message as Clearify prints it, with names in angle brackets standing for your own values.

## Links

**`<page>: the link "<url>" names no page or file of this site; it is left as written.`**
A relative link points at a page or file that does not exist. The page still builds, with the link as written, so it will lead nowhere. Fix the path; `clearify check` lists every such link with its line and, where a page of a similar name exists, a suggestion. A missing image is reported as `<page>: the image "<url>" names no file; it is left as written.`

**`Found <n> broken link(s):`** (from `clearify check`)
The list below it gives each file, line and link. The command exits `1`, so continuous integration (CI) stops until they are fixed.

**`Found <n> unknown HTML-like tag(s) in prose:`** (from `clearify check`)
A page wrote something like `<company>` as a placeholder in running text. The page reads it as an HTML element and drops the text up to the next `>` (or fails to compile). Put the placeholder in a code span (`` `<company>` ``) or write `&lt;company&gt;`. Code spans, fenced code, comments, links in angle brackets and real HTML elements are not reported. The command exits `1`.

**`<page>: the link "<url>" needs a hub: build it in a hub, or set hubProject.hubUrl. It is left as written.`**
A `module:` link only has an address inside a hub. In a project's own site, set `hubProject.hubUrl` (see [Configuration](./configuration.md)) so the link goes to the hub.

**`<page>: the link "<url>" names no module of this hub (modules: <names>); it is left as written.`**
The part after `module:` must be the base path of a hub tab, as listed.

## Configuration

**`clearify.data.json is not a valid Clearify config: <issues>`**
The file the [admin panel](./admin-panel.md) writes has a value of the wrong shape; the issues name the field. Fix it there or in the file.

**`Duplicate section basePath: "<path>"`**
Two sections use the same base path, so their pages would collide. Give each its own.

**`clearify build --internal: <problem>`**
The internal build would write somewhere it must not. `internal.outDir` must not be, contain or sit inside the public `outDir`, a docs folder, or be or contain the project folder. Point it at its own folder.

## Hub tabs

**`Hub tab "<name>": Failed to clone remote repo "<repo>" (ref: <ref>): <reason>. Fix the source, or set "required": false on this hub project to build without it.`**
The build could not fetch a project's docs: a wrong repository address, a branch that does not exist, no access (a private repository needs credentials for `git`), or the network. A tab is required by default so a site is never published with a product silently missing. If the build should go on without it, set `"required": false`; it is then left out with a warning.

**`Hub tab "<name>": docs folder "<folder>" of section "<label>" has no .md or .mdx pages. ...`**
The clone worked, but the folder holds no pages. Check `source.path` (default `docs/public`) and the project's sections.

**My docs do not appear on the hub.** See the troubleshooting section of the [hub model](./hub-model.md#troubleshooting), which walks the pipeline from the project's push to the hub's deploy.

## Before deploying

**`<n> page(s) in <outDir> come from no public section:`** (from `clearify check --public`)
The built output holds pages from a draft section or from outside any section, which must not be published. Usually the internal build was written to the public folder, or an old build is still in it: delete `outDir`, build again, and check again.

**``<outDir> does not exist. Run `clearify build` first, then `clearify check --public`.``**
`check --public` checks built output, so it runs after the build.

**`<n> blocked term match(es) in <n> file(s):`** (from `check --public --deny-file`)
A built file contains a term from your deny list. The output names the file and the list entry, never the matched text, so it is safe in a public log.

## API reference

The reference page generated from an OpenAPI spec (the standard description of an HTTP application programming interface, or API).

**`... not found.`**, **`... is not valid JSON`**, **`... has no "paths" object, so it is not an OpenAPI document.`**
The `openapi.spec` path is relative to the project folder (in a hub tab: to its docs folder) and must name an OpenAPI document in JSON. For a NestJS application, `clearify openapi:generate` writes one; see the [command line](./cli.md#clearify-openapigenerate).

## Dev server

**`Port 4747 is in use, trying another one...`**
Another process holds the port, so the dev server takes the next free one and prints its address. Pass `--port` or set `port` in the config for a fixed one.

**A page edit does not show.** Saving a page reloads it. A change to `clearify.config.ts` needs a restart of `clearify dev`.
