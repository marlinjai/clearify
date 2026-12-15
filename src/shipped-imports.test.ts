import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

// src/theme and src/client are published as source and compiled by the
// consuming site, so every file they import must be in package.json "files"
// (2.8.0 shipped a theme file importing src/core/theme-css.ts, which was not).
const root = resolve(__dirname, '..');
const files: string[] = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')).files;
const shipped = (path: string) => files.some((f) => path === f || path.startsWith(`${f}/`));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(tsx?|mjs|js)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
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
      for (const m of text.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'";]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm)) {
        const target = resolve(dirname(file), m[1]).replace(/\.js$/, '');
        const candidates = ['.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.tsx', ''].map((ext) => target + ext);
        const found = candidates.find((c) => {
          try {
            return statSync(c).isFile();
          } catch {
            return false;
          }
        });
        if (!found) continue;
        const rel = relative(root, found).split('\\').join('/');
        if (!shipped(rel)) missing.push(`${relative(root, file)} imports ${rel}`);
        else if (!seen.has(found)) {
          seen.add(found);
          queue.push(found);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
