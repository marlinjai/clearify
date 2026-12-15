import { describe, it, expect } from 'vitest';
import { primaryPalette, themeOverrideCss, contrastRatio } from './theme-css.js';

describe('theme.primaryColor', () => {
  it('gives a light primary (mint) dark ink with enough contrast', () => {
    const p = primaryPalette('#52FFA5');
    expect(p.primary).toBe('#52ffa5');
    expect(p.onPrimary).not.toBe('#ffffff');
    expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(7);
  });

  it('keeps white ink on a dark primary', () => {
    const p = primaryPalette('#1e3a8a');
    expect(p.onPrimary).toBe('#ffffff');
    expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('accepts the short hex form', () => {
    expect(primaryPalette('#0f0').primary).toBe('#00ff00');
  });

  it('overrides the variables in light and dark mode with selectors that outrank the stylesheet', () => {
    const css = themeOverrideCss('#52FFA5')!;
    expect(css.startsWith('html:root, html.dark {')).toBe(true);
    expect(css).toContain('--clearify-primary: #52ffa5;');
    expect(css).toContain('--clearify-on-primary:');
  });

  it('writes nothing when no colour is configured', () => {
    expect(themeOverrideCss(undefined)).toBeNull();
  });

  it('refuses anything but a hex colour, so no CSS can be smuggled in', () => {
    for (const bad of ['red', 'rgb(0,0,0)', '#12345', '#52FFA5; } body { display: none', '']) {
      expect(() => primaryPalette(bad)).toThrow(/hex colour/);
    }
  });
});
