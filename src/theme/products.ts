import type { HubProject, NavigationItem, SectionNavigation } from '../types/index.js';
import { groupProjects } from './components/project-groups.js';

/**
 * Products of a hub: one per hub tab that was built. The build marks each
 * pulled section and API reference with its project's `product` key, and the
 * project with `productKey` and `homePath` (core/config.ts), so nothing here
 * is derived from names. Sections without a product belong to the site itself.
 */
export interface Product {
  key: string;
  name: string;
  homePath: string;
  icon?: string;
}

export interface ProductGroup {
  /** Undefined for products without a group. */
  name?: string;
  products: Product[];
}

/** Built tabs, grouped and ordered like the hub home's project grid. */
export function productGroups(hub: { projects?: HubProject[]; groups?: string[] } | null | undefined): ProductGroup[] {
  const built = (hub?.projects ?? []).filter(
    (p) => p.placement.kind === 'tab' && typeof p.homePath === 'string' && typeof p.productKey === 'string',
  );
  const toProduct = (p: HubProject): Product => ({ key: p.productKey!, name: p.name, homePath: p.homePath!, icon: p.icon });
  const { groups, ungrouped } = groupProjects(built, hub?.groups);
  const out: ProductGroup[] = groups.map((group) => ({ name: group.name, products: group.projects.map(toProduct) }));
  if (ungrouped.length > 0) out.push({ products: ungrouped.map(toProduct) });
  return out;
}

/** The section whose base path holds the address, the longest match winning. */
function matchSection(pathname: string, sections: SectionNavigation[]): SectionNavigation | undefined {
  // An address that is no page (the 404 page) belongs to the site itself,
  // even when a hub tab sits at "/".
  if (pathname === '') return sections.find((s) => s.basePath === '/' && s.product === undefined);
  let best: SectionNavigation | undefined;
  for (const section of sections) {
    const bp = section.basePath;
    const holds = bp === '/' ? true : pathname === bp || pathname.startsWith(`${bp}/`);
    if (holds && (!best || bp.length > best.basePath.length)) best = section;
  }
  return best;
}

/** The product key of the page at `pathname`; undefined for the site's own pages. */
export function activeProductKey(pathname: string, sections: SectionNavigation[]): string | undefined {
  return matchSection(pathname, sections)?.product;
}

export interface ProductSidebar {
  /** The product's documentation sections (pills when there are several). */
  docs: SectionNavigation[];
  /** The product's API reference, if it has one. */
  api?: SectionNavigation;
  /** Whether the page is the API reference itself. */
  onApi: boolean;
}

/** What the sidebar shows on a page: only the active product's sections. */
export function productSidebar(pathname: string, sections: SectionNavigation[]): ProductSidebar {
  const current = matchSection(pathname, sections);
  const key = current?.product;
  const mine = sections.filter((s) => s.product === key);
  const docs = mine.filter((s) => s.kind !== 'api');
  const api = mine.find((s) => s.kind === 'api');
  return { docs, api, onApi: !!api && current === api };
}

/**
 * The API reference as one sidebar entry: a link, or on the reference itself
 * a group with its overview and tags. Showing every operation of a large API
 * on each guide page would bury the guides.
 */
export function apiReferenceItem(api: SectionNavigation, onApi: boolean): NavigationItem {
  if (!onApi) return { label: 'API reference', path: api.basePath };
  return { label: 'API reference', children: [{ label: 'Overview', path: api.basePath }, ...api.navigation] };
}
