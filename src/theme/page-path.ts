import { useLocation } from 'react-router-dom';

/**
 * A page path without its trailing slash. Static hosts serve `/guide` as
 * `/guide/`, while routes and the pre-rendered page use `/guide`; comparing
 * the raw address would mark no sidebar link as current, and the page would
 * not match its pre-rendered markup.
 */
export function pagePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/** The router location with `pathname` passed through pagePath. */
export function usePageLocation() {
  const location = useLocation();
  return { ...location, pathname: pagePath(location.pathname) };
}
