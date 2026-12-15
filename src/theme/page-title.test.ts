import { describe, it, expect } from 'vitest';
import { pageTitle } from './page-title.js';

describe('pageTitle', () => {
  it('joins a page title and the site name', () => {
    expect(pageTitle('Get started', 'Example Docs')).toBe('Get started | Example Docs');
  });
  it('never repeats the site name', () => {
    expect(pageTitle('Example Docs', 'Example Docs')).toBe('Example Docs');
    expect(pageTitle(' example docs ', 'Example Docs')).toBe('Example Docs');
  });
  it('uses the site name alone without a title', () => {
    expect(pageTitle(undefined, 'Example Docs')).toBe('Example Docs');
    expect(pageTitle('  ', 'Example Docs')).toBe('Example Docs');
  });
});
