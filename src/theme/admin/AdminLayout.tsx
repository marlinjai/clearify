import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ThemeProvider } from '../ThemeProvider.js';
import { useTheme } from '../ThemeProvider.js';
import { ArrowLeft, BookOpen, List, Moon, Settings, Sun } from 'lucide-react';

const navItems = [
  {
    label: 'Projects',
    to: '/admin/projects',
    icon: (
      <BookOpen size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
  {
    label: 'Sections',
    to: '/admin/sections',
    icon: (
      <List size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
  {
    label: 'Settings',
    to: '/admin/settings',
    icon: (
      <Settings size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
];

function AdminLayoutInner() {
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <div className="clearify-bg-mesh" aria-hidden="true" />
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        {/* Admin Header */}
        <header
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginRight: 'auto' }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 'var(--clearify-radius-sm)',
                background: 'var(--clearify-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}
            >
              <Settings size={14} strokeWidth={2} aria-hidden="true" />
            </div>
            <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--clearify-text)', letterSpacing: '-0.02em' }}>
              Clearify Admin
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.375rem',
                padding: '0.375rem 0.75rem',
                borderRadius: 'var(--clearify-radius-sm)',
                fontSize: '0.8125rem',
                fontWeight: 500,
                color: 'var(--clearify-text-secondary)',
                textDecoration: 'none',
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
              <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
              Back to docs
            </Link>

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
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--clearify-text)';
                e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--clearify-text-secondary)';
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              {theme === 'light' ? (
                <Moon size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sun size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Body: sidebar + content */}
        <div style={{ display: 'flex', flex: 1 }}>
          {/* Sidebar */}
          <nav
            style={{
              width: 'var(--clearify-sidebar-width)',
              borderRight: '1px solid var(--clearify-border)',
              padding: '1rem 0.75rem',
              flexShrink: 0,
              backgroundColor: 'var(--clearify-bg)',
            }}
          >
            <div style={{ fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--clearify-text-tertiary)', padding: '0.5rem 0.75rem', marginBottom: '0.25rem' }}>
              Navigation
            </div>
            {navItems.map((item) => {
              const isActive = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.625rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: 'var(--clearify-radius-sm)',
                    fontSize: '0.875rem',
                    fontWeight: isActive ? 600 : 450,
                    color: isActive ? 'var(--clearify-primary)' : 'var(--clearify-text-secondary)',
                    backgroundColor: isActive ? 'var(--clearify-primary-soft)' : 'transparent',
                    textDecoration: 'none',
                    transition: 'background-color 0.15s, color 0.15s',
                    marginBottom: '2px',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'var(--clearify-bg-secondary)';
                      e.currentTarget.style.color = 'var(--clearify-text)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = 'var(--clearify-text-secondary)';
                    }
                  }}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Main content */}
          <main style={{ flex: 1, overflow: 'auto' }}>
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
}

export function AdminLayout() {
  return (
    <ThemeProvider mode="auto">
      <AdminLayoutInner />
    </ThemeProvider>
  );
}

export default AdminLayout;
