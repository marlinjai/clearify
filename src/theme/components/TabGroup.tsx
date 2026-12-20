import React, { useId, useRef, useState } from 'react';
import { normalizeLabel, preferredIndex, useChooseKeepingPlace, useTabChoices } from './tab-sync.js';

interface TabGroupProps {
  labels: string[];
  panels: React.ReactNode[];
  /** `code`: the tab bar of a `CodeGroup`, in the code font. */
  variant: 'tabs' | 'code';
  /** Follow and set the reader's choice across the site. Default true. */
  sync?: boolean;
}

/**
 * A row of tabs and the panel of the active one, as the WAI-ARIA tabs
 * pattern: arrow keys, Home and End move between tabs, Tab moves into the
 * panel. Shared by `Tabs` and `CodeGroup`.
 */
export function TabGroup({ labels, panels, variant, sync = true }: TabGroupProps) {
  const base = useId();
  const remembered = useTabChoices();
  const [picked, setPicked] = useState<number | null>(null);
  // A click the shared choice cannot express (a blank label, or the second of
  // two tabs with one label): held until the reader chooses again elsewhere.
  const [override, setOverride] = useState<{ index: number; choices: readonly string[] } | null>(null);
  const keepPlace = useChooseKeepingPlace();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const preferred = sync ? preferredIndex(labels, remembered) : -1;
  const chosen = override && override.choices === remembered ? override.index : preferred !== -1 ? preferred : (picked ?? 0);
  const active = Math.min(chosen, Math.max(labels.length - 1, 0));

  const select = (index: number, focus = false) => {
    setPicked(index);
    const button = buttons.current[index] ?? null;
    const label = normalizeLabel(labels[index] ?? '');
    if (sync && label && preferredIndex(labels, [label]) === index) {
      setOverride(null);
      // The button stays where the reader sees it while other groups switch.
      keepPlace(labels[index], button);
    } else {
      setOverride(sync ? { index, choices: remembered } : null);
    }
    if (focus) button?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    // With a modifier the keys belong to the browser (Alt+Left is Back).
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = labels.length - 1;
    const next =
      event.key === 'ArrowRight' ? (active === last ? 0 : active + 1)
      : event.key === 'ArrowLeft' ? (active === 0 ? last : active - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : undefined;
    if (next === undefined) return;
    event.preventDefault();
    select(next, true);
  };

  return (
    <div className={`clearify-tabs clearify-tabs--${variant}`}>
      <div className="clearify-tabs-list" role="tablist" onKeyDown={onKeyDown}>
        {labels.map((label, i) => (
          <button
            key={i}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${i}`}
            aria-selected={i === active}
            // Only the active panel is rendered, so only its tab names one.
            aria-controls={i === active ? `${base}-panel-${i}` : undefined}
            tabIndex={i === active ? 0 : -1}
            className="clearify-tab"
            onClick={() => select(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="clearify-tabs-panel"
        role="tabpanel"
        id={`${base}-panel-${active}`}
        aria-labelledby={`${base}-tab-${active}`}
        tabIndex={0}
      >
        {panels[active]}
      </div>
    </div>
  );
}
