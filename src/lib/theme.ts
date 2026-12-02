// Theme helpers: light, dark, and a seasonal winter mode (dark + snowfall)
// available from December 1 through the end of February in Stockholm.
//
// Pure functions take a Stockholm YYYY-MM-DD date string rather than reading a
// clock, matching `lib/date/calendar.ts` and `features/easter-eggs/rains.ts`.

export type Theme = 'light' | 'dark' | 'winter';

export const THEME_STORAGE_KEY = 'theme';

/** Dispatched on `window` whenever the active theme changes so every toggle
 *  instance and the snowfall overlay stay in sync without a React context. */
export const THEME_CHANGE_EVENT = 'sthlmswing:theme-change';

export const THEME_COLOR: Record<Theme, string> = {
  light: '#a03b00',
  dark: '#211913',
  winter: '#211913',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether winter mode is available for a Stockholm YYYY-MM-DD date:
 * December 1 through the end of February (handles leap years automatically).
 */
export function isWinterSeason(dateStr: string): boolean {
  if (!ISO_DATE.test(dateStr)) return false;
  const month = dateStr.slice(5, 7);
  return month === '12' || month === '01' || month === '02';
}

/**
 * Resolve a stored `localStorage` / `data-theme` value into a valid active
 * theme. Outside winter, a saved `'winter'` falls back to `'dark'` so returning
 * visitors keep the dark palette instead of flashing back to light.
 */
export function resolveTheme(
  stored: string | null | undefined,
  winterAvailable: boolean,
): Theme {
  if (stored === 'winter') return winterAvailable ? 'winter' : 'dark';
  if (stored === 'dark') return 'dark';
  return 'light';
}

/** Next theme in the header toggle cycle. */
export function nextTheme(current: Theme, winterAvailable: boolean): Theme {
  if (current === 'light') return 'dark';
  if (current === 'dark') return winterAvailable ? 'winter' : 'light';
  return 'light';
}

/** Both dark and winter share the espresso dark palette. */
export function isDarkAppearance(theme: Theme): boolean {
  return theme === 'dark' || theme === 'winter';
}
