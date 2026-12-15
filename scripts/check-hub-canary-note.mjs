#!/usr/bin/env node
// CI check for pull requests: a change to what a hub builds or refuses must
// carry a "Hub canary:" line in its description (see AGENTS.md). The canary
// needs a real hub and its sources, which CI cannot read, so it runs before
// the push and this check makes skipping it visible.
//   node scripts/check-hub-canary-note.mjs <base ref>   (PR_BODY in the environment)
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The files that decide which pages a hub builds, refuses or renames.
export const HUB_PATHS = [
  'src/core/config.ts',
  'src/core/remote.ts',
  'src/core/openapi-parser.ts',
  'src/core/llms-txt.ts',
  'src/core/heading-ids.ts',
  'src/node/build.ts',
  'src/node/check-public.ts',
  'src/vite-plugin/index.ts',
];

export function needsCanaryNote(changed) {
  return changed.filter((f) => HUB_PATHS.includes(f));
}

export function hasCanaryNote(body) {
  // Optional quote, heading or list marker, optional bold, then a value.
  return /^[ \t]*(?:>[ \t]*)*(?:#{1,6}[ \t]+|[-*+][ \t]+|\d+[.)][ \t]+)?(?:\*\*)?Hub canary(?:\*\*)?:(?:\*\*)?[ \t]*\**[ \t]*[^\s*:]/im.test(body ?? '');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  if (!base) {
    console.error('usage: check-hub-canary-note.mjs <base ref>');
    process.exit(2);
  }
  const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf-8' })
    .split('\n')
    .filter(Boolean);
  const hubFiles = needsCanaryNote(changed);
  if (hubFiles.length === 0) {
    console.log('hub canary note: not needed (no hub behaviour files changed)');
  } else if (hasCanaryNote(process.env.PR_BODY)) {
    console.log(`hub canary note: present (${hubFiles.join(', ')} changed)`);
  } else {
    console.error(
      `hub canary note: missing. This pull request changes ${hubFiles.join(', ')}; run ` +
        '`pnpm build && pnpm hub-canary --hub <hub checkout> --ref origin/main` and add its summary ' +
        'to the description on a line starting "Hub canary:" (AGENTS.md).',
    );
    process.exit(1);
  }
}
