import React from 'react';
import { Head } from '../theme/Head.js';
import { ModuleOverview } from '../theme/ModuleOverview.js';
import { overviewOf } from '../core/overview.js';
import { markdownCopyHref } from '../core/page-markdown-path.js';
import { PageFeedback } from '../theme/PageFeedback.js';
import config from 'virtual:clearify/config';

interface PageArticleProps {
  Component: React.ComponentType;
  frontmatter: any;
  /** The page module's `clearifyLinks`: overview addresses the build resolved. */
  links?: Record<string, string>;
  url: string;
  /** The page is written in Markdown, so the build published a copy of it. */
  markdown?: boolean;
}

/** One page: its head data, the overview template when it has one, its Markdown.
 * The server pre-render and the browser use the same markup, so hydration matches. */
export function PageArticle({ Component, frontmatter, links, url, markdown }: PageArticleProps) {
  const overview = overviewOf(frontmatter);
  return (
    <article>
      <Head title={frontmatter?.title} description={frontmatter?.description ?? overview?.summary} url={url} />
      {markdown && config.markdownCopies && (
        <div className="clearify-page-tools">
          {/* A plain link: the copy is a file, not a route of the app. */}
          <a className="clearify-page-tool" href={markdownCopyHref(url)} type="text/markdown">
            View as Markdown
          </a>
        </div>
      )}
      {overview && <ModuleOverview overview={overview} links={links} />}
      <Component />
      {config.feedback?.endpoint && (
        // Keyed by address: each page asks afresh.
        <PageFeedback key={url} endpoint={config.feedback.endpoint} page={url} title={frontmatter?.title ?? ''} />
      )}
    </article>
  );
}
