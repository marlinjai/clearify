import React from 'react';
import { Head } from '../theme/Head.js';
import { ModuleOverview } from '../theme/ModuleOverview.js';
import { overviewOf } from '../core/overview.js';

interface PageArticleProps {
  Component: React.ComponentType;
  frontmatter: any;
  /** The page module's `clearifyLinks`: overview addresses the build resolved. */
  links?: Record<string, string>;
  url: string;
}

/** One page: its head data, the overview template when it has one, its Markdown.
 * The server pre-render and the browser use the same markup, so hydration matches. */
export function PageArticle({ Component, frontmatter, links, url }: PageArticleProps) {
  const overview = overviewOf(frontmatter);
  return (
    <article>
      <Head title={frontmatter?.title} description={frontmatter?.description ?? overview?.summary} url={url} />
      {overview && <ModuleOverview overview={overview} links={links} />}
      <Component />
    </article>
  );
}
