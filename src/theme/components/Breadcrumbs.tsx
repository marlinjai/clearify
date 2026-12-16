import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import routes from 'virtual:clearify/routes';
import sections from 'virtual:clearify/navigation';
import { breadcrumbsFor } from '../breadcrumbs.js';
import { matchPageRoute } from '../route-match.js';

const titleByPath = new Map<string, string>(
  routes.filter((r) => r.frontmatter?.title).map((r) => [r.path, r.frontmatter.title as string]),
);
const sectionLabelByPath = new Map<string, string>(sections.map((s) => [s.basePath, s.label]));
const pagePaths = new Set<string>(routes.map((r) => r.path));

export function Breadcrumbs() {
  const location = useLocation();
  const pathname = location.pathname;

  // Don't show breadcrumbs on the root page, or on an address that is no
  // page (the not-found page, also pre-rendered as 404.html)
  if (pathname === '/') return null;
  if (!matchPageRoute(routes, pathname)) return null;

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const crumbs = breadcrumbsFor(pathname, titleByPath, sectionLabelByPath, pagePaths);

  return (
    <nav
      aria-label="Breadcrumb"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.375rem',
        fontSize: '0.8125rem',
        marginBottom: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <Link
        to="/"
        style={{
          color: 'var(--clearify-text-secondary)',
          textDecoration: 'none',
          transition: 'color 0.15s',
        }}
        className="clearify-breadcrumb-link"
      >
        Home
      </Link>
      {crumbs.map((crumb) => (
        <React.Fragment key={crumb.path}>
          <span
            style={{
              color: 'var(--clearify-text-tertiary)',
              userSelect: 'none',
              fontSize: '0.75rem',
            }}
          >
            /
          </span>
          {crumb.isLast ? (
            <span style={{ color: 'var(--clearify-text)', fontWeight: 500 }}>
              {crumb.label}
            </span>
          ) : !crumb.linked ? (
            // A folder with no page of its own: named, but not a dead link
            <span style={{ color: 'var(--clearify-text-secondary)' }}>{crumb.label}</span>
          ) : (
            <Link
              to={crumb.path}
              style={{
                color: 'var(--clearify-text-secondary)',
                textDecoration: 'none',
                transition: 'color 0.15s',
              }}
              className="clearify-breadcrumb-link"
            >
              {crumb.label}
            </Link>
          )}
        </React.Fragment>
      ))}

      <style>{`
        .clearify-breadcrumb-link:hover {
          color: var(--clearify-primary) !important;
        }
      `}</style>
    </nav>
  );
}
