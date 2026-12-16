import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { withThemeBootstrap, THEME_BOOTSTRAP_SCRIPT } from './theme-bootstrap.js';

const template = '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n  </head>\n</html>';

describe('withThemeBootstrap', () => {
  it('writes a fixed dark mode into <html>', () => {
    expect(withThemeBootstrap(template, 'dark')).toContain('<html lang="en" class="dark" style="color-scheme: dark">');
  });
  it('writes a fixed light mode as color-scheme only', () => {
    const html = withThemeBootstrap(template, 'light');
    expect(html).toContain('<html lang="en" style="color-scheme: light">');
    expect(html).not.toContain('<script');
  });
  it('puts the script first in <head> in auto mode', () => {
    const html = withThemeBootstrap(template, 'auto');
    expect(html).toContain(`<meta charset="UTF-8" />\n    ${THEME_BOOTSTRAP_SCRIPT}`);
    // The charset stays where the browser looks for it.
    expect(html.indexOf('<meta charset')).toBeLessThan(1024);
    expect(html).toContain('<html lang="en">');
  });

  const run = (stored: string | null, systemDark: boolean) => {
    const classes = new Set<string>();
    const root = { classList: { add: (c: string) => classes.add(c) }, style: {} as Record<string, string> };
    const body = THEME_BOOTSTRAP_SCRIPT.replace(/^<script>/, '').replace(/<\/script>$/, '');
    new Function('localStorage', 'matchMedia', 'document', body)(
      { getItem: () => stored },
      () => ({ matches: systemDark }),
      { documentElement: root },
    );
    return { dark: classes.has('dark'), scheme: root.style.colorScheme };
  };
  it.each([
    [null, true, true],
    [null, false, false],
    ['light', true, false],
    ['dark', false, true],
    ['nonsense', true, true],
  ])('script: stored %s, system dark %s -> dark %s', (stored, systemDark, dark) => {
    const r = run(stored as string | null, systemDark as boolean);
    expect(r.dark).toBe(dark);
    expect(r.scheme).toBe(dark ? 'dark' : 'light');
  });
  it('blocked storage still follows the system setting', () => {
    const classes = new Set<string>();
    const root = { classList: { add: (c: string) => classes.add(c) }, style: {} as Record<string, string> };
    const body = THEME_BOOTSTRAP_SCRIPT.replace(/^<script>/, '').replace(/<\/script>$/, '');
    new Function('localStorage', 'matchMedia', 'document', body)({ getItem: () => { throw new Error('denied'); } }, () => ({ matches: true }), { documentElement: root });
    expect(classes.has('dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
  });
  it('puts the script first in <head> when there is no charset', () => {
    expect(withThemeBootstrap('<html><head><title>x</title></head></html>', 'auto')).toContain(`<head>\n    ${THEME_BOOTSTRAP_SCRIPT}<title>`);
  });
  it('the documented Content Security Policy hash matches the script', () => {
    const body = THEME_BOOTSTRAP_SCRIPT.replace(/^<script>/, '').replace(/<\/script>$/, '');
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    for (const doc of ['docs/public/configuration.md', 'docs/public/changelog.md']) {
      expect(readFileSync(doc, 'utf8')).toContain(hash);
    }
  });
});
