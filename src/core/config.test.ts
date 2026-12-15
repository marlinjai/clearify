import { describe, it, expect } from 'vitest';
import { ClearifyDataSchema } from './config.js';

describe('ClearifyDataSchema: hub project source+placement', () => {
  it('accepts source:none + placement:card', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'A',
            description: 'd',
            source: { kind: 'none' },
            placement: { kind: 'card', href: 'https://a' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    const p = parsed.hub!.projects[0];
    expect(p.source.kind).toBe('none');
    expect(p.placement.kind).toBe('card');
  });

  it('accepts source:git + placement:tab with default sections', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'B',
            description: 'd',
            source: { kind: 'git', repo: 'https://example.com/r.git', ref: 'main', path: 'docs/public' },
            placement: { kind: 'tab' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    const p = parsed.hub!.projects[0];
    expect(p.source).toMatchObject({ kind: 'git', repo: 'https://example.com/r.git' });
    expect(p.placement.kind).toBe('tab');
  });

  it('accepts source:git + placement:tab with sections:all', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'C',
            description: 'd',
            source: { kind: 'git', repo: 'https://example.com/r.git' },
            placement: { kind: 'tab', sections: 'all' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    const placement = parsed.hub!.projects[0].placement;
    if (placement.kind !== 'tab') throw new Error('expected tab');
    expect(placement.sections).toBe('all');
  });

  it('accepts source:git + placement:nested with into + docsPath', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'D',
            description: 'd',
            source: { kind: 'git', repo: 'https://example.com/r.git' },
            placement: { kind: 'nested', into: 'architecture', docsPath: 'docs', group: 'Services' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    const placement = parsed.hub!.projects[0].placement;
    if (placement.kind !== 'nested') throw new Error('expected nested');
    expect(placement.into).toBe('architecture');
    expect(placement.docsPath).toBe('docs');
    expect(placement.group).toBe('Services');
  });

  it('accepts source:url (reserved, typed only)', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'E',
            description: 'd',
            source: { kind: 'url', url: 'https://example.com/spec.json' },
            placement: { kind: 'card', href: 'https://example.com' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    expect(parsed.hub!.projects[0].source.kind).toBe('url');
  });

  it('accepts source:inline (reserved, typed only)', () => {
    const data = {
      hub: {
        projects: [
          {
            name: 'F',
            description: 'd',
            source: { kind: 'inline', markdown: '# hi' },
            placement: { kind: 'card', href: 'https://example.com' },
          },
        ],
      },
    };
    const parsed = ClearifyDataSchema.parse(data);
    expect(parsed.hub!.projects[0].source.kind).toBe('inline');
  });

  it('rejects a project missing source or placement', () => {
    expect(() =>
      ClearifyDataSchema.parse({
        hub: { projects: [{ name: 'x', description: 'd' }] },
      }),
    ).toThrow();
  });

  it('rejects a placement:card without href', () => {
    expect(() =>
      ClearifyDataSchema.parse({
        hub: {
          projects: [
            {
              name: 'x',
              description: 'd',
              source: { kind: 'none' },
              placement: { kind: 'card' },
            },
          ],
        },
      }),
    ).toThrow();
  });

  it('rejects a source:git without repo', () => {
    expect(() =>
      ClearifyDataSchema.parse({
        hub: {
          projects: [
            {
              name: 'x',
              description: 'd',
              source: { kind: 'git' },
              placement: { kind: 'tab' },
            },
          ],
        },
      }),
    ).toThrow();
  });
});

describe('ClearifyDataSchema: hub tab options of 2.7', () => {
  it('keeps required, openapi and placement.basePath, so saving clearify.data.json does not drop them', () => {
    const project = {
      name: 'Example Shop',
      description: 'd',
      source: { kind: 'git', repo: 'https://example.com/shop.git', path: 'docs/public' },
      placement: { kind: 'tab', basePath: '/shop' },
      required: false,
      openapi: { spec: 'openapi.json', basePath: '/shop/reference' },
    };
    const parsed = ClearifyDataSchema.parse({ hub: { projects: [project] } });
    expect(parsed.hub!.projects[0]).toEqual({ ...project, status: 'active' });
  });

  it('rejects a malformed base path or an empty spec', () => {
    const base = { name: 'A', description: 'd', source: { kind: 'git', repo: 'r' } };
    expect(() => ClearifyDataSchema.parse({ hub: { projects: [{ ...base, placement: { kind: 'tab', basePath: 'shop/' } }] } })).toThrow();
    expect(() => ClearifyDataSchema.parse({ hub: { projects: [{ ...base, placement: { kind: 'tab' }, openapi: { spec: '' } }] } })).toThrow();
    expect(() => ClearifyDataSchema.parse({ hub: { projects: [{ ...base, placement: { kind: 'tab' }, openapi: { spec: 'a.json', basePath: '/a/' } }] } })).toThrow();
  });
});

describe('loadDataConfig', () => {
  it('fails loudly, naming the field, instead of dropping an invalid clearify.data.json', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('fs');
    const { tmpdir } = await import('os');
    const { join } = await import('path');
    const { loadDataConfig } = await import('./config.js');
    const root = mkdtempSync(join(tmpdir(), 'clearify-data-'));
    try {
      writeFileSync(join(root, 'clearify.data.json'), JSON.stringify({ theme: { primaryColor: 'red' } }));
      expect(() => loadDataConfig(root)).toThrow(/clearify\.data\.json is not a valid Clearify config: theme\.primaryColor/);
      writeFileSync(join(root, 'clearify.data.json'), '{ nope');
      expect(() => loadDataConfig(root)).toThrow(/is not valid JSON/);
      writeFileSync(join(root, 'clearify.data.json'), JSON.stringify({ theme: { primaryColor: '#52FFA5' }, hub: { projects: [], groups: ['Apps'] } }));
      expect(loadDataConfig(root)).toMatchObject({ theme: { primaryColor: '#52FFA5' }, hub: { groups: ['Apps'] } });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
