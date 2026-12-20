/**
 * Where a page's Markdown copy is published: `<route>.md`, and `/index.md`
 * for the site's home. Its own module, so the page link does not bring the
 * Markdown parser into the browser bundle.
 */
export function markdownCopyPath(routePath: string): string {
  const route = routePath.replace(/\/+$/, '');
  return route === '' ? '/index.md' : `${route}.md`;
}

/**
 * The link to a page's copy, the same on the server (which renders the route
 * as written) and in the browser (whose address is percent-encoded), so the
 * pre-rendered link and the hydrated one match.
 */
export function markdownCopyHref(url: string): string {
  let path = url;
  try {
    path = decodeURI(url);
  } catch {
    // not encoded as a URI: use it as it is
  }
  return encodeURI(markdownCopyPath(path));
}
