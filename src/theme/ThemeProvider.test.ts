import { afterEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ThemeProvider, followsSystem, useTheme } from './ThemeProvider.js';

function Probe() {
  return React.createElement('span', null, useTheme().theme);
}

function browser({ stored, systemDark, rootDark }: { stored: string | null; systemDark: boolean; rootDark: boolean }) {
  const g = globalThis as Record<string, unknown>;
  g.window = { matchMedia: () => ({ matches: systemDark }) };
  g.localStorage = { getItem: () => stored, setItem: () => {} };
  g.document = { documentElement: { classList: { contains: (c: string) => rootDark && c === 'dark' } } };
}

function renderedTheme(mode: 'light' | 'dark' | 'auto') {
  const html = renderToString(React.createElement(ThemeProvider, { mode, children: React.createElement(Probe) }));
  return html.replace(/<[^>]+>/g, '');
}

afterEach(() => {
  const g = globalThis as Record<string, unknown>;
  delete g.window;
  delete g.localStorage;
  delete g.document;
});

describe('ThemeProvider initial theme', () => {
  it('auto mode takes the stored choice over a dark class another provider left', () => {
    // The public site in dark mode set <html class="dark">; the admin (auto)
    // mounts next and must follow the stored light choice.
    browser({ stored: 'light', systemDark: true, rootDark: true });
    expect(renderedTheme('auto')).toBe('light');
  });
  it('auto mode falls back to the system setting', () => {
    browser({ stored: null, systemDark: true, rootDark: false });
    expect(renderedTheme('auto')).toBe('dark');
  });
  it('auto mode ignores an invalid stored value', () => {
    browser({ stored: 'sepia', systemDark: false, rootDark: true });
    expect(renderedTheme('auto')).toBe('light');
  });
  it('a fixed mode wins over storage', () => {
    browser({ stored: 'light', systemDark: false, rootDark: false });
    expect(renderedTheme('dark')).toBe('dark');
  });
});

describe('followsSystem', () => {
  it('follows the system only before any choice', () => {
    expect(followsSystem(false, null)).toBe(true);
    expect(followsSystem(false, 'light')).toBe(false);
  });
  it('a choice on this page holds even when storage kept nothing', () => {
    expect(followsSystem(true, null)).toBe(false);
  });
});
