import React from 'react';
import { Description } from './Description.js';
import { versionLabel } from './version-label.js';
import { Download, Lock, Server } from 'lucide-react';

interface ApiHeaderProps {
  spec: Record<string, any>;
  /** Where the build published the spec file, for the download link. */
  specUrl?: string;
}

export function ApiHeader({ spec, specUrl }: ApiHeaderProps) {
  const info = spec.info ?? {};
  const servers = spec.servers ?? [];
  const securitySchemes = spec.components?.securitySchemes ?? {};
  const schemeEntries = Object.entries(securitySchemes);

  return (
    <div style={{
      marginBottom: '2rem',
      paddingBottom: '1.5rem',
      borderBottom: '1px solid var(--clearify-border)',
    }}>
      {/* Title + Version */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <h1 style={{
          fontSize: '1.75rem',
          fontWeight: 800,
          color: 'var(--clearify-text)',
          letterSpacing: '-0.035em',
          lineHeight: 1.2,
          margin: 0,
        }}>
          {info.title ?? 'API Reference'}
        </h1>
        {versionLabel(info.version) && (
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: 'var(--clearify-primary)',
            background: 'var(--clearify-primary-soft)',
            padding: '0.15rem 0.5rem',
            borderRadius: '4px',
          }}>
            {versionLabel(info.version)}
          </span>
        )}
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.6875rem',
          color: 'var(--clearify-text-tertiary)',
        }}>
          OAS {spec.openapi ?? '3.0'}
        </span>
      </div>

      {/* Description */}
      <Description of={info} style={{
        fontSize: '0.9375rem',
        color: 'var(--clearify-text-secondary)',
        marginTop: '0.5rem',
        lineHeight: 1.6,
        maxWidth: '60ch',
      }} />

      {specUrl && (
        <a
          href={specUrl}
          download
          className="clearify-api-download"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.375rem',
            marginTop: '0.75rem',
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: 'var(--clearify-primary)',
            textDecoration: 'none',
          }}
        >
          <Download size={14} strokeWidth={2} aria-hidden="true" />
          Download OpenAPI spec
        </a>
      )}

      {/* Server + Auth row */}
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.875rem' }}>
        {/* Server URL */}
        {servers.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.375rem',
            fontSize: '0.8125rem',
          }}>
            <Server size={14} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--clearify-text-tertiary)' }} />
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--clearify-text-secondary)' }}>
              {servers[0].url}
            </span>
          </div>
        )}

        {/* Auth schemes */}
        {schemeEntries.map(([name, scheme]: [string, any]) => (
          <div
            key={name}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              fontSize: '0.8125rem',
            }}
          >
            <Lock size={14} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--clearify-text-tertiary)' }} />
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              color: 'var(--clearify-text-secondary)',
              background: 'var(--clearify-bg-secondary)',
              padding: '0.1rem 0.4rem',
              borderRadius: '4px',
              border: '1px solid var(--clearify-border)',
            }}>
              {scheme.type === 'http' ? `${scheme.scheme} (${scheme.bearerFormat ?? 'token'})` : `${scheme.type}: ${name}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
