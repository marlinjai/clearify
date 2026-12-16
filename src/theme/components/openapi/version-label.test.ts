import { describe, expect, it } from 'vitest';
import { versionLabel } from './version-label.js';

describe('versionLabel', () => {
  it('prefixes a version that starts with a digit', () => {
    expect(versionLabel('1.0.0')).toBe('v1.0.0');
    expect(versionLabel('2024-06-01')).toBe('v2024-06-01');
    expect(versionLabel(2)).toBe('v2');
  });
  it('shows a version that already has a prefix or is a word as written', () => {
    expect(versionLabel('v1')).toBe('v1');
    expect(versionLabel('V2.1')).toBe('V2.1');
    expect(versionLabel('beta')).toBe('beta');
  });
  it('shows no badge for an empty or missing version', () => {
    expect(versionLabel('')).toBeUndefined();
    expect(versionLabel('  ')).toBeUndefined();
    expect(versionLabel(undefined)).toBeUndefined();
    expect(versionLabel(null)).toBeUndefined();
  });
});
