import { describe, it, expect } from 'vitest';
import { browserConfig } from './index.js';
import { resolveConfig } from '../core/config.js';

describe('browserConfig', () => {
  const config = resolveConfig({ siteUrl: 'https://docs.example.com', internal: { siteUrl: 'https://internal.example.com' } });

  it('never carries the internal options, in any build or in dev', () => {
    expect(JSON.stringify(browserConfig(config))).not.toContain('internal.example.com');
    expect(browserConfig(config)).not.toHaveProperty('internal');
    expect(browserConfig(config).siteUrl).toBe('https://docs.example.com');
  });

  it('gives the internal build the internal address and nothing else of the options', () => {
    const c = browserConfig(config, true);
    expect(c.siteUrl).toBe('https://internal.example.com');
    expect(c).not.toHaveProperty('internal');
  });

  it('never carries the absolute spec paths of hub API references', () => {
    const withSpecs = { ...config, hubApiSpecs: [{ id: 'shop-api', label: 'Shop API', specPath: '/build/machine/openapi.json', basePath: '/shop/api', owner: 'hub project "Shop"' }] };
    expect(browserConfig(withSpecs)).not.toHaveProperty('hubApiSpecs');
    expect(JSON.stringify(browserConfig(withSpecs, true))).not.toContain('/build/machine');
  });
});
