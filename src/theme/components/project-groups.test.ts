import { describe, it, expect } from 'vitest';
import { groupProjects } from './project-groups.js';
import type { HubProject } from '../../types/index.js';

const p = (name: string, group?: string): HubProject => ({
  name,
  description: 'd',
  group,
  source: { kind: 'none' },
  placement: { kind: 'card', href: '#' },
});

const projects = [p('Lib A', 'Libraries and tools'), p('App A', 'Apps'), p('Loose'), p('Store', 'Platform'), p('App B', 'Apps')];

describe('groupProjects', () => {
  it('keeps first-appearance order without a configured order', () => {
    const { groups, ungrouped } = groupProjects(projects);
    expect(groups.map((g) => g.name)).toEqual(['Libraries and tools', 'Apps', 'Platform']);
    expect(groups[1].projects.map((x) => x.name)).toEqual(['App A', 'App B']);
    expect(ungrouped.map((x) => x.name)).toEqual(['Loose']);
  });

  it('puts configured groups first, in that order, and the rest after', () => {
    const { groups } = groupProjects(projects, ['Apps', 'Platform', 'Not used']);
    expect(groups.map((g) => g.name)).toEqual(['Apps', 'Platform', 'Libraries and tools']);
  });
});

describe('groupProjects with a repeated group in the order', () => {
  it('renders the group once', () => {
    const p = { name: 'A1', description: '', group: 'A' } as any;
    expect(groupProjects([p], ['A', 'A']).groups.map((g) => g.name)).toEqual(['A']);
  });
});
