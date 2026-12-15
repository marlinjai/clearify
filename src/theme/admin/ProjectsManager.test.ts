import { describe, it, expect } from 'vitest';
import { projectToDraft, draftToProject } from './ProjectsManager.js';
import type { HubProject } from '../../types/index.js';

describe('admin project form round trip', () => {
  it('keeps required, placement.basePath, openapi and an explicit section list on save', () => {
    const project: HubProject = {
      name: 'Example Shop',
      description: 'Orders and carts',
      source: { kind: 'git', repo: 'https://example.com/shop.git', path: 'docs/public' },
      placement: { kind: 'tab', sections: ['Docs', 'Guides'], basePath: '/shop' },
      required: false,
      openapi: { spec: 'openapi.json', basePath: '/shop/reference' },
    };
    expect(draftToProject(projectToDraft(project))).toEqual(project);
  });

  it('writes nothing for the defaults', () => {
    const project: HubProject = {
      name: 'Example Shop',
      description: 'd',
      source: { kind: 'git', repo: 'https://example.com/shop.git', path: 'docs/public' },
      placement: { kind: 'tab' },
    };
    const saved = draftToProject(projectToDraft(project));
    expect(saved).toEqual(project);
    expect('required' in saved).toBe(false);
  });

  it('drops openapi when the project is no longer a git tab', () => {
    const draft = projectToDraft({
      name: 'A',
      description: 'd',
      source: { kind: 'git', repo: 'r', path: 'docs/public' },
      placement: { kind: 'tab' },
      openapi: { spec: 'openapi.json' },
    });
    draft.placementKind = 'card';
    draft.cardHref = 'https://example.com';
    expect(draftToProject(draft).openapi).toBeUndefined();
  });
});
