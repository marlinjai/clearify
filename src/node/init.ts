import { resolve, basename } from 'path';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';

function detectProjectName(): string {
  const cwd = process.cwd();
  const pkgPath = resolve(cwd, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      if (pkg.name) {
        const raw = pkg.name.replace(/^@[^/]+\//, '');
        return raw
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, (c: string) => c.toUpperCase());
      }
    } catch {
      // ignore
    }
  }
  return basename(cwd)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase());
}

export interface InitOptions {
  noInternal?: boolean;
  noClaudeRules?: boolean;
  hub?: boolean;
  /** PAT to use for GitHub API calls when CLEARIFY_GITHUB_CLIENT_ID is unset. */
  hubToken?: string;
  /**
   * How to provision HUB_DISPATCH_TOKEN on the sub-repo. Defaults to 'prompt'
   * during hub onboarding (interactive menu). Non-interactive modes: 'auto'
   * (encrypt + PUT via Secrets API), 'manual' (print UI instructions), 'skip'
   * (leave it to Terraform).
   */
  secretMode?: 'prompt' | 'auto' | 'manual' | 'skip';
  /**
   * The PAT value to store as HUB_DISPATCH_TOKEN. Visible in `ps` when passed
   * as a flag; prefer --secret-mode=prompt for the hidden input path.
   */
  secretPat?: string;
  /** Overwrite HUB_DISPATCH_TOKEN even if it already exists on the sub-repo. */
  rotateSecret?: boolean;
}

export async function init(options: InitOptions = {}) {
  const cwd = process.cwd();
  const publicDir = resolve(cwd, 'docs/public');
  const internalDir = resolve(cwd, 'docs/internal');
  const configPath = resolve(cwd, 'clearify.config.ts');

  console.log('\n  Initializing Clearify...\n');

  // Create docs/public directory
  if (!existsSync(publicDir)) {
    mkdirSync(publicDir, { recursive: true });
    console.log('  Created docs/public/');
  } else {
    console.log('  docs/public/ already exists, skipping');
  }

  // Create docs/public/index.md
  const indexPath = resolve(publicDir, 'index.md');
  if (!existsSync(indexPath)) {
    writeFileSync(
      indexPath,
      `---
title: Welcome
description: Welcome to your documentation
order: 0
---

# Welcome

Welcome to your documentation site, powered by **Clearify**.

## Getting Started

Edit this file at \`docs/public/index.md\` to update your home page.

## Features

- Write docs in **Markdown** or **MDX**
- Built-in **search** across all pages
- **Dark mode** support out of the box
- **Syntax highlighting** with Shiki
- **Markdown in, site out**: add pages to \`docs/public/\`

## Next Steps

- Add more pages to the \`docs/public/\` folder
- Create subfolders for organized navigation
- Customize with \`clearify.config.ts\`
`
    );
    console.log('  Created docs/public/index.md');
  }

  // Create docs/public/getting-started.md
  const gettingStartedPath = resolve(publicDir, 'getting-started.md');
  if (!existsSync(gettingStartedPath)) {
    writeFileSync(
      gettingStartedPath,
      `---
title: Getting Started
description: How to get started with your documentation
order: 1
---

# Getting Started

## Adding Pages

Create \`.md\` or \`.mdx\` files in the \`docs/public/\` folder. Each file becomes a page.

## Organizing with Folders

Create subfolders to group related pages:

\`\`\`
docs/
├── public/
│   ├── index.md              # Home page
│   ├── getting-started.md    # This page
│   └── guides/
│       ├── installation.md
│       └── configuration.md
└── internal/                 # Design docs, roadmaps
    └── index.md
\`\`\`

Folders automatically become navigation groups.

## Frontmatter

Control page metadata with frontmatter:

\`\`\`yaml
---
title: My Page Title
description: A brief description
order: 1
---
\`\`\`

## Running the Dev Server

\`\`\`bash
npx clearify dev
\`\`\`

## Building for Production

\`\`\`bash
npx clearify build
\`\`\`

This outputs a static site to \`docs-dist/\`.
`
    );
    console.log('  Created docs/public/getting-started.md');
  }

  // Create docs/internal section (unless --no-internal)
  if (!options.noInternal) {
    if (!existsSync(internalDir)) {
      mkdirSync(internalDir, { recursive: true });
      console.log('  Created docs/internal/');
    } else {
      console.log('  docs/internal/ already exists, skipping');
    }

    const internalIndexPath = resolve(internalDir, 'index.md');
    if (!existsSync(internalIndexPath)) {
      writeFileSync(
        internalIndexPath,
        `---
title: Internal Docs
description: "Internal documentation: design docs, roadmaps, and architecture"
order: 0
---

# Internal Docs

This section is for internal documentation that isn't published to your public site.

## What goes here?

- **Design documents**: technical designs and proposals
- **Roadmaps**: planned features and milestones
- **Architecture decisions**: ADRs and context for past choices
- **Meeting notes**: decisions and action items

> This section is marked as \`draft\` and won't be included in production builds.
`
      );
      console.log('  Created docs/internal/index.md');
    }
  }

  // Create CHANGELOG.md at project root
  const changelogPath = resolve(cwd, 'CHANGELOG.md');
  if (!existsSync(changelogPath)) {
    const today = new Date().toISOString().slice(0, 10);
    writeFileSync(
      changelogPath,
      `# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - ${today}

### Added

- Initial project setup
- Documentation site powered by Clearify
`
    );
    console.log('  Created CHANGELOG.md');
  } else {
    console.log('  CHANGELOG.md already exists, skipping');
  }

  // Create ROADMAP.md at project root
  const roadmapPath = resolve(cwd, 'ROADMAP.md');
  if (!existsSync(roadmapPath)) {
    writeFileSync(
      roadmapPath,
      `# Roadmap

## Planned

<!-- Decided features, ready to be worked on -->

## In Progress

<!-- Currently being implemented -->

## Completed

<!-- Done: move to CHANGELOG.md on release -->
`
    );
    console.log('  Created ROADMAP.md');
  } else {
    console.log('  ROADMAP.md already exists, skipping');
  }

  // Create clearify.config.ts
  if (!existsSync(configPath)) {
    if (options.noInternal) {
      writeFileSync(
        configPath,
        `import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'My Documentation',
  docsDir: './docs/public',
  // Your docs site's production address, e.g. 'https://docs.example.com'. With it,
  // the build also writes llms.txt and a Markdown copy of every page for AI agents;
  // set it, then remove the generateLlmsTxt line below.
  // siteUrl: 'https://docs.example.com',
  generateLlmsTxt: false,
  theme: {
    // primaryColor: '#52FFA5', // hex accent; the built-in indigo without it
    mode: 'auto',
  },
  // The root CHANGELOG.md and ROADMAP.md are not published unless you opt in:
  // includeChangelog: true,
  // includeRoadmap: true,
});
`
      );
    } else {
      writeFileSync(
        configPath,
        `import { defineConfig } from '@marlinjai/clearify';

export default defineConfig({
  name: 'My Documentation',
  sections: [
    { label: 'Docs', docsDir: './docs/public' },
    { label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true },
  ],
  // Your docs site's production address, e.g. 'https://docs.example.com'. With it,
  // the build also writes llms.txt and a Markdown copy of every page for AI agents;
  // set it, then remove the generateLlmsTxt line below.
  // siteUrl: 'https://docs.example.com',
  generateLlmsTxt: false,
  theme: {
    // primaryColor: '#52FFA5', // hex accent; the built-in indigo without it
    mode: 'auto',
  },
  // The root CHANGELOG.md and ROADMAP.md are not published unless you opt in:
  // includeChangelog: true,
  // includeRoadmap: true,
});
`
      );
    }
    console.log('  Created clearify.config.ts');
  } else {
    console.log('  clearify.config.ts already exists, skipping');
  }

  // Create .claude/rules/clearify-docs.md
  if (!options.noClaudeRules) {
    const claudeRulesDir = resolve(cwd, '.claude/rules');
    const claudeRulesPath = resolve(claudeRulesDir, 'clearify-docs.md');
    if (!existsSync(claudeRulesPath)) {
      mkdirSync(claudeRulesDir, { recursive: true });
      const hasInternal = !options.noInternal;
      const rulesContent = `# Clearify Documentation Rules

When making changes to this project, keep the documentation in sync:

1. **Changelog**: After any user-facing change, add a bullet under \`## [Unreleased]\` in \`CHANGELOG.md\` using [Keep a Changelog](https://keepachangelog.com/) format (\`Added\`, \`Changed\`, \`Fixed\`, \`Removed\`).

2. **Roadmap**: When a planned feature is implemented, move it from \`Planned\` or \`In Progress\` to \`Completed\` in \`ROADMAP.md\`. When new work is decided, add it to \`Planned\`.

3. **Docs pages**: When a feature or behavior changes, update the relevant page in \`docs/public/\`. If a new feature has no page, create one.

4. **Config docs**: When config options are added or changed, update \`docs/public/configuration.md\` with the new option, type, default, and description.
${hasInternal ? `
5. **Architecture decisions**: For significant design decisions, add an entry to \`docs/internal/\` explaining the context, decision, and trade-offs.
` : ''}`;
      writeFileSync(claudeRulesPath, rulesContent);
      console.log('  Created .claude/rules/clearify-docs.md');
    } else {
      console.log('  .claude/rules/clearify-docs.md already exists, skipping');
    }
  }

  console.log(`
  Done! Next steps:

    npx clearify dev        Start the dev server
    npx clearify build      Build for production
`);

  // Hub registration
  const secretMode = options.secretMode ?? 'prompt';
  if (options.hub) {
    const { registerWithHub } = await import('./hub-register.js');
    await registerWithHub({
      projectName: detectProjectName(),
      hubToken: options.hubToken,
      secretMode,
      secretPat: options.secretPat,
      rotateSecret: options.rotateSecret,
    });
  } else {
    const { createInterface } = await import('readline');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise<string>((resolve) => {
      rl.question('  Register this project with a documentation hub? [y/N] ', resolve);
    });
    rl.close();

    if (answer.toLowerCase() === 'y') {
      const { registerWithHub } = await import('./hub-register.js');
      await registerWithHub({
        projectName: detectProjectName(),
        hubToken: options.hubToken,
        secretMode,
        secretPat: options.secretPat,
        rotateSecret: options.rotateSecret,
      });
    }
  }
}
