import React from 'react';

/** An icon value that names an image (a shipped file or a URL), not text such as an emoji. */
export function isImageIcon(icon: string): boolean {
  return /^data:image\//.test(icon) || /^\S+\.(svg|png|webp|jpe?g|gif|avif)$/i.test(icon.split(/[?#]/)[0]);
}

/**
 * A project icon. Text (an emoji, a letter) shows as it is; an image is drawn
 * as a CSS mask filled with the current text colour, so a one-colour SVG
 * follows the theme in light and dark mode.
 */
export function ProjectIcon({ icon, size = 20 }: { icon: string; size?: number }) {
  if (!isImageIcon(icon)) return <>{icon}</>;
  const url = `url("${icon.replace(/["\\]/g, '\\$&')}")`;
  return (
    <span
      aria-hidden="true"
      data-clearify-icon=""
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        backgroundColor: 'currentColor',
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
      }}
    />
  );
}
