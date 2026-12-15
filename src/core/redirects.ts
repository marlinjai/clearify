import { writeFileSync } from 'fs';
import { resolve } from 'path';
import type { RedirectRule } from '../types/index.js';

// Cloudflare Pages limits (https://developers.cloudflare.com/pages/configuration/redirects/):
// 2,000 static and 100 dynamic rules (a splat or a placeholder), 1,000 characters
// per rule. A host silently ignores rules past the limit, so the build refuses them.
export const MAX_STATIC_REDIRECTS = 2000;
export const MAX_DYNAMIC_REDIRECTS = 100;
export const MAX_REDIRECT_LINE = 1000;

/** One `_redirects` line per rule: `from to status`. */
export function renderRedirects(rules: RedirectRule[]): string {
  return rules.map((r) => `${r.from} ${r.to} ${r.status ?? 301}`).join('\n') + (rules.length ? '\n' : '');
}

/**
 * Problems a host would not report: it uses the first matching rule and
 * silently ignores the rest. Returns one message per problem, empty if none.
 */
export function validateRedirects(rules: RedirectRule[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  let dynamic = 0;
  for (const [i, r] of rules.entries()) {
    if (seen.has(r.from)) problems.push(`two redirects share \`from\` "${r.from}"`);
    seen.add(r.from);
    const isDynamic = r.from.includes('*') || /\/:[A-Za-z]/.test(r.from);
    if (isDynamic) dynamic++;
    if (r.to.includes(':splat') && !r.from.includes('*')) {
      problems.push(`redirect "${r.from}" uses :splat in \`to\` but has no * in \`from\``);
    }
    const shadow = rules.slice(0, i).find((e) => e.from.endsWith('*') && r.from.startsWith(e.from.slice(0, -1)));
    if (shadow) problems.push(`redirect "${r.from}" never applies: the earlier "${shadow.from}" matches first`);
    if (renderRedirects([r]).trimEnd().length > MAX_REDIRECT_LINE) {
      problems.push(`redirect "${r.from.slice(0, 40)}..." is longer than ${MAX_REDIRECT_LINE} characters`);
    }
  }
  if (dynamic > MAX_DYNAMIC_REDIRECTS) problems.push(`${dynamic} dynamic redirects (with * or :placeholder), the host allows ${MAX_DYNAMIC_REDIRECTS}`);
  if (rules.length - dynamic > MAX_STATIC_REDIRECTS) problems.push(`${rules.length - dynamic} static redirects, the host allows ${MAX_STATIC_REDIRECTS}`);
  return problems;
}

/**
 * Write the configured redirects to `<outDir>/_redirects`. Returns the number
 * of rules written. Throws on any problem validateRedirects finds.
 */
export function writeRedirects(outDir: string, rules: RedirectRule[]): number {
  if (rules.length === 0) return 0;
  const problems = validateRedirects(rules);
  if (problems.length > 0) throw new Error(`clearify config: ${problems.join('; ')}`);
  writeFileSync(resolve(outDir, '_redirects'), renderRedirects(rules));
  return rules.length;
}
