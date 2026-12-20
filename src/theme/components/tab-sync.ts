import { useCallback, useSyncExternalStore } from 'react';

/**
 * The reader's tab choices, shared by every `Tabs` and `CodeGroup` on the
 * site: choosing "pnpm" in one group shows "pnpm" in every group that has
 * it, now and on the next visit. Kept as the labels chosen, most recent
 * first, so a language choice ("TypeScript") and a package manager choice
 * ("pnpm") both hold: each group shows the most recent choice it offers.
 */
const KEY = 'clearify:tab-choices';
const MAX = 20;
const NONE: readonly string[] = Object.freeze([]);

let choices: readonly string[] | undefined;
const listeners = new Set<() => void>();

/** Labels match without regard to case or surrounding space. */
export function normalizeLabel(label: string): string {
  return label.trim().toLowerCase();
}

function read(): readonly string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, MAX) : NONE;
  } catch {
    // storage turned off, full or holding something else: choices last for this page view
    return NONE;
  }
}

function current(): readonly string[] {
  if (choices === undefined) choices = read();
  return choices;
}

function emit() {
  for (const listener of listeners) listener();
}

/** Another browser tab chose: follow it. */
function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  choices = read();
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Puts `label` first in the remembered choices and tells every group. */
export function chooseTab(label: string) {
  const chosen = normalizeLabel(label);
  if (!chosen) return;
  const next = [chosen, ...current().filter((c) => c !== chosen)].slice(0, MAX);
  choices = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // not remembered across visits, still synced on this page
  }
  emit();
}

/** The index of the most recent choice among `labels`, or -1. */
export function preferredIndex(labels: readonly string[], remembered: readonly string[]): number {
  const offered = labels.map(normalizeLabel);
  for (const choice of remembered) {
    const at = offered.indexOf(choice);
    if (at !== -1) return at;
  }
  return -1;
}

/**
 * The remembered choices. The server and the first browser render see none,
 * so the pre-rendered page and its hydration match; the browser then shows
 * the reader's choice.
 */
export function useTabChoices(): readonly string[] {
  return useSyncExternalStore(subscribe, current, () => NONE);
}

/**
 * Selecting a tab without moving what the reader is looking at: groups above
 * the clicked one may change height, so the page scrolls by that change.
 */
export function useChooseKeepingPlace() {
  return useCallback((label: string, anchor: HTMLElement | null) => {
    const before = anchor?.getBoundingClientRect().top;
    chooseTab(label);
    if (anchor && before !== undefined) {
      requestAnimationFrame(() => {
        const shift = anchor.getBoundingClientRect().top - before;
        if (Math.abs(shift) >= 1) window.scrollBy({ top: shift, behavior: 'instant' as ScrollBehavior });
      });
    }
  }, []);
}

/** For tests: forget what this page view read. */
export function resetTabChoicesForTest() {
  choices = undefined;
}
