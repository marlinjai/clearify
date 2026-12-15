/**
 * The document title of a page: "<page title> | <site name>", or the site name
 * alone when the page has no title or its title is the site name (a home page
 * titled like the site must not read "Lumitra Docs | Lumitra Docs").
 */
export function pageTitle(title: string | undefined, siteName: string): string {
  const t = title?.trim();
  if (!t || t.toLowerCase() === siteName.trim().toLowerCase()) return siteName;
  return `${t} | ${siteName}`;
}
