import { describe, expect, it } from 'vitest';
import {
  isDarkAppearance,
  isWinterSeason,
  nextTheme,
  resolveTheme,
} from './theme';

describe('isWinterSeason', () => {
  it('is true from December 1 through the end of February (including leap days)', () => {
    expect(isWinterSeason('2026-12-01')).toBe(true);
    expect(isWinterSeason('2026-12-02')).toBe(true);
    expect(isWinterSeason('2026-12-31')).toBe(true);
    expect(isWinterSeason('2027-01-01')).toBe(true);
    expect(isWinterSeason('2027-01-31')).toBe(true);
    expect(isWinterSeason('2027-02-28')).toBe(true);
    expect(isWinterSeason('2028-02-29')).toBe(true);
  });

  it('is false from March 1 through November 30', () => {
    expect(isWinterSeason('2027-03-01')).toBe(false);
    expect(isWinterSeason('2026-06-15')).toBe(false);
    expect(isWinterSeason('2026-11-30')).toBe(false);
  });

  it('rejects malformed dates', () => {
    expect(isWinterSeason('')).toBe(false);
    expect(isWinterSeason('2026-12')).toBe(false);
    expect(isWinterSeason('not-a-date')).toBe(false);
  });
});

describe('resolveTheme', () => {
  it('preserves winter during winter season and falls back to dark outside winter', () => {
    expect(resolveTheme('winter', true)).toBe('winter');
    expect(resolveTheme('winter', false)).toBe('dark');
  });

  it('preserves light and dark and defaults unknown values to light', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme(null, true)).toBe('light');
    expect(resolveTheme(undefined, false)).toBe('light');
    expect(resolveTheme('sepia', true)).toBe('light');
  });
});

describe('nextTheme', () => {
  it('cycles light -> dark -> winter -> light during winter', () => {
    expect(nextTheme('light', true)).toBe('dark');
    expect(nextTheme('dark', true)).toBe('winter');
    expect(nextTheme('winter', true)).toBe('light');
  });

  it('cycles light -> dark -> light outside winter', () => {
    expect(nextTheme('light', false)).toBe('dark');
    expect(nextTheme('dark', false)).toBe('light');
    expect(nextTheme('winter', false)).toBe('light');
  });
});

describe('isDarkAppearance', () => {
  it('treats dark and winter as dark appearance', () => {
    expect(isDarkAppearance('light')).toBe(false);
    expect(isDarkAppearance('dark')).toBe(true);
    expect(isDarkAppearance('winter')).toBe(true);
  });
});
