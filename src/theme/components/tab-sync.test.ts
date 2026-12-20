import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseTab, normalizeLabel, preferredIndex, resetTabChoicesForTest } from './tab-sync.js';

let store: Map<string, string>;
let throws = false;

beforeEach(() => {
  store = new Map();
  throws = false;
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => {
        if (throws) throw new Error('denied');
        return store.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (throws) throw new Error('denied');
        store.set(k, v);
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  resetTabChoicesForTest();
});

afterEach(() => {
  delete (globalThis as any).window;
});

const remembered = () => JSON.parse(store.get('clearify:tab-choices') ?? '[]');

describe('tab choices', () => {
  it('matches labels without regard to case or space', () => {
    expect(normalizeLabel('  PNPM ')).toBe('pnpm');
    expect(preferredIndex(['npm', 'pnpm', 'yarn'], ['pnpm'])).toBe(1);
    expect(preferredIndex(['npm', 'PNPM'], ['pnpm'])).toBe(1);
  });

  it('shows the most recent choice a group offers, keeping older ones for other groups', () => {
    chooseTab('pnpm');
    chooseTab('TypeScript');
    expect(remembered()).toEqual(['typescript', 'pnpm']);
    expect(preferredIndex(['npm', 'pnpm'], remembered())).toBe(1);
    expect(preferredIndex(['JavaScript', 'TypeScript'], remembered())).toBe(1);
    expect(preferredIndex(['Before', 'After'], remembered())).toBe(-1);
  });

  it('moves a repeated choice to the front without duplicating it', () => {
    chooseTab('npm');
    chooseTab('pnpm');
    chooseTab('npm');
    expect(remembered()).toEqual(['npm', 'pnpm']);
  });

  it('keeps at most 20 choices', () => {
    for (let i = 0; i < 25; i++) chooseTab(`tool ${i}`);
    expect(remembered()).toHaveLength(20);
    expect(remembered()[0]).toBe('tool 24');
  });

  it('ignores stored values that are not a list of labels', () => {
    store.set('clearify:tab-choices', '{"not":"a list"}');
    resetTabChoicesForTest();
    chooseTab('yarn');
    expect(remembered()).toEqual(['yarn']);
  });

  it('works without storage, for this page view', () => {
    throws = true;
    expect(() => chooseTab('pnpm')).not.toThrow();
    expect(store.size).toBe(0);
  });
});
