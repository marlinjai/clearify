import { describe, it, expect } from 'vitest';
import { configToForm, formToConfig } from './SiteSettings.js';

describe('SiteSettings form', () => {
  it('writes no primary colour for a site that has none, so the built-in palette stays', () => {
    const form = configToForm({ name: 'Example Docs', theme: { mode: 'dark' } });
    expect(form.primaryColor).toBe('');
    expect(formToConfig({ ...form, name: 'Renamed' }).theme).toEqual({ mode: 'dark' });
  });

  it('keeps a configured colour', () => {
    const form = configToForm({ theme: { primaryColor: '#52FFA5', mode: 'auto' } });
    expect(formToConfig(form).theme).toEqual({ primaryColor: '#52FFA5', mode: 'auto' });
  });
});
