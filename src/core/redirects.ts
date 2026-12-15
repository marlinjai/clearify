import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import type { RedirectRule } from '../types/index.js';

/** One `_redirects` line per rule: `from to status`. */
export function renderRedirects(rules: RedirectRule[]): string {
  return rules.map((r) => `${r.from} ${r.to} ${r.status ?? 301}`).join('\n') + (rules.length ? '\n' : '');
}

/**
 * Write the configured redirects to `<outDir>/_redirects`. A `_redirects` the
 * site already ships (from its public folder) is kept, and the configured
 * rules come after it. Returns the number of rules written. Throws when two
 * rules share a `from`, since the host would silently use only the first.
 */
export function writeRedirects(outDir: string, rules: RedirectRule[]): number {
  if (rules.length === 0) return 0;
  const seen = new Set<string>();
  for (const r of rules) {
    if (seen.has(r.from)) throw new Error(`clearify config: two redirects share \`from\` "${r.from}"`);
    seen.add(r.from);
  }
  const file = resolve(outDir, '_redirects');
  const existing = existsSync(file) ? readFileSync(file, 'utf-8') : '';
  const prefix = existing && !existing.endsWith('\n') ? `${existing}\n` : existing;
  writeFileSync(file, prefix + renderRedirects(rules));
  return rules.length;
}
