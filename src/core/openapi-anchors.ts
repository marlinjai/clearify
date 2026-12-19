/**
 * The address of an operation in an API reference, one rule for the page's
 * cards, the sidebar and search: `tag/<tag>/<method><path>`, the hash Scalar
 * uses, with `{` and `}` of path parameters removed.
 */
export function operationAnchorId(tag: string, method: string, path: string): string {
  const slug = `${method.toLowerCase()}${path.replace(/[{}]/g, '')}`;
  return `tag/${encodeURIComponent(tag)}/${slug}`;
}

/** The anchor of a tag's group of operations. */
export function tagAnchorId(tag: string): string {
  return `tag/${encodeURIComponent(tag)}`;
}
