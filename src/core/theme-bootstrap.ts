/** The localStorage key the theme switch writes (see theme/ThemeProvider.tsx). */
export const THEME_STORAGE_KEY = 'clearify-theme';

/**
 * Runs in <head> before the first paint in auto mode: the visitor's stored
 * choice, else the system setting, becomes the `dark` class and the
 * color-scheme of <html>. Without it every page painted light first and
 * switched when React started.
 */
export const THEME_BOOTSTRAP_SCRIPT =
  // Blocked storage (private mode, a sandboxed frame) throws: the system
  // setting still applies.
  `<script>(function(){var t=null;try{t=localStorage.getItem('${THEME_STORAGE_KEY}')}catch(e){}` +
  `try{if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';` +
  `var r=document.documentElement;if(t==='dark')r.classList.add('dark');r.style.colorScheme=t;}catch(e){}})();</script>`;

/**
 * The page template with the theme set before the first paint: a fixed mode
 * is written into the <html> element (class and color-scheme), auto mode gets
 * THEME_BOOTSTRAP_SCRIPT right after <meta charset> (which must stay in the
 * first 1024 bytes), else first in <head>.
 */
export function withThemeBootstrap(html: string, mode: 'light' | 'dark' | 'auto'): string {
  if (mode === 'auto') {
    if (/<meta charset[^>]*>/i.test(html)) return html.replace(/<meta charset[^>]*>/i, (m) => `${m}\n    ${THEME_BOOTSTRAP_SCRIPT}`);
    return html.replace(/<head>/i, (m) => `${m}\n    ${THEME_BOOTSTRAP_SCRIPT}`);
  }
  const attrs = mode === 'dark' ? ' class="dark" style="color-scheme: dark"' : ' style="color-scheme: light"';
  return html.replace(/<html\b([^>]*)>/i, (_m, rest: string) => `<html${rest}${attrs}>`);
}
