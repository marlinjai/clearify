import { describe, it, expect } from 'vitest';
import { matchPageRoute } from './route-match.js';
import { pagePath } from './page-path.js';
import { hoistPreloads } from '../node/build.js';

const load = () => Promise.resolve({});
const routes = [
  { path: '/', component: load },
  { path: '/guide', component: load },
  { path: '/api/*', component: load },
  { path: '/old', redirectTo: '/guide' },
];

describe('matchPageRoute', () => {
  it('matches with and without a trailing slash', () => {
    expect(matchPageRoute(routes, '/guide')?.path).toBe('/guide');
    expect(matchPageRoute(routes, '/guide/')?.path).toBe('/guide');
  });
  it('matches a catch-all API route', () => {
    expect(matchPageRoute(routes, '/api/orders/get')?.path).toBe('/api/*');
  });
  it('finds no page for an unknown address or a redirect', () => {
    expect(matchPageRoute(routes, '/does/not/exist')).toBeUndefined();
    expect(matchPageRoute(routes, '/old')).toBeUndefined();
  });
});

describe('pagePath', () => {
  it.each([
    ['/', '/'],
    ['/guide/', '/guide'],
    ['/guide', '/guide'],
    ['/a/b//', '/a/b'],
  ])('%s -> %s', (input, expected) => expect(pagePath(input)).toBe(expected));
});

describe('hoistPreloads', () => {
  it('moves leading link tags out of the page markup', () => {
    const r = hoistPreloads('<link rel="preload" as="image" href="/a.svg"/><link rel="preload" as="image" href="/b.png"/><div>x</div>');
    expect(r.preloads).toEqual(['<link rel="preload" as="image" href="/a.svg"/>', '<link rel="preload" as="image" href="/b.png"/>']);
    expect(r.body).toBe('<div>x</div>');
  });
  it('leaves markup without leading links alone, including links further in', () => {
    const html = '<div><link rel="stylesheet" href="/x.css"/></div>';
    expect(hoistPreloads(html)).toEqual({ body: html, preloads: [] });
  });
});
