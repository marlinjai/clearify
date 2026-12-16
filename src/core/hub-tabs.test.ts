import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, renameSync, readdirSync, existsSync, realpathSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { resolveConfig, resolveSections, scanHubProjects, resolveApiSpecs, loadApiSpec, HubSourceError } from './config.js';
import type { HubProject } from '../types/index.js';

// Every repository here is a throwaway local git repository: no network.
let work: string;

function makeRepo(name: string, files: Record<string, string>): string {
  const dir = join(work, 'repos', name);
  mkdirSync(dir, { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  return dir;
}

const SPEC = JSON.stringify({
  openapi: '3.0.0',
  info: { title: 'Example Shop API', version: '1.0.0' },
  paths: { '/orders': { get: { summary: 'List orders', tags: ['Orders'], responses: { '200': { description: 'ok' } } } } },
});

let plainRepo: string;
let configRepo: string;
let emptyRepo: string;
let brokenConfigRepo: string;
let draftFirstRepo: string;

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'clearify-hub-tabs-'));
  plainRepo = makeRepo('plain', {
    'docs/public/index.md': '# Example Shop\n',
    'docs/public/openapi.json': SPEC,
    'docs/public/broken.json': '{ not json',
    'docs/public/yaml.yaml': 'openapi: 3.0.0\n',
    'docs/public/nopaths.json': '{"openapi":"3.0.0","info":{"title":"x","version":"1"}}',
  });
  configRepo = makeRepo('with-config', {
    'clearify.config.mjs':
      "export default { name: 'Example Shop', sections: [" +
      "{ label: 'Documentation', docsDir: './docs/public' }," +
      "{ label: 'Guides', docsDir: './docs/guides' }," +
      "{ label: 'Internal', docsDir: './docs/internal', basePath: '/internal', draft: true }] };",
    'docs/public/index.md': '# Home\n',
    'docs/guides/index.md': '# Guides\n',
    'docs/internal/notes.md': '# Notes\n',
  });
  brokenConfigRepo = makeRepo('broken-config', {
    'clearify.config.ts': "import { defineConfig } from './src/types/index.js';\nexport default defineConfig({ name: 'X', docsDir: './elsewhere' });\n",
    'src/types/index.ts': 'export const defineConfig = (c: unknown) => c;\n',
    'docs/public/index.md': '# Home\n',
  });
  draftFirstRepo = makeRepo('draft-first', {
    'clearify.config.mjs':
      "export default { name: 'X', sections: [" +
      "{ label: 'Internal', docsDir: './docs/internal', draft: true }," +
      "{ label: 'Guide', docsDir: './docs/public', basePath: '/guide' }] };",
    'docs/public/index.md': '# Guide\n',
    'docs/public/api.md': '# A page where the API reference would go\n',
    'docs/public/openapi.json': SPEC,
    'docs/internal/notes.md': '# Notes\n',
  });
  emptyRepo = makeRepo('empty', { 'docs/public/readme.txt': 'no pages here\n', 'README.md': '# x\n' });
});

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

function hostRoot(name: string): string {
  const root = join(work, 'hosts', name);
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'index.md'), '# Hub\n');
  return root;
}

function tab(name: string, repo: string, extra: Partial<HubProject> = {}, placement: Record<string, unknown> = {}): HubProject {
  // The repository with several sections keeps them under docs/, so the hub clones docs/.
  return {
    name,
    description: 'd',
    source: { kind: 'git', repo, path: repo === configRepo ? 'docs' : 'docs/public' },
    placement: { kind: 'tab', ...placement } as HubProject['placement'],
    ...extra,
  };
}

async function scan(name: string, projects: HubProject[], extraConfig: Record<string, unknown> = {}) {
  const root = hostRoot(name);
  const config = resolveConfig(
    {
      name: 'Hub',
      generateLlmsTxt: false,
      sections: [{ label: 'Home', docsDir: './docs' }],
      hub: { projects },
      ...extraConfig,
    } as any,
    root,
  );
  const scanned = await scanHubProjects(config, root);
  return { root, scanned };
}

describe('hub tab sources are required by default', () => {
  it('pulls a tab and serves it at the slug of its name', async () => {
    const { scanned } = await scan('ok', [tab('Example Shop', plainRepo)]);
    const added = scanned.sections!.find((s) => s.label === 'Example Shop');
    expect(added?.basePath).toBe('/example-shop');
  });

  it('uses the cloned docs folder when the project config cannot load in a sparse clone', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('broken-config', [tab('Example Shop', brokenConfigRepo)]);
    expect(scanned.sections!.find((s) => s.label === 'Example Shop')?.docsDir).toMatch(/docs\/public$/);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/its clearify config could not be loaded/);
    warn.mockRestore();
  });

  it('fails when the project config cannot load and source.path is not set, since drafts could leak', async () => {
    const repo = makeRepo('really-broken-config', {
      'clearify.config.mjs': "import x from './missing.mjs';\nexport default x;\n",
      'docs/index.md': '# Home\n',
    });
    const project = tab('Example Shop', repo);
    delete (project.source as any).path;
    await expect(scan('broken-config-nopath', [project])).rejects.toThrow(/could not be loaded.*without source\.path/);
  });

  it('uses a stale cache with a warning when the update fails', async () => {
    const repo = makeRepo('goes-away', { 'docs/public/index.md': '# Home\n' });
    const cache = join(work, 'cache-per-shape');
    await scan('stale-1', [tab('Shop', repo)], { hub: { projects: [tab('Shop', repo)], cacheDir: cache } });
    renameSync(repo, repo + '-moved');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('stale-2', [], { hub: { projects: [tab('Shop', repo)], cacheDir: cache } });
    expect(scanned.sections!.some((s) => s.label === 'Shop')).toBe(true);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/using stale cache/);
    warn.mockRestore();
  });

  it('fails the scan when the clone fails', async () => {
    await expect(scan('clone-fails', [tab('Gone', join(work, 'repos', 'does-not-exist'))])).rejects.toThrow(
      /Hub tab "Gone": Failed to clone.*required": false/s,
    );
  });

  it('fails the scan when the docs path is not in the repository', async () => {
    const project = tab('No Path', plainRepo);
    (project.source as any).path = 'docs/missing';
    await expect(scan('missing-path', [project])).rejects.toThrow(/Hub tab "No Path": docs folder "docs\/missing".*is not in the clone/);
  });

  it('fails the scan when the docs folder has no pages', async () => {
    await expect(scan('no-pages', [tab('Empty', emptyRepo)])).rejects.toBeInstanceOf(HubSourceError);
    await expect(scan('no-pages-2', [tab('Empty', emptyRepo)])).rejects.toThrow(/has no \.md or \.mdx pages/);
  });

  it('fails when a section lies outside the cloned path', async () => {
    const project = tab('Shop', configRepo);
    (project.source as any).path = 'docs/public';
    await expect(scan('outside-path', [project])).rejects.toThrow(/docs folder "\.\/docs\/guides" of section "Guides" lies outside source\.path "docs\/public"/);
  });

  it('fails when placement.sections names a section the project does not have, even beside a valid one', async () => {
    await expect(scan('typo-section', [tab('Shop', configRepo, {}, { sections: ['Guides', 'Refrence'] })])).rejects.toThrow(
      /placement\.sections names "Refrence", which the project does not have/,
    );
  });

  it('fails when placement.sections matches no section', async () => {
    await expect(scan('no-section', [tab('Shop', configRepo, {}, { sections: [] })])).rejects.toThrow(/no section to show/);
  });

  it('builds without a project marked required: false, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('optional', [
      tab('Gone', join(work, 'repos', 'does-not-exist'), { required: false }),
      tab('Example Shop', plainRepo),
    ]);
    expect(scanned.sections!.map((s) => s.label)).toEqual(['Home', 'Example Shop']);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/Hub tab "Gone" left out \(required: false\)/);
    warn.mockRestore();
  });

  it('fails a nested project whose target section does not exist', async () => {
    const project: HubProject = {
      name: 'Nested',
      description: 'd',
      source: { kind: 'git', repo: plainRepo },
      placement: { kind: 'nested', into: 'Nope', docsPath: 'docs/public' },
    };
    await expect(scan('nested-target', [project])).rejects.toThrow(/Hub nested "Nested": target section "Nope"/);
  });

  it('fails a nested project whose docs path is missing', async () => {
    const project: HubProject = {
      name: 'Nested',
      description: 'd',
      source: { kind: 'git', repo: plainRepo },
      placement: { kind: 'nested', into: 'Home', docsPath: 'nowhere' },
    };
    await expect(scan('nested-path', [project])).rejects.toThrow(/docs path "nowhere" is not in the clone/);
  });
});

describe('only source.path is published', () => {
  let wideRepo: string;
  beforeAll(() => {
    // A module whose own config publishes ./docs, holding plans beside docs/public.
    wideRepo = makeRepo('wide-config', {
      'clearify.config.mjs': "export default { name: 'Wide', docsDir: './docs' };",
      'docs/plan-for-a-client.md': '# A plan that must stay private\n',
      'docs/public/index.md': '# Public home\n',
    });
  });

  it('uses source.path for a module config that declares no docs folder', async () => {
    const repo = makeRepo('no-docsdir', {
      'clearify.config.mjs': "export default { name: 'Quiet' };",
      'docs/plan.md': '# A plan that must stay private\n',
      'docs/public/index.md': '# Public home\n',
    });
    const { scanned } = await scan('no-docsdir', [tab('Quiet', repo)]);
    const section = scanned.sections!.find((s) => s.label === 'Quiet')!;
    expect(section.docsDir).toMatch(/docs\/public$/);
    expect(readdirSync(section.docsDir)).toEqual(['index.md']);
    expect(existsSync(join(section.docsDir, '..', 'plan.md'))).toBe(false);
  });

  it('fails a required tab whose config section lies outside source.path', async () => {
    await expect(scan('wide', [tab('Wide', wideRepo)])).rejects.toThrow(/docs folder "\.\/docs" of section "Wide" lies outside source\.path "docs\/public"/);
  });

  it('leaves out a required: false tab with that problem, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('wide-optional', [tab('Wide', wideRepo, { required: false })]);
    expect(scanned.sections!.map((s) => s.label)).toEqual(['Home']);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/left out \(required: false\).*lies outside source\.path/);
    warn.mockRestore();
  });

  it('checks out nothing beside the docs folder but the root config files', async () => {
    const cache = join(work, 'scope-cache');
    await expect(scan('wide-cache', [], { hub: { projects: [tab('Wide', wideRepo)], cacheDir: cache } })).rejects.toThrow();
    const clone = readdirSync(cache).map((d) => join(cache, d))[0];
    expect(existsSync(join(clone, 'docs/public/index.md'))).toBe(true);
    expect(existsSync(join(clone, 'clearify.config.mjs'))).toBe(true);
    expect(existsSync(join(clone, 'docs/plan-for-a-client.md'))).toBe(false);
  });

  it('nests source.path when a nested project names no docsPath, and refuses one outside it', async () => {
    const nested = (docsPath?: string): HubProject => ({
      name: 'Wide',
      description: 'd',
      source: { kind: 'git', repo: wideRepo, path: 'docs/public' },
      placement: { kind: 'nested', into: 'Home', ...(docsPath ? { docsPath } : {}) },
    });
    const { scanned } = await scan('nested-default', [nested()]);
    const staged = join(scanned.sections![0].docsDir, 'projects', 'wide');
    expect(realpathSync(staged)).toMatch(/docs\/public$/);
    await expect(scan('nested-outside', [nested('docs')])).rejects.toThrow(/docs path "docs" lies outside source\.path "docs\/public"/);
  });
});

describe('links and caches cannot widen what is published', () => {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, stdio: 'pipe' });
  function linkedRepo(name: string, link: string, target: string): string {
    const repo = makeRepo(name, { 'docs/plan.md': '# Private plan\n', 'docs/public/index.md': '# Home\n' });
    mkdirSync(join(repo, link, '..'), { recursive: true });
    symlinkSync(target, join(repo, link));
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'link');
    return repo;
  }

  it('fails a full clone whose docs folder holds a link to a file beside it', async () => {
    const repo = linkedRepo('file-link', 'docs/public/plan.md', '../plan.md');
    const project = tab('Linked', repo, { source: { kind: 'git', repo, path: 'docs/public', sparse: false } });
    await expect(scan('file-link', [project])).rejects.toThrow(/holds a link \(plan\.md\) to files outside source\.path "docs\/public"/);
  });

  it('fails a nested project whose docs path is a link out of source.path', async () => {
    const repo = linkedRepo('dir-link', 'docs/public/p', '..');
    const project: HubProject = {
      name: 'Linked',
      description: 'd',
      source: { kind: 'git', repo, path: 'docs/public', sparse: false },
      placement: { kind: 'nested', into: 'Home', docsPath: 'docs/public/p' },
    };
    await expect(scan('dir-link', [project])).rejects.toThrow(/docs path "docs\/public\/p" is a link to files outside source\.path/);
  });

  it('never reuses a full clone for a sparse one', async () => {
    const repo = makeRepo('shared-cache', { 'docs/plan.md': '# Private plan\n', 'docs/public/index.md': '# Home\n' });
    const cache = join(work, 'shared-cache');
    const full = tab('Shared', repo, { source: { kind: 'git', repo, path: 'docs', sparse: false } });
    await scan('shared-full', [], { hub: { projects: [full], cacheDir: cache } });
    await scan('shared-sparse', [], { hub: { projects: [tab('Shared', repo)], cacheDir: cache } });
    const clones = readdirSync(cache);
    expect(clones).toHaveLength(2);
    const sparseClone = clones.map((d) => join(cache, d)).find((d) => !existsSync(join(d, 'docs/plan.md')));
    expect(sparseClone).toBeDefined();
  });

  it('rejects a source.path that leaves the repository or is git pattern syntax', () => {
    for (const path of ['..', 'docs/../..', '/etc', 'docs/*', 'docs\\public', '!docs']) {
      const config = { siteUrl: 'https://docs.example.org', hub: { projects: [tab('Bad', plainRepo, { source: { kind: 'git', repo: plainRepo, path } })] } };
      expect(() => resolveConfig(config as any), path).toThrow(/source\.path must be a folder inside the repository/);
    }
    expect(() => resolveConfig({ siteUrl: 'https://docs.example.org', hub: { projects: [tab('Good', plainRepo)] } } as any)).not.toThrow();
  });
});

describe('placement.basePath', () => {
  it('serves a single section at the chosen base path, whatever the name', async () => {
    const { scanned } = await scan('bp-single', [tab('Renamed Product', plainRepo, {}, { basePath: '/storage' })]);
    expect(scanned.sections!.find((s) => s.label === 'Renamed Product')?.basePath).toBe('/storage');
  });

  it('prefixes each section of a project that has several', async () => {
    const { scanned } = await scan('bp-many', [tab('Shop', configRepo, {}, { basePath: '/shop', sections: 'all' })]);
    const byLabel = Object.fromEntries(scanned.sections!.map((s) => [s.label, s.basePath]));
    expect(byLabel).toMatchObject({ Shop: '/shop', Guides: '/shop/guides', Internal: '/shop/internal' });
  });

  it('serves the first imported section at the base path even when its own base path differs or a draft came first', async () => {
    const project = tab('Shop', draftFirstRepo, {}, { basePath: '/shop' });
    (project.source as any).path = 'docs';
    const { scanned } = await scan('bp-own', [project]);
    expect(scanned.sections!.find((s) => s.label === 'Guide')?.basePath).toBe('/shop');
  });

  it('keeps today\'s paths without it', async () => {
    const { scanned } = await scan('bp-none', [tab('Shop', configRepo)]);
    const byLabel = Object.fromEntries(scanned.sections!.map((s) => [s.label, s.basePath]));
    expect(byLabel).toMatchObject({ Shop: '/shop', Guides: '/guides' });
    expect(byLabel.Internal).toBeUndefined();
  });

  it('rejects two projects on the same base path, naming both', async () => {
    await expect(
      scan('bp-dup', [tab('One', plainRepo, {}, { basePath: '/x' }), tab('Two', plainRepo, {}, { basePath: '/x' })]),
    ).rejects.toThrow(/Base path "\/x" is used twice: by hub project "One".*hub project "Two"/);
  });

  it('rejects a base path taken by one of the hub\'s own sections', async () => {
    await expect(
      scan('bp-host', [tab('One', plainRepo, {}, { basePath: '/guides' })], {
        sections: [{ label: 'Home', docsDir: './docs' }, { label: 'Guides', docsDir: './docs' }],
      }),
    ).rejects.toThrow(/used twice: by section "Guides"/);
  });

  it('is validated by the config schema', () => {
    for (const bad of ['storage', '/storage/', '//x', '/a b', '/']) {
      expect(() => resolveConfig({ generateLlmsTxt: false, hub: { projects: [tab('A', 'r', {}, { basePath: bad })] } } as any)).toThrow();
    }
  });
});

describe('per-project OpenAPI', () => {
  it('serves the spec under the tab base path plus /api by default', async () => {
    const { root, scanned } = await scan('api-default', [
      tab('Example Shop', plainRepo, { openapi: { spec: 'openapi.json' } }, { basePath: '/shop' }),
    ]);
    const specs = resolveApiSpecs(scanned, root);
    expect(specs).toHaveLength(1);
    expect(specs[0]).toMatchObject({ id: 'example-shop-api', label: 'Example Shop API', basePath: '/shop/api' });
    const data = await loadApiSpec(specs[0]);
    expect(Object.keys(data.paths)).toEqual(['/orders']);
  });

  it('keeps several specs on one site, next to the site\'s own', async () => {
    const { root, scanned } = await scan(
      'api-many',
      [
        tab('One', plainRepo, { openapi: { spec: 'openapi.json' } }, { basePath: '/one' }),
        tab('Two', plainRepo, { openapi: { spec: 'openapi.json', basePath: '/two/reference' } }, { basePath: '/two' }),
      ],
      { openapi: { spec: './site-openapi.json' } },
    );
    expect(resolveApiSpecs(scanned, root).map((s) => s.basePath)).toEqual(['/api', '/one/api', '/two/reference']);
  });

  it('fails when the declared spec is not in the cloned docs folder', async () => {
    await expect(scan('api-missing', [tab('Shop', plainRepo, { openapi: { spec: 'nope.json' } })])).rejects.toThrow(
      /openapi\.spec "nope\.json" is not in the cloned docs folder/,
    );
  });

  it('fails when the spec points outside the clone', async () => {
    await expect(scan('api-escape', [tab('Shop', plainRepo, { openapi: { spec: '../../../../etc/hosts' } })])).rejects.toThrow(
      /points outside the cloned docs folder/,
    );
  });

  it('rejects openapi on a project that is not a git tab', async () => {
    const card: HubProject = { name: 'Card', description: 'd', source: { kind: 'none' }, placement: { kind: 'card', href: '#' }, openapi: { spec: 'x.json' } };
    await expect(scan('api-card', [card, tab('Shop', plainRepo)])).rejects.toThrow(/openapi needs source\.kind "git" and placement\.kind "tab"/);
  });

  it('rejects an API reference on the base path of a section', async () => {
    await expect(
      scan('api-dup', [
        tab('One', plainRepo, {}, { basePath: '/one' }),
        tab('Two', plainRepo, { openapi: { spec: 'openapi.json', basePath: '/one' } }, { basePath: '/two' }),
      ]),
    ).rejects.toThrow(/Base path "\/one" is used twice/);
  });

  it('rejects an API reference nested inside another', async () => {
    await expect(
      scan('api-nested', [tab('Two', plainRepo, { openapi: { spec: 'openapi.json', basePath: '/api/v2' } }, { basePath: '/two' })], {
        openapi: { spec: './site-openapi.json' },
      }),
    ).rejects.toThrow(/lies inside the one of openapi\.spec/);
  });

  it('leaves out a required: false project whose spec is invalid, instead of failing the build', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('api-optional-bad', [
      tab('Shop', plainRepo, { required: false, openapi: { spec: 'broken.json' } }, { basePath: '/shop' }),
    ]);
    expect(scanned.sections!.map((s) => s.label)).toEqual(['Home']);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/left out \(required: false\).*not valid JSON/);
    warn.mockRestore();
  });

  it('fails a required project whose spec is invalid during the scan', async () => {
    await expect(scan('api-bad', [tab('Shop', plainRepo, { openapi: { spec: 'nopaths.json' } })])).rejects.toThrow(/has no "paths" object/);
  });

  it('fails when a page of the project lies where its API reference would be served', async () => {
    const project = tab('Shop', draftFirstRepo, { openapi: { spec: 'public/openapi.json' } }, { basePath: '/shop' });
    (project.source as any).path = 'docs';
    await expect(scan('api-hides-page', [project])).rejects.toThrow(/its page "Guide\/api\.md" lies inside its API reference at "\/shop\/api"/);
  });

  it('refuses a spec that is a link to a file outside the docs folder', async () => {
    const outside = join(work, 'outside-spec.json');
    writeFileSync(outside, SPEC);
    const repo = makeRepo('linked-spec', { 'docs/public/index.md': '# Home\n' });
    symlinkSync(outside, join(repo, 'docs/public/openapi.json'));
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'add', '-A'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', 'link'], { cwd: repo });
    await expect(scan('api-link', [tab('Shop', repo, { openapi: { spec: 'openapi.json' } })])).rejects.toThrow(/holds a link \(openapi\.json\) to files outside source\.path/);
  });

  it('gives each reference a navigation id no section has', async () => {
    const { root, scanned } = await scan(
      'api-ids',
      [tab('Shop', plainRepo, { openapi: { spec: 'openapi.json' } }, { basePath: '/shop' })],
      { sections: [{ label: 'Home', docsDir: './docs' }, { label: 'API', docsDir: './docs', basePath: '/reference' }], openapi: { spec: './site-openapi.json' } },
    );
    const ids = resolveApiSpecs(scanned, root).map((s) => s.id);
    expect(ids).toEqual(['api-2', 'shop-api']);
  });

  it('fails loudly on a spec that is not valid JSON, is YAML, or has no paths', async () => {
    const at = (file: string) => ({ specPath: join(plainRepo, 'docs/public', file), owner: 'hub project "Shop"' });
    await expect(loadApiSpec(at('broken.json'))).rejects.toThrow(/hub project "Shop".*is not valid JSON/);
    await expect(loadApiSpec(at('yaml.yaml'))).rejects.toThrow(/convert the YAML file to JSON/);
    await expect(loadApiSpec(at('nopaths.json'))).rejects.toThrow(/has no "paths" object/);
    await expect(loadApiSpec(at('gone.json'))).rejects.toThrow(/not found/);
  });
});

describe('resolveSections after a scan', () => {
  it('resolves hub sections to absolute folders inside the clone', async () => {
    const { root, scanned } = await scan('resolve', [tab('Example Shop', plainRepo, {}, { basePath: '/shop' })]);
    const sections = await resolveSections(scanned, root);
    const shop = sections.find((s) => s.basePath === '/shop');
    expect(shop?.docsDir).toMatch(/docs\/public$/);
  });
});

describe('products', () => {
  it('ties every pulled section to its project, which records its key and home', async () => {
    const project = tab('Shop', configRepo, {}, { basePath: '/shop', sections: 'all' });
    const { scanned } = await scan('product-keys', [project]);
    const pulled = scanned.sections!.filter((s) => s.basePath?.startsWith('/shop'));
    expect(pulled.length).toBeGreaterThan(1);
    expect(new Set(pulled.map((s) => s.product))).toEqual(new Set(['shop']));
    expect(scanned.sections!.find((s) => s.label === 'Home')?.product).toBeUndefined();
    const recorded = scanned.hub!.projects!.find((p) => p.name === 'Shop')!;
    expect(recorded).toMatchObject({ productKey: 'shop', homePath: '/shop' });
  });

  it('gives two projects whose names slug alike distinct keys', async () => {
    const { scanned } = await scan('product-dup', [
      tab('Example Shop', plainRepo, {}, { basePath: '/a' }),
      tab('Example-Shop', plainRepo, {}, { basePath: '/b' }),
    ]);
    const keys = scanned.hub!.projects!.map((p) => p.productKey);
    expect(keys).toEqual(['example-shop', 'example-shop-2']);
    expect(scanned.sections!.find((s) => s.basePath === '/b')?.product).toBe('example-shop-2');
  });

  it('records no product for a tab that was left out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { scanned } = await scan('product-failed', [tab('Gone', join(work, 'repos', 'does-not-exist'), { required: false })]);
    expect(scanned.hub!.projects![0].productKey).toBeUndefined();
    expect(scanned.hub!.projects![0].homePath).toBeUndefined();
    warn.mockRestore();
  });
});
