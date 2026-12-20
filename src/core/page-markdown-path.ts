/**
 * Where a page's Markdown copy is published: `<route>.md`, and `/index.md`
 * for the site's home. Its own module, so the page link does not bring the
 * Markdown parser into the browser bundle.
 */
export function markdownCopyPath(routePath: string): string {
  const route = routePath.replace(/\/+$/, '');
  return route === '' ? '/index.md' : `${route}.md`;
}
