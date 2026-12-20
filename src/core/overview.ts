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

/** The template's own sections that may carry older anchors. */
export type OverviewSection = 'features' | 'access';

export interface Overview {
  title: string;
  summary: string;
  audience: string;
  features: OverviewFeature[];
  access: string;
  quickstart: string;
  reference: string;
  /**
   * Older ids each template section also answers to (`anchors` in the
   * frontmatter), so links written before a page moved to the template, such
   * as `#getting-access`, still land on the section.
   */
  anchors: Record<OverviewSection, string[]>;
}

/** One piece of an `access` paragraph: text, a link, or inline code. */
export type InlinePart =
  | { kind: 'text'; value: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'code'; value: string };

// `(?<!!)`: an image (`![alt](src)`) is not a link and stays text.
const INLINE = /(?<!!)\[([^\]\n]+)\]\(([^()\s]+)\)|`([^`\n]+)`/g;

/**
 * An `access` paragraph split into text, links (`[text](href)`) and inline
 * code, the Markdown it may use: everything else stays text as written,
 * including images, a link's text (shown as written, backticks too) and an
 * address with parentheses or a title (the whole link stays text).
 */
export function inlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) parts.push({ kind: 'text', value: text.slice(last, m.index) });
    if (m[3] !== undefined) parts.push({ kind: 'code', value: m[3] });
    else parts.push({ kind: 'link', text: m[1], href: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) });
  return parts;
}

const ANCHOR = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SECTIONS: OverviewSection[] = ['features', 'access'];

/** The `anchors` frontmatter, read leniently: each value a text or a list. */
function anchorLists(value: unknown): Record<OverviewSection, unknown[]> {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const list = (v: unknown) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  return { features: list(raw.features), access: list(raw.access) };
}

/** Problems with an overview page's `anchors`, one line each. */
function anchorProblems(value: unknown): string[] {
  if (value === undefined) return [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return ['anchors: must be { features, access }, each an id or a list of ids'];
  }
  const problems: string[] = [];
  for (const key of Object.keys(value)) {
    if (!(SECTIONS as string[]).includes(key)) problems.push(`anchors.${key}: not a template section (features, access)`);
  }
  const seen = new Set<string>();
  const own = new Set<string>(Object.values(OVERVIEW_SECTION_IDS));
  const lists = anchorLists(value);
  for (const section of SECTIONS) {
    for (const id of lists[section]) {
      if (typeof id !== 'string' || !ANCHOR.test(id)) {
        problems.push(`anchors.${section}: "${String(id)}" is not an id (lower case letters, digits and single hyphens)`);
      } else if (own.has(id)) {
        problems.push(`anchors.${section}: "${id}" is already a template section's own id`);
      } else if (seen.has(id)) {
        problems.push(`anchors.${section}: "${id}" is listed twice`);
      }
      if (typeof id === 'string') seen.add(id);
    }
  }
  return problems;
}

/** The older ids an overview page's sections answer to, valid ones only. */
export function overviewAnchors(frontmatter: Record<string, unknown>): Record<OverviewSection, string[]> {
  const lists = anchorLists(frontmatter.anchors);
  const valid = (ids: unknown[]) => ids.filter((id): id is string => typeof id === 'string' && ANCHOR.test(id));
  return { features: valid(lists.features), access: valid(lists.access) };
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
  problems.push(...anchorProblems(frontmatter.anchors));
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
    anchors: overviewAnchors(frontmatter),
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
  if (typeof frontmatter.access === 'string') {
    for (const part of inlineParts(frontmatter.access)) if (part.kind === 'link') out.push(part.href);
  }
  return [...new Set(out.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()))];
}
