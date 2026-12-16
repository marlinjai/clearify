export interface Crumb {
  label: string;
  path: string;
  isLast: boolean;
  /** Whether a page exists at `path`; a folder without one is shown, not linked. */
  linked: boolean;
}

function toTitleCase(str: string): string {
  return str.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * The breadcrumb trail of a path. Each step is labelled with the title of the
 * page at that path (its frontmatter title), else the label of the section
 * whose base path it is, else its path segment in title case. A step links
 * only when `pagePaths` has a page at its path.
 */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // a malformed escape such as "100%"
  }
}

export function breadcrumbsFor(
  pathname: string,
  titleByPath: ReadonlyMap<string, string>,
  sectionLabelByPath: ReadonlyMap<string, string> = new Map(),
  pagePaths: ReadonlySet<string> = new Set(titleByPath.keys()),
): Crumb[] {
  const segments = pathname.split('/').filter(Boolean);
  return segments.map((segment, i) => {
    const path = '/' + segments.slice(0, i + 1).join('/');
    const label = titleByPath.get(path) ?? sectionLabelByPath.get(path) ?? toTitleCase(safeDecode(segment));
    return { label, path, isLast: i === segments.length - 1, linked: pagePaths.has(path) };
  });
}
