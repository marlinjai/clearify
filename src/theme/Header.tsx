import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from './ThemeProvider.js';
import { Search } from './Search.js';
import { ProductSwitcher } from './ProductSwitcher.js';
// @ts-expect-error virtual module
import adminEnabled from 'virtual:clearify/admin-enabled';
import { ExternalLink, Menu, Moon, Settings, Sun } from 'lucide-react';

interface HeaderProps {
  name: string;
  links?: { github?: string; [key: string]: string | undefined };
  logo?: { light?: string; dark?: string };
  /** The light and dark switch, shown only when the mode is `auto`. */
  themeToggle?: boolean;
  onMenuToggle: () => void;
}

export function Header({ name, links, logo, themeToggle = true, onMenuToggle }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header
      className="clearify-header"
      style={{
        height: 'var(--clearify-header-height)',
        borderBottom: '1px solid var(--clearify-border)',
        backgroundColor: 'var(--clearify-surface)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 1.5rem',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backdropFilter: 'blur(16px) saturate(180%)',
        WebkitBackdropFilter: 'blur(16px) saturate(180%)',
      }}
    >
      <button
        onClick={onMenuToggle}
        aria-label="Toggle menu"
        style={{
          display: 'none',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '0.5rem',
          color: 'var(--clearify-text)',
          borderRadius: 'var(--clearify-radius-sm)',
          transition: 'background-color 0.15s',
        }}
        className="clearify-menu-btn"
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <Menu size={16} strokeWidth={2} aria-hidden="true" />
      </button>

      <Link
        to="/"
        style={{
          fontWeight: 700,
          fontSize: '1rem',
          color: 'var(--clearify-text)',
          textDecoration: 'none',
          letterSpacing: '-0.02em',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          whiteSpace: 'nowrap',
          // The name gives way first on a narrow screen (an ellipsis), the
          // controls on the right never do.
          flexShrink: 1,
          minWidth: 0,
        }}
        className="clearify-brand"
      >
        {logo && (logo.light || logo.dark) ? (
          <HeaderLogo logo={logo} name={name} />
        ) : (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 24,
              height: 24,
              borderRadius: 'var(--clearify-radius-sm)',
              background: 'var(--clearify-gradient)',
              color: 'var(--clearify-on-primary)',
              fontSize: '0.6875rem',
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="clearify-brand-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
          {name}
        </span>
      </Link>

      <ProductSwitcher siteName={name} variant="header" />
      {/* Pushes the controls to the right */}
      <div style={{ flex: '1 0 0' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0, marginLeft: '0.75rem' }}>
        <Search />

        {links?.app && (
          <a
            href={links.app}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.375rem',
              padding: '0.375rem 0.75rem',
              borderRadius: 'var(--clearify-radius-sm)',
              background: 'var(--clearify-gradient)',
              color: 'var(--clearify-on-primary)',
              fontSize: '0.8125rem',
              fontWeight: 600,
              textDecoration: 'none',
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.85')}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
          >
            <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
            Open App
          </a>
        )}

        {links?.github && (
          <a
            href={links.github}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 36,
              height: 36,
              borderRadius: 'var(--clearify-radius-sm)',
              color: 'var(--clearify-text-secondary)',
              transition: 'color 0.15s, background-color 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--clearify-text)';
              e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--clearify-text-secondary)';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
            </svg>
          </a>
        )}

        {adminEnabled && (
          <Link
            to="/admin"
            aria-label="Admin panel"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 36,
              height: 36,
              borderRadius: 'var(--clearify-radius-sm)',
              color: 'var(--clearify-text-secondary)',
              transition: 'color 0.15s, background-color 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--clearify-text)';
              e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--clearify-text-secondary)';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <Settings size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
        )}

        {themeToggle && (
        <button
          onClick={toggleTheme}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            borderRadius: 'var(--clearify-radius-sm)',
            color: 'var(--clearify-text-secondary)',
            transition: 'color 0.15s, background-color 0.15s',
          }}
          // A toggle button: the label stays, the pressed state is the theme.
          // It is set after mount, so the pre-rendered markup still matches.
          aria-label="Dark mode"
          aria-pressed={mounted ? theme === 'dark' : undefined}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--clearify-text)';
            e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--clearify-text-secondary)';
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          {/* Both icons; the theme class shows the moon in light mode, the sun in dark */}
          <Moon size={16} strokeWidth={2} aria-hidden="true" className="clearify-only-light" />
          <Sun size={16} strokeWidth={2} aria-hidden="true" className="clearify-only-dark" />
        </button>
        )}
      </div>
    </header>
  );
}

/**
 * The site logo. With different light and dark files both are in the markup
 * and the theme class on <html> shows one, so the right logo paints before any
 * script runs. A fixed height keeps an SVG that has only a viewBox (no width
 * or height) from stretching across the header.
 */
function HeaderLogo({ logo, name }: { logo: { light?: string; dark?: string }; name: string }) {
  const style: React.CSSProperties = { height: 28, width: 'auto', maxWidth: 160, objectFit: 'contain', display: 'block', flexShrink: 0 };
  if (logo.light && logo.dark && logo.light !== logo.dark) {
    return (
      <>
        <img src={logo.light} alt={name} className="clearify-only-light" style={style} />
        <img src={logo.dark} alt={name} className="clearify-only-dark" style={style} />
      </>
    );
  }
  return <img src={logo.light || logo.dark} alt={name} style={style} />;
}
