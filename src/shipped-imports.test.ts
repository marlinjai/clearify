import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

// src/theme and src/client are published as source and compiled by the
// consuming site, so every file they import must be in package.json "files"
// (2.8.0 shipped a theme file importing src/core/theme-css.ts, which was not).
const root = resolve(__dirname, '..');
const files: string[] = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')).files;
const shipped = (path: string) =>
  !/\.test\./.test(path) && files.some((f) => !f.startsWith('!') && (path === f || path.startsWith(`${f}/`)));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(tsx?|jsx?|mjs|css)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
  });
}

describe('published source imports', () => {
  it('imports only files the package ships', () => {
    const missing: string[] = [];
    const queue = [...sources(join(root, 'src/theme')), ...sources(join(root, 'src/client'))];
    const seen = new Set(queue);
    while (queue.length) {
      const file = queue.pop()!;
      const text = readFileSync(file, 'utf-8');
      // Static imports and re-exports (not type-only), side-effect imports,
      // dynamic import() calls, and CSS @import of a relative file.
      const specifiers = [
        ...text.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'";]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm),
        ...text.matchAll(/^\s*import\s+['"](\.{1,2}\/[^'"]+)['"]/gm),
        ...text.matchAll(/\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g),
        ...text.matchAll(/@import\s+['"](\.{1,2}\/[^'"]+)['"]/g),
      ].map((m) => m[1]);
      for (const spec of specifiers) {
        const target = resolve(dirname(file), spec);
        const base = target.replace(/\.js$/, '');
        const candidates = [target, ...['.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.tsx'].map((ext) => base + ext)];
        const found = candidates.find((c) => {
          try {
            return statSync(c).isFile();
          } catch {
            return false;
          }
        });
        if (!found) {
          missing.push(`${relative(root, file)} imports ${spec}, which does not resolve`);
          continue;
        }
        const rel = relative(root, found).split('\\').join('/');
        if (!shipped(rel)) missing.push(`${relative(root, file)} imports ${rel}`);
        else if (!seen.has(found) && /\.(tsx?|jsx?|mjs)$/.test(found)) {
          seen.add(found);
          queue.push(found);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
