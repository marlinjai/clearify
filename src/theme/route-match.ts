import { matchRoutes } from 'react-router-dom';

export interface PageRouteEntry {
  path: string;
  component?: () => Promise<any>;
  frontmatter?: { title?: string; description?: string };
  redirectTo?: string;
}

/**
 * The page route an address shows, matched the way the router matches it
 * (a trailing slash, `/api/*` catch-alls), or undefined for an address that
 * is no page (the not-found page). Redirect entries are not pages.
 */
export function matchPageRoute<T extends PageRouteEntry>(routes: readonly T[], pathname: string): T | undefined {
  const pages = routes.filter((r) => r.component && !r.redirectTo);
  const match = matchRoutes(pages.map((r) => ({ path: r.path })), pathname);
  if (!match) return undefined;
  const path = match[match.length - 1].route.path;
  return pages.find((r) => r.path === path);
}
