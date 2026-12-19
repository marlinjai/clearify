/**
 * The overview page of a product (`layout: overview` in its frontmatter): a
 * fixed template, so every product starts the same way. What it is
 * (`summary`), who it is for (`audience`), what it does (`features`, each
 * linked to its page), how to get it (`access`), and where to go next
 * (`quickstart`, `reference`). The page's own Markdown follows below.
 *
 * Pure: read by `clearify check` and by the theme.
 */

export interface OverviewFeature {
  title: string;
  description?: string;
  href: string;
}

export interface Overview {
  title: string;
  summary: string;
  audience: string;
  features: OverviewFeature[];
  access: string;
  quickstart: string;
  reference: string;
}

/** Ids of the template's own sections; a heading of the body never gets one. */
export const OVERVIEW_SECTION_IDS = { features: 'features', access: 'get-access' } as const;

export const LAYOUTS = ['overview'] as const;

const TEXT_FIELDS = ['title', 'summary', 'audience', 'access', 'quickstart', 'reference'] as const;

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** What is missing or wrong in an overview page's frontmatter, one line each. */
export function overviewProblems(frontmatter: Record<string, unknown>): string[] {
  const problems: string[] = [];
  for (const field of TEXT_FIELDS) {
    if (!text(frontmatter[field])) problems.push(`${field}: required on an overview page (a non-empty text)`);
  }
  const features = frontmatter.features;
  if (!Array.isArray(features) || features.length === 0) {
    problems.push('features: required on an overview page (a list of { title, description, href })');
  } else {
    features.forEach((feature, i) => {
      const f = (feature ?? {}) as Record<string, unknown>;
      if (typeof feature !== 'object' || Array.isArray(feature)) {
        problems.push(`features[${i}]: must be { title, description, href }`);
        return;
      }
      if (!text(f.title)) problems.push(`features[${i}].title: required`);
      if (!text(f.href)) problems.push(`features[${i}].href: required (the page that explains it)`);
      if (f.description !== undefined && typeof f.description !== 'string') problems.push(`features[${i}].description: must be a text`);
    });
  }
  return problems;
}

/** The overview of a page, or undefined when its frontmatter does not make one. */
export function overviewOf(frontmatter: Record<string, unknown> | undefined): Overview | undefined {
  if (!frontmatter || frontmatter.layout !== 'overview' || overviewProblems(frontmatter).length > 0) return undefined;
  return {
    title: text(frontmatter.title)!,
    summary: text(frontmatter.summary)!,
    audience: text(frontmatter.audience)!,
    access: text(frontmatter.access)!,
    quickstart: text(frontmatter.quickstart)!,
    reference: text(frontmatter.reference)!,
    features: (frontmatter.features as Record<string, unknown>[]).map((f) => ({
      title: text(f.title)!,
      href: text(f.href)!,
      ...(text(f.description) ? { description: text(f.description)! } : {}),
    })),
  };
}

/**
 * The template's content as Markdown, for search and the LLM files, which
 * read Markdown rather than the rendered page. Links keep their written
 * addresses, like the body's.
 */
export function overviewMarkdown(frontmatter: Record<string, unknown>): string | undefined {
  const overview = overviewOf(frontmatter);
  if (!overview) return undefined;
  const features = overview.features
    .map((f) => `- [${f.title}](${f.href})${f.description ? `: ${f.description}` : ''}`)
    .join('\n');
  return [
    overview.summary,
    `For: ${overview.audience}`,
    `Start with the [Quickstart](${overview.quickstart}), or read the [Reference](${overview.reference}).`,
    `## Features\n\n${features}`,
    `## Get access\n\n${overview.access}`,
  ].join('\n\n');
}

/** Every address an overview page links to, as written, for the build to resolve. */
export function overviewAddresses(frontmatter: Record<string, unknown>): string[] {
  if (frontmatter.layout !== 'overview') return [];
  const out = [frontmatter.quickstart, frontmatter.reference];
  if (Array.isArray(frontmatter.features)) for (const f of frontmatter.features) out.push((f as Record<string, unknown> | null)?.href);
  return [...new Set(out.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()))];
}
