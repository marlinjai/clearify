/**
 * The CSS that applies `theme.primaryColor`: it overrides the few variables
 * every accent in the stylesheet derives from, in light and dark mode, and
 * picks the text colour on a primary fill by contrast.
 */

export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb {
  const h = hex.slice(1);
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
}

/** `amount` of `b` mixed into `a`. */
function mix(a: Rgb, b: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Rgb;
}

/** WCAG relative luminance. */
function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(parseHex(a));
  const lb = luminance(parseHex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

export interface PrimaryPalette {
  primary: string;
  hover: string;
  /** Gradient partner of the primary colour. */
  second: string;
  /** Text on a primary fill: white, or a near-black tinted with the primary. */
  onPrimary: string;
}

export function primaryPalette(primaryColor: string): PrimaryPalette {
  if (!HEX_COLOR.test(primaryColor)) {
    throw new Error(`theme.primaryColor must be a hex colour such as "#52FFA5" (got "${primaryColor}").`);
  }
  const base = parseHex(primaryColor);
  const primary = toHex(base);
  const second = toHex(mix(base, WHITE, 0.35));
  const ink = toHex(mix(base, BLACK, 0.92));
  // Text on a fill sits on the whole gradient, so it must read on both ends.
  const worst = (text: string) => Math.min(contrastRatio(text, primary), contrastRatio(text, second));
  const onPrimary = worst('#ffffff') >= worst(ink) ? '#ffffff' : ink;
  return {
    primary,
    hover: toHex(mix(base, WHITE, 0.2)),
    second,
    onPrimary,
  };
}

/**
 * A `<style>` body overriding the accent variables, or `null` without a
 * configured colour (the built-in palette stays). The selectors outrank the
 * stylesheet's `:root` and `.dark` whatever the order of the two in the page;
 * a site's own CSS overrides them with `html:root` or `html.dark`.
 * One colour serves both modes, so it should read on light and dark
 * backgrounds.
 */
export function themeOverrideCss(primaryColor: string | undefined): string | null {
  if (!primaryColor) return null;
  const p = primaryPalette(primaryColor);
  return (
    `html:root, html.dark { --clearify-primary: ${p.primary}; --clearify-primary-hover: ${p.hover}; ` +
    `--clearify-primary-2: ${p.second}; --clearify-on-primary: ${p.onPrimary}; ` +
    `--clearify-gradient: linear-gradient(135deg, ${p.primary} 0%, ${p.second} 100%); }`
  );
}
