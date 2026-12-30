import React from 'react';
import { CircleX, Info, Lightbulb, TriangleAlert } from 'lucide-react';

const variants = {
  info: {
    // Opaque tint colour, blended over the page for the table surface.
    tint: 'var(--clearify-primary)',
    // Follows theme.primaryColor in both modes.
    bg: 'color-mix(in srgb, var(--clearify-primary) 6%, transparent)',
    bgDark: 'color-mix(in srgb, var(--clearify-primary) 10%, transparent)',
    border: 'var(--clearify-primary)',
    iconColor: 'var(--clearify-primary)',
    iconColorDark: 'var(--clearify-primary)',
    icon: (
      <Info size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
  warning: {
    // Opaque tint colour, blended over the page for the table surface.
    tint: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.06)',
    bgDark: 'rgba(245, 158, 11, 0.1)',
    border: '#f59e0b',
    iconColor: '#d97706',
    iconColorDark: '#fbbf24',
    icon: (
      <TriangleAlert size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
  error: {
    // Opaque tint colour, blended over the page for the table surface.
    tint: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.06)',
    bgDark: 'rgba(239, 68, 68, 0.1)',
    border: '#ef4444',
    iconColor: '#dc2626',
    iconColorDark: '#f87171',
    icon: (
      <CircleX size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
  tip: {
    // Opaque tint colour, blended over the page for the table surface.
    tint: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.06)',
    bgDark: 'rgba(34, 197, 94, 0.1)',
    border: '#22c55e',
    iconColor: '#16a34a',
    iconColorDark: '#4ade80',
    icon: (
      <Lightbulb size={16} strokeWidth={2} aria-hidden="true" />
    ),
  },
};

interface CalloutProps {
  type?: keyof typeof variants;
  title?: string;
  children: React.ReactNode;
}

export function Callout({ type = 'info', title, children }: CalloutProps) {
  const v = variants[type];
  const calloutId = `clearify-callout-${type}`;

  return (
    <div
      style={{
        // Fade colour for a table's scroll covers: the callout tint blended over the page.
        ['--clearify-table-surface' as string]: `color-mix(in srgb, ${v.tint} 6%, var(--clearify-bg))`,
        borderLeft: `3px solid ${v.border}`,
        borderRadius: `0 var(--clearify-radius) var(--clearify-radius) 0`,
        padding: '0.875rem 1.25rem',
        marginBottom: '1.25rem',
        backgroundColor: v.bg,
        fontSize: '0.9375rem',
      }}
      className={calloutId}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: children ? '0.375rem' : 0,
          fontWeight: 600,
          fontSize: '0.875rem',
          color: v.iconColor,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>{v.icon}</span>
        {title && <span>{title}</span>}
        {!title && <span style={{ textTransform: 'capitalize' }}>{type}</span>}
      </div>
      {children && (
        <div style={{ fontSize: '0.875rem', color: 'var(--clearify-text-secondary)', lineHeight: 1.6 }}>
          {children}
        </div>
      )}

      <style>{`
        .dark .${calloutId} {
          background-color: ${v.bgDark} !important;
          --clearify-table-surface: color-mix(in srgb, ${v.tint} 10%, var(--clearify-bg)) !important;
        }
        .dark .${calloutId} > div:first-child {
          color: ${v.iconColorDark} !important;
        }
      `}</style>
    </div>
  );
}
