// Type-only import: the config loader (esbuild) drops it, so this file also
// loads in a hub's sparse clone, which holds the root files and docs/public
// but not src/.
import type { ClearifyConfig } from './src/types/index.js';

export default {
  name: 'Clearify',
  siteUrl: 'https://clearify.lumitra.co',
  includeReadme: true,
  hubProject: {
    description: 'Documentation site generator (powers this site)',
    status: 'active' as const,
    icon: '📚',
    tags: ['tooling', 'docs'],
    hubUrl: 'https://docs.lumitra.co',
    hubName: 'Lumitra Docs',
  },
  sections: [
    { label: 'Documentation', docsDir: './docs/public' },
    { label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true },
  ],
} satisfies Partial<ClearifyConfig>;
