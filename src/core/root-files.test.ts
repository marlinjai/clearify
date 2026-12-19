import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { buildSectionData, resolveRootFiles } from './navigation.js';
import type { ResolvedSection } from '../types/index.js';

// Root CHANGELOG.md and ROADMAP.md are often internal working notes. A site
// publishes only its declared sections unless it opts into root files.
describe('root files are opt-in', () => {
  let root: string;
  let section: ResolvedSection;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'clearify-root-files-'));
    mkdirSync(join(root, 'docs', 'public'), { recursive: true });
    writeFileSync(join(root, 'docs', 'public', 'index.md'), '# Home\n');
    writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n\nInternal client name here.\n');
    writeFileSync(join(root, 'ROADMAP.md'), '# Roadmap\n\nInternal client name here.\n');
    writeFileSync(join(root, 'README.md'), '# Readme\n');
    section = {
      id: 'main',
      label: 'Documentation',
      docsDir: join(root, 'docs', 'public'),
      basePath: '/',
      draft: false,
      sitemap: true,
      exclude: [],
    };
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('publishes no root file by default', () => {
    const rootFiles = resolveRootFiles({}, root);
    expect(rootFiles).toEqual({});
    const data = buildSectionData(section, rootFiles);
    const paths = data.routes.map((r) => r.path);
    expect(paths).not.toContain('/changelog');
    expect(paths).not.toContain('/roadmap');
    expect(data.docs.some((d) => d.filePath.endsWith('ROADMAP.md') || d.filePath.endsWith('CHANGELOG.md'))).toBe(false);
    expect(JSON.stringify(data.searchRecords)).not.toMatch(/roadmap|changelog/i);
    expect(JSON.stringify(data.navigation)).not.toMatch(/roadmap|changelog/i);
  });

  it('publishes each root file only when opted in', () => {
    const onlyChangelog = buildSectionData(section, resolveRootFiles({ includeChangelog: true }, root));
    expect(onlyChangelog.routes.map((r) => r.path)).toContain('/changelog');
    expect(onlyChangelog.routes.map((r) => r.path)).not.toContain('/roadmap');

    const onlyRoadmap = buildSectionData(section, resolveRootFiles({ includeRoadmap: true }, root));
    expect(onlyRoadmap.routes.map((r) => r.path)).toContain('/roadmap');
    expect(onlyRoadmap.routes.map((r) => r.path)).not.toContain('/changelog');
  });

  it('never attaches root files to a non-primary section', () => {
    const internal = { ...section, id: 'internal', basePath: '/internal' };
    const data = buildSectionData(internal, resolveRootFiles({ includeChangelog: true, includeRoadmap: true }, root));
    expect(data.routes.map((r) => r.path)).not.toContain('/changelog');
    expect(data.routes.map((r) => r.path)).not.toContain('/roadmap');
  });
});
