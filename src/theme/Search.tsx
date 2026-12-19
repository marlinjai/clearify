import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import shards from 'virtual:clearify/search';
import hub from 'virtual:clearify/hub';
import config from 'virtual:clearify/config';
import sections from 'virtual:clearify/navigation';
import routes from 'virtual:clearify/routes';
import { activeProductKey, productGroups } from './products.js';
import { usePageLocation } from './page-path.js';
import { matchPageRoute } from './route-match.js';
import { excerpt, indexShard, searchShards, type LoadedShard, type SearchHit } from './search-engine.js';

/** Product names by key; the site's own pages ("") go under the site's name. */
const productNames = new Map<string, string>([
  ['', config.name],
  ...productGroups(hub).flatMap((g) => g.products.map((p) => [p.key, p.name] as [string, string])),
]);
const shardKeys = shards.map((s) => s.key);
/** The facet only shows when there is more than one product to choose from. */
const faceted = shardKeys.length > 1;
const ALL = '*';

/** Loaded shards, kept for the whole visit: a shard is fetched and indexed once. */
const loaded = new Map<string, Promise<LoadedShard>>();
let flexsearch: Promise<any> | undefined;

function loadShard(key: string): Promise<LoadedShard> {
  let p = loaded.get(key);
  if (!p) {
    const entry = shards.find((s) => s.key === key)!;
    flexsearch ??= import('flexsearch').then((m) => (m as any).default ?? m);
    p = Promise.all([flexsearch, entry.load()]).then(([fs, mod]) => indexShard(fs, key, mod.default));
    // A failed load is tried again next time, not remembered. (A browser may
    // keep a failed import() for the page's life; reloading the page clears it.)
    p.catch(() => {
      loaded.delete(key);
      flexsearch = undefined;
    });
    loaded.set(key, p);
  }
  return p;
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

type Status = 'idle' | 'loading' | 'ready' | 'error';

export function Search() {
  // The shortcut label depends on the platform, which the pre-rendered page
  // cannot know; it switches after the first render so hydration matches.
  const [isMac, setIsMac] = useState(false);
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform ?? '')), []);
  const location = usePageLocation();
  const currentProduct = useMemo(() => {
    const pagePath = matchPageRoute(routes, location.pathname) ? location.pathname : '';
    const key = activeProductKey(pagePath, sections);
    return key !== undefined && shardKeys.includes(key) ? key : undefined;
  }, [location.pathname]);

  /**
   * What is searched, a product key or ALL; null while the dialog is closed.
   * Opening sets it at once, so nothing renders or loads without a scope.
   */
  const [scope, setScope] = useState<string | null>(null);
  const open = scope !== null;
  const startScope = useRef<string>(ALL);
  startScope.current = faceted && currentProduct !== undefined ? currentProduct : ALL;
  // Each opening starts in the product being read.
  const setOpen = useCallback((next: boolean | ((was: boolean) => boolean)) => {
    setScope((s) => {
      const want = typeof next === 'function' ? next(s !== null) : next;
      return want ? s ?? startScope.current : null;
    });
  }, []);
  const [query, setQuery] = useState('');
  const [selectedRaw, setSelected] = useState(0);
  const [status, setStatus] = useState<Status>('idle');
  const [ready, setReady] = useState<LoadedShard[]>([]);
  const [attempt, setAttempt] = useState(0);
  /** Failed loads in a row: after two, reloading the page is offered too. */
  const [failures, setFailures] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const ids = useId();

  // Load what the scope needs, only once the dialog is open.
  useEffect(() => {
    if (scope === null) return;
    let cancelled = false;
    const keys = scope === ALL ? shardKeys : [scope];
    setStatus('loading');
    Promise.all(keys.map(loadShard)).then(
      (list) => { if (!cancelled) { setReady(list); setStatus('ready'); setFailures(0); } },
      () => { if (!cancelled) { setStatus('error'); setFailures((n) => n + 1); } },
    );
    return () => { cancelled = true; };
  }, [scope, attempt]);

  const results: SearchHit[] = useMemo(() => (status === 'ready' ? searchShards(ready, query) : []), [ready, query, status]);
  // A new query or product starts at the first result; results that only
  // arrive (a part finished loading) keep the reader's place.
  useEffect(() => setSelected(0), [query, scope]);
  const selected = Math.max(0, Math.min(selectedRaw, results.length - 1));

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Keys that confirm an input method's candidate, and autofill events
      // without a key, are not shortcuts.
      if (e.isComposing || typeof e.key !== 'string') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    // Other parts of the page (the not-found page) open the dialog with this event.
    const openSearch = () => setOpen(true);
    window.addEventListener('keydown', handler);
    window.addEventListener('clearify:open-search', openSearch);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('clearify:open-search', openSearch);
    };
  }, []);

  const wasOpen = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open) {
      // Remember where the reader was, before focus moves into the dialog.
      if (!wasOpen.current && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        returnTo.current = document.activeElement;
      }
      wasOpen.current = true;
      inputRef.current?.focus();
    } else {
      setQuery('');
      // Back to where the reader was, once the dialog closes.
      if (wasOpen.current) {
        const back = returnTo.current;
        (back?.isConnected ? back : triggerRef.current)?.focus();
        returnTo.current = null;
        wasOpen.current = false;
      }
    }
  }, [open]);

  const go = useCallback(
    (path: string) => {
      setOpen(false);
      navigate(path);
    },
    [navigate],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected(Math.min(selected + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected(Math.max(selected - 1, 0));
    } else if (e.key === 'Enter' && e.target === inputRef.current && results[selected]) {
      e.preventDefault();
      go(results[selected].record.path);
    } else if (e.key === 'Tab') {
      // Focus stays in the dialog.
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])');
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialogRef.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    }
  };

  // The pressed product stays in view in a long row of products.
  useEffect(() => {
    dialogRef.current?.querySelector('.clearify-search-scope[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [scope]);

  useEffect(() => {
    document.getElementById(`${ids}-opt-${selected}`)?.scrollIntoView({ block: 'nearest' });
  }, [selected, ids]);

  const scopeName = scope === ALL || scope === null ? 'all products' : productNames.get(scope) ?? scope;
  const announcement =
    status === 'loading' ? 'Loading search' :
    status === 'error' ? 'Search could not load' :
    query.trim() ? `${results.length} result${results.length === 1 ? '' : 's'}` : '';

  return (
    <>
      {/* Always in the page, so the first change is announced. */}
      <div className="clearify-sr-only" role="status" aria-live="polite">{open ? announcement : ''}</div>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)} className="clearify-search-btn" aria-label="Search docs" aria-haspopup="dialog">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <span className="clearify-search-label">Search docs...</span>
        <kbd className="clearify-search-kbd">{isMac ? '⌘K' : 'Ctrl+K'}</kbd>
      </button>

      {open && (
        <div className="clearify-search-backdrop" onMouseDown={() => setOpen(false)}>
          <div
            ref={dialogRef}
            className="clearify-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search documentation"
            // A click on text inside keeps focus in the dialog, so Esc and Tab still work.
            tabIndex={-1}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={onKeyDown}
          >
            <div className="clearify-search-field">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={faceted ? `Search ${scopeName}...` : 'Search documentation...'}
                role="combobox"
                aria-label="Search documentation"
                aria-expanded={results.length > 0}
                aria-controls={`${ids}-list`}
                aria-autocomplete="list"
                aria-activedescendant={results[selected] ? `${ids}-opt-${selected}` : undefined}
                autoComplete="off"
                spellCheck={false}
              />
              <kbd>Esc</kbd>
            </div>

            {faceted && (
              <div className="clearify-search-scopes" role="group" aria-label="Products to search">
                {[ALL, ...shardKeys].map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="clearify-search-scope"
                    aria-pressed={scope === key}
                    onClick={() => { setScope(key); inputRef.current?.focus(); }}
                  >
                    {key === ALL ? 'All products' : productNames.get(key) ?? key}
                  </button>
                ))}
              </div>
            )}


            <div className="clearify-search-results">
              {status === 'loading' && <p className="clearify-search-note">Loading search...</p>}
              {status === 'error' && (
                <div className="clearify-search-note">
                  <p>Search could not load. Check your connection and try again.</p>
                  <div className="clearify-search-note-actions">
                    <button type="button" className="clearify-search-retry" onClick={() => { setAttempt((n) => n + 1); inputRef.current?.focus(); }}>Try again</button>
                    {failures >= 2 && (
                      <button type="button" className="clearify-search-retry" onClick={() => window.location.reload()}>Reload page</button>
                    )}
                  </div>
                </div>
              )}
              {status === 'ready' && query.trim() !== '' && results.length === 0 && (
                <div className="clearify-search-note">
                  <p>No results for "{query.trim()}" in {scopeName}.</p>
                  {scope !== ALL && (
                    <button type="button" className="clearify-search-retry" onClick={() => { setScope(ALL); inputRef.current?.focus(); }}>Search all products</button>
                  )}
                </div>
              )}
              <ul id={`${ids}-list`} role="listbox" aria-label="Results">
                {results.map((hit, i) => {
                  const r = hit.record;
                  const title = r.heading || r.page;
                  const trail = [faceted ? productNames.get(hit.shard) : undefined, r.heading ? r.page : undefined].filter(Boolean).join(' / ');
                  return (
                    <li
                      key={`${hit.shard} ${r.id}`}
                      id={`${ids}-opt-${i}`}
                      role="option"
                      aria-selected={selected === i}
                      className="clearify-search-result"
                      onMouseMove={() => setSelected(i)}
                      onClick={() => go(r.path)}
                    >
                      <span className="clearify-search-result-title">
                        {r.kind === 'operation' && <span className="clearify-search-method">{title.split(' ')[0]}</span>}
                        {r.kind === 'operation' ? title.slice(title.indexOf(' ') + 1) : title}
                      </span>
                      {trail && <span className="clearify-search-result-trail">{trail}</span>}
                      {r.text && <span className="clearify-search-result-text">{excerpt(r.text, query)}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
