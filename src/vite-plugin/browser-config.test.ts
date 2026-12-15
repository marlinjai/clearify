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
});
