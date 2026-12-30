import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, List, Settings } from 'lucide-react';

const cardStyle: React.CSSProperties = {
  backgroundColor: 'var(--clearify-surface-elevated)',
  border: '1px solid var(--clearify-border)',
  borderRadius: 'var(--clearify-radius)',
  padding: '1.5rem',
  boxShadow: 'var(--clearify-shadow)',
  textDecoration: 'none',
  color: 'inherit',
  transition: 'box-shadow 0.15s, border-color 0.15s',
};

interface DashboardCardProps {
  title: string;
  description: string;
  to: string;
  icon: React.ReactNode;
}

function DashboardCard({ title, description, to, icon }: DashboardCardProps) {
  return (
    <Link
      to={to}
      style={cardStyle}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = 'var(--clearify-shadow-glow)';
        e.currentTarget.style.borderColor = 'var(--clearify-primary)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--clearify-shadow)';
        e.currentTarget.style.borderColor = 'var(--clearify-border)';
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 'var(--clearify-radius-sm)',
            background: 'var(--clearify-primary-soft)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--clearify-primary)',
          }}
        >
          {icon}
        </div>
        <h3 style={{ fontSize: '1.125rem', fontWeight: 650, color: 'var(--clearify-text)' }}>
          {title}
        </h3>
      </div>
      <p style={{ fontSize: '0.875rem', color: 'var(--clearify-text-secondary)', lineHeight: 1.5 }}>
        {description}
      </p>
    </Link>
  );
}

export function AdminDashboard() {
  return (
    <div style={{ padding: '2rem', maxWidth: '64rem', margin: '0 auto' }}>
      <h1
        style={{
          fontSize: '2rem',
          fontWeight: 800,
          letterSpacing: '-0.035em',
          color: 'var(--clearify-text)',
          marginBottom: '0.5rem',
        }}
      >
        Admin Dashboard
      </h1>
      <p style={{ color: 'var(--clearify-text-secondary)', marginBottom: '2rem' }}>
        Manage your Clearify documentation site.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '1.25rem',
        }}
      >
        <DashboardCard
          title="Projects"
          description="Manage hub projects, add or remove project entries."
          to="/admin/projects"
          icon={
            <BookOpen size={20} strokeWidth={2} aria-hidden="true" />
          }
        />
        <DashboardCard
          title="Sections"
          description="Organize documentation sections and navigation structure."
          to="/admin/sections"
          icon={
            <List size={20} strokeWidth={2} aria-hidden="true" />
          }
        />
        <DashboardCard
          title="Site Settings"
          description="Configure site name, colors, links, and other settings."
          to="/admin/settings"
          icon={
            <Settings size={20} strokeWidth={2} aria-hidden="true" />
          }
        />
      </div>
    </div>
  );
}

export default AdminDashboard;
