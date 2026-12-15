import type { HubProject } from '../../types/index.js';

/**
 * Projects by group. Groups named in `order` come first, in that order; the
 * others follow in the order they first appear in the project list. Projects
 * keep their list order within a group.
 */
export function groupProjects(
  projects: HubProject[],
  order: string[] = [],
): { groups: { name: string; projects: HubProject[] }[]; ungrouped: HubProject[] } {
  const byName = new Map<string, HubProject[]>();
  const ungrouped: HubProject[] = [];
  for (const project of projects) {
    if (!project.group) {
      ungrouped.push(project);
      continue;
    }
    if (!byName.has(project.group)) byName.set(project.group, []);
    byName.get(project.group)!.push(project);
  }
  const names = [
    ...new Set(order.filter((name) => byName.has(name))),
    ...[...byName.keys()].filter((name) => !order.includes(name)),
  ];
  return { groups: names.map((name) => ({ name, projects: byName.get(name)! })), ungrouped };
}
