import React, { useEffect, useState, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MDXProvider } from '@mdx-js/react';
import routes from 'virtual:clearify/routes';
import config from 'virtual:clearify/config';
import sections from 'virtual:clearify/navigation';
// @ts-expect-error virtual module
import adminEnabled from 'virtual:clearify/admin-enabled';
import { Layout } from '../theme/Layout.js';
import { NotFound } from '../theme/NotFound.js';
import { matchPageRoute } from '../theme/route-match.js';
import { mdxComponents } from '../theme/MDXComponents.js';
import { PageArticle } from './PageArticle.js';
import '../theme/styles/globals.css';

const AdminLayout = React.lazy(() => import('../theme/admin/AdminLayout.js'));
const AdminDashboard = React.lazy(() => import('../theme/admin/AdminDashboard.js'));
const ProjectsManager = React.lazy(() => import('../theme/admin/ProjectsManager.js'));
const SectionsManager = React.lazy(() => import('../theme/admin/SectionsManager.js'));
const SiteSettings = React.lazy(() => import('../theme/admin/SiteSettings.js'));

interface RouteEntry {
  path: string;
  component?: () => Promise<any>;
  frontmatter?: { title?: string; description?: string };
  redirectTo?: string;
  /** Written in Markdown: it has a copy at `<route>.md`. */
  markdown?: boolean;
}

/** Page modules loaded before the first render, keyed by their loader. */
const preloaded = new Map<() => Promise<any>, any>();

/**
 * Loads the module of the page at `pathname` before a pre-rendered page is
 * hydrated, so the first render in the browser shows the same article the
 * server rendered. Without it the first render is empty, React reports a
 * hydration mismatch and redraws the whole page.
 */
export async function preloadPage(pathname: string): Promise<void> {
  const route = matchPageRoute(routes as RouteEntry[], pathname);
  if (route?.component) preloaded.set(route.component, await route.component());
}


/** How long a placed anchor target is held after the last correction, and at most. */
const SETTLE_MS = 1500;
const SETTLE_MAX_MS = 4000;

function PageWrapper({ loader, fallbackFrontmatter, markdown }: { loader: () => Promise<any>; fallbackFrontmatter: any; markdown?: boolean }) {
  const location = useLocation();
  const [page, setPage] = useState<{ Component: React.ComponentType; fm: any; links?: Record<string, string> } | null>(() => {
    const mod = preloaded.get(loader);
    return mod ? { Component: mod.default, fm: mod.frontmatter ?? fallbackFrontmatter, links: mod.clearifyLinks } : null;
  });
  const isInitialRender = useRef(true);

  useEffect(() => {
    let cancelled = false;

    // On SSR-hydrated pages, the initial route's content is already visible.
    // Still load the module so subsequent SPA navigations work, but don't
    // flash "Loading..." by clearing state only on navigation changes.
    if (isInitialRender.current) {
      isInitialRender.current = false;
      if (page) return; // preloaded before hydration
      // Load eagerly but don't clear existing DOM content
      loader().then((mod) => {
        if (cancelled) return;
        setPage({
          Component: mod.default,
          fm: mod.frontmatter ?? fallbackFrontmatter,
          links: mod.clearifyLinks,
        });
      });
      return () => { cancelled = true; };
    }

    setPage(null);
    loader().then((mod) => {
      if (cancelled) return;
      setPage({
        Component: mod.default,
        fm: mod.frontmatter ?? fallbackFrontmatter,
        links: mod.clearifyLinks,
      });
    });
    return () => { cancelled = true; };
  }, [location.pathname]);

  // An address with an anchor (a search result, a link to a section of
  // another page) shows that section once the page has rendered.
  useEffect(() => {
    if (!page || !location.hash) return;
    // Ids are matched as written (an API operation's id keeps its %20) and
    // decoded (a heading's ü arrives as %C3%BC).
    const raw = location.hash.slice(1);
    let decoded = raw;
    try { decoded = decodeURIComponent(raw); } catch { /* keep it as written */ }
    // A part of the page may render a moment later (an API reference's
    // operations); look for the target for about a second.
    let frame = 0;
    let tries = 0;
    // Once placed, the target is held there while the page settles: on a page
    // opened at the address, the browser's own smooth jump to the anchor can
    // still be running towards a position it worked out before the script
    // took over, and ends past the target. The reader's own scrolling, a key
    // or a touch ends the hold at once.
    let held = false;
    const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    const release = () => {
      held = false;
      for (const name of inputs) window.removeEventListener(name, release, { capture: true });
    };
    const hold = (target: HTMLElement, place: number, quietSince: number, started: number) => {
      if (!held) return;
      const now = performance.now();
      if (Math.abs(target.getBoundingClientRect().top - place) > 1) {
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
        // Hold where the correction lands: at the end of a page the scroll
        // stops short of the header, and comparing against the first place
        // would correct again on every frame.
        place = target.getBoundingClientRect().top;
        quietSince = now;
      }
      if (now - quietSince < SETTLE_MS && now - started < SETTLE_MAX_MS) {
        frame = requestAnimationFrame(() => hold(target, place, quietSince, started));
      } else release();
    };
    const show = () => {
      const target = document.getElementById(raw) ?? document.getElementById(decoded);
      if (!target) {
        if (++tries < 60) frame = requestAnimationFrame(show);
        return;
      }
      // Instant, not the page's smooth scrolling: a smooth scroll is cut short
      // by any other scroll or layout change while it runs and stops short.
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      // Keyboard and screen reader users continue from the section, too.
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      held = true;
      for (const name of inputs) window.addEventListener(name, release, { capture: true, passive: true });
      // Measured now, right after placing: a scroll before the next frame is
      // one to undo, not the place to hold.
      const place = target.getBoundingClientRect().top;
      const now = performance.now();
      frame = requestAnimationFrame(() => hold(target, place, now, now));
    };
    frame = requestAnimationFrame(show);
    return () => {
      cancelAnimationFrame(frame);
      release();
    };
    // location.key: choosing the same section again shows it again.
  }, [page, location.hash, location.key]);

  if (!page) {
    // If we're hydrating an SSR page, don't show loading — the HTML is already there.
    // The browser will display the server-rendered content until React hydrates.
    const isSSR = typeof document !== 'undefined' && document.getElementById('root')?.dataset.clearifySsr;
    if (isSSR && isInitialRender.current) {
      return null;
    }
    return <div style={{ padding: '2rem', color: 'var(--clearify-text-secondary)' }}>Loading...</div>;
  }

  const { Component, fm, links } = page;
  return <PageArticle Component={Component} frontmatter={fm} links={links} url={location.pathname} markdown={markdown} />;
}

function AdminDisabled() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', color: 'var(--clearify-text-secondary)', fontFamily: 'var(--font-sans)' }}>
      Admin panel is only available in dev mode.
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Admin routes — outside Layout, lazy-loaded */}
      {adminEnabled ? (
        <Route
          path="/admin"
          element={
            <React.Suspense fallback={<div style={{ padding: '2rem', color: 'var(--clearify-text-secondary)' }}>Loading...</div>}>
              <AdminLayout />
            </React.Suspense>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="projects" element={<ProjectsManager />} />
          <Route path="sections" element={<SectionsManager />} />
          <Route path="settings" element={<SiteSettings />} />
        </Route>
      ) : (
        <Route path="/admin/*" element={<AdminDisabled />} />
      )}

      {/* Docs routes — wrapped in Layout */}
      <Route
        path="*"
        element={
          <Layout config={config} sections={sections}>
            <Routes>
              {(routes as RouteEntry[]).map((route) =>
                route.redirectTo ? (
                  <Route key={route.path} path={route.path} element={<Navigate to={route.redirectTo} replace />} />
                ) : (
                  <Route
                    key={route.path}
                    path={route.path}
                    element={<PageWrapper loader={route.component!} fallbackFrontmatter={route.frontmatter} markdown={route.markdown} />}
                  />
                )
              )}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <MDXProvider components={mdxComponents}>
        <AppRoutes />
      </MDXProvider>
    </BrowserRouter>
  );
}
