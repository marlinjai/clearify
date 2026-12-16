import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import hub from 'virtual:clearify/hub';
import sections from 'virtual:clearify/navigation';
import routes from 'virtual:clearify/routes';
import { ProjectIcon } from './components/ProjectIcon.js';
import { activeProductKey, productGroups } from './products.js';
import { usePageLocation } from './page-path.js';
import { matchPageRoute } from './route-match.js';

const groups = productGroups(hub);
const products = groups.flatMap((g) => g.products);
// Icons line up the names, so the slot is kept only when some product has one.
const anyIcon = products.some((p) => p.icon);

/**
 * The hub's products, grouped like the home page's grid. A disclosure: a
 * button that names the current product and a panel of plain links, rendered
 * into the pre-rendered page (hidden until opened) so every page links every
 * product. In the header on wide screens, at the top of the sidebar drawer on
 * narrow ones (the `variant` sets which, CSS hides the other).
 */
export function ProductSwitcher({ siteName, variant }: { siteName: string; variant: 'header' | 'sidebar' }) {
  const location = usePageLocation();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  // Pixels the header panel moves left to stay inside the viewport.
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    if (!open || variant !== 'header' || !panelRef.current) return;
    panelRef.current.style.transform = '';
    const rect = panelRef.current.getBoundingClientRect();
    const overflow = rect.right - (window.innerWidth - 16);
    setShift(overflow > 0 ? Math.min(overflow, rect.left - 16) : 0);
  }, [open, variant]);

  /** Close from a link: focus goes back to the button, not to the page. */
  const closeFromLink = () => {
    setOpen(false);
    if (variant === 'header') buttonRef.current?.focus();
  };

  // A new page closes the panel.
  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  if (products.length === 0) return null;

  const pagePath = matchPageRoute(routes, location.pathname) ? location.pathname : '';
  const activeKey = activeProductKey(pagePath, sections);
  const current = products.find((p) => p.key === activeKey);

  return (
    <div
      ref={rootRef}
      className={`clearify-product-switcher clearify-product-switcher--${variant}`}
      // Focus leaving the switcher closes it (Tab past the last link).
      onBlur={(e) => {
        if (open && !rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="clearify-product-switcher-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="clearify-product-switcher-kicker">Product</span>
        {current?.icon && (
          <span aria-hidden="true" className="clearify-product-switcher-icon">
            <ProjectIcon icon={current.icon} size={16} />
          </span>
        )}
        <span className="clearify-product-switcher-name">{current?.name ?? 'All products'}</span>
        <svg aria-hidden="true" style={{ flexShrink: 0 }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      <nav
        ref={panelRef}
        id={panelId}
        aria-label="Products"
        hidden={!open}
        className="clearify-product-switcher-panel"
        style={shift ? { transform: `translateX(-${shift}px)` } : undefined}
        // A press inside the panel keeps focus where it is, so the blur
        // handler does not close it before a click lands (Safari).
        onMouseDown={(e) => e.preventDefault()}
      >
        <Link to="/" className="clearify-product-switcher-link" aria-current={pagePath === '/' ? 'page' : undefined} onClick={closeFromLink}>
          <span className="clearify-product-switcher-link-name">{siteName}</span>
          <span className="clearify-product-switcher-link-note">All products</span>
        </Link>
        {groups.map((group) => (
          <div key={group.name ?? '(ungrouped)'} className="clearify-product-switcher-group">
            {group.name && <p className="clearify-product-switcher-group-name">{group.name}</p>}
            <ul>
              {group.products.map((product) => (
                <li key={product.key}>
                  <Link
                    to={product.homePath}
                    className="clearify-product-switcher-link"
                    aria-current={product.key === activeKey ? (pagePath === product.homePath ? 'page' : 'true') : undefined}
                    onClick={closeFromLink}
                  >
                    {anyIcon && (
                      <span aria-hidden="true" className="clearify-product-switcher-icon">
                        {product.icon ? <ProjectIcon icon={product.icon} size={16} /> : null}
                      </span>
                    )}
                    <span className="clearify-product-switcher-link-name">{product.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
