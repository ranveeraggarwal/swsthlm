'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Snowflake, Sun } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { getStockholmCurrentDate } from '@/lib/date/clock';
import {
  THEME_CHANGE_EVENT,
  THEME_COLOR,
  THEME_STORAGE_KEY,
  isWinterSeason,
  nextTheme,
  resolveTheme,
  type Theme,
} from '@/lib/theme';

const CLOCK_TICK_MS = 60_000;

function syncThemeColorMeta(theme: Theme) {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLOR[theme]);
}

function applyTheme(next: Theme) {
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // private-mode Safari etc. — theme still applies for this session, just won't persist
  }
  syncThemeColorMeta(next);
  window.dispatchEvent(new CustomEvent<Theme>(THEME_CHANGE_EVENT, { detail: next }));
}

export function ThemeToggle() {
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<Theme>('light');
  const [winterAvailable, setWinterAvailable] = useState(false);

  useEffect(() => {
    const syncFromClock = () => {
      const winter = isWinterSeason(getStockholmCurrentDate());
      setWinterAvailable(winter);
      const current = document.documentElement.getAttribute('data-theme');
      const resolved = resolveTheme(current, winter);
      if (current !== resolved) {
        applyTheme(resolved);
      } else {
        // The boot script only stamps data-theme; the meta tag is rendered with
        // the light value, so a dark/winter page load needs it corrected here.
        syncThemeColorMeta(resolved);
      }
      setTheme(resolved);
    };

    syncFromClock();
    setMounted(true);

    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<Theme>).detail;
      if (detail === 'light' || detail === 'dark' || detail === 'winter') {
        setTheme(detail);
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    const intervalId = setInterval(syncFromClock, CLOCK_TICK_MS);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      clearInterval(intervalId);
    };
  }, []);

  const { bundle } = useLocale();

  const handleToggle = () => {
    const next = nextTheme(theme, winterAvailable);
    applyTheme(next);
    setTheme(next);
  };

  const target = nextTheme(theme, winterAvailable);
  const label =
    target === 'dark'
      ? bundle.theme.switchToDark
      : target === 'winter'
        ? bundle.theme.switchToWinter
        : bundle.theme.switchToLight;

  return (
    <button
      type="button"
      className="w-10 h-10 rounded flex items-center justify-center transition-colors text-[var(--on-surface-variant)] hover:text-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:outline-none cursor-pointer"
      onClick={handleToggle}
      aria-label={label}
      title={label}
    >
      {mounted ? (
        target === 'dark' ? (
          <Moon className="w-5 h-5" aria-hidden="true" />
        ) : target === 'winter' ? (
          <Snowflake className="w-5 h-5" aria-hidden="true" />
        ) : (
          <Sun className="w-5 h-5" aria-hidden="true" />
        )
      ) : (
        <span className="w-5 h-5" />
      )}
    </button>
  );
}
