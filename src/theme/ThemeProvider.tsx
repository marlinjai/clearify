import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

/** A system change applies only while the visitor has not chosen a theme, on
 * this page (kept even when storage refused the write) or stored earlier. */
export function followsSystem(chosenOnPage: boolean, stored: Theme | null): boolean {
  return !chosenOnPage && stored === null;
}

function getSystemTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredTheme(): Theme | null {
  if (typeof window === 'undefined') return null;
  // Only a valid value counts (an older build may have left something else),
  // and blocked storage throws.
  try {
    const stored = localStorage.getItem('clearify-theme');
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

export function ThemeProvider({
  mode,
  children,
}: {
  mode: 'light' | 'dark' | 'auto';
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState<Theme>(() => {
    // The same rule as the head script (core/theme-bootstrap.ts). The <html>
    // class is not read back: another provider (the public site before the
    // admin) may have set it. No markup depends on this value.
    if (mode === 'auto') return getStoredTheme() ?? getSystemTheme();
    return mode;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.colorScheme = theme;
  }, [theme]);

  // A choice made on this page outlives a storage write that failed.
  const chosenRef = useRef(false);

  useEffect(() => {
    if (mode !== 'auto') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      if (followsSystem(chosenRef.current, getStoredTheme())) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [mode]);

  const toggleTheme = useCallback(() => {
    chosenRef.current = true;
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem('clearify-theme', next);
      } catch {
        // blocked storage: the choice lasts for this page only
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
