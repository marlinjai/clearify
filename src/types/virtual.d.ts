declare module 'virtual:clearify/config' {
  import type { ClearifyConfig } from './index.js';
  /** The site's config as the browser gets it; `markdownCopies`: each page
   * has a Markdown copy at `<route>.md`. */
  const config: ClearifyConfig & { markdownCopies?: boolean };
  export default config;
}

declare module 'virtual:clearify/routes' {
  import type { PageFrontmatter } from './index.js';
  interface Route {
    path: string;
    component: () => Promise<any>;
    frontmatter: PageFrontmatter;
    /** Set on a retired path that sends the visitor to another route. */
    redirectTo?: string;
    /** A page written in Markdown: it has a copy at `<route>.md`. */
    markdown?: boolean;
  }
  const routes: Route[];
  export default routes;
}

declare module 'virtual:clearify/navigation' {
  import type { SectionNavigation } from './index.js';
  const navigation: SectionNavigation[];
  export default navigation;
}

declare module 'virtual:clearify/search' {
  import type { SearchRecord } from '../core/search.js';
  /** One shard per product ("" for the site's own pages), loaded on demand. */
  const shards: { key: string; load: () => Promise<{ default: SearchRecord[] }> }[];
  export default shards;
}

declare module 'virtual:clearify/mermaid-svgs' {
  const svgs: Record<string, { lightSvg: string; darkSvg: string }>;
  export default svgs;
}

declare module 'virtual:clearify/hub' {
  import type { HubConfig } from './index.js';
  const hub: HubConfig | null;
  export default hub;
}
