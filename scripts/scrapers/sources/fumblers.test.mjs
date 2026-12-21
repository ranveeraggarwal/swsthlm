import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import { parse, parseWhen, resolveYear, venueMatcher, isOutsideStockholm, relevance } from './fumblers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, '../fixtures/fumblers-linktree.html'), 'utf-8');
const venues = Papa.parse(
  readFileSync(path.join(here, '../../../data/venues.csv'), 'utf-8'),
  { header: true, skipEmptyLines: true },
).data;

// The fixture was saved on 2026-12-20.
const REF = { year: 2026, month: 12, day: 20 };
const { events, notes } = parse(html, { venues, refDate: REF });

// A Linktree page with the given link titles, in the real page's shape.
const page = (...titles) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
  props: { pageProps: { links: titles.map((title, i) => ({ title, url: `https://example.com/${i}` })) } },
})}</script>`;

describe('fumblers parser (fixture)', () => {
  it('is a band list: every gig is a dance night', () => {
    expect(relevance).toBe('all');
  });

  it('proposes the Parken Söder gig, with the class time as start', () => {
    expect(events).toEqual([{
      id: 'fumblers-2027-01-31',
      name: 'Livejazz & Lindy Hop',
      style: 'lindy-hop',
      venueId: 'parken-soder',
      date: '2027-01-31',
      start: '18:30',
      end: '22:00',
      music: 'live',
      band: 'Fumblers',
      organizer: 'Fumblers',
      price: '',
      beginnerClass: '18:30',
      url: 'https://woost.se/k/lindy-hop-31-jan',
      description: '',
      status: 'live',
    }]);
  });

  it('flags the gig at an untracked venue instead of inventing one', () => {
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/untracked venue "Stockholms improvisationsteater"/);
  });

  it('ignores the Contact, Facebook and Instagram links', () => {
    expect(notes.join(' ')).not.toMatch(/Contact|Facebook|Instagram/);
  });
});

describe('fumblers title parsing', () => {
  it('reads weekday, date and an hour range', () => {
    expect(parseWhen('🎄 Sun 20 Dec, 17–21')).toEqual({ month: 12, day: 20, weekday: 0, start: 17 * 60, end: 21 * 60 });
  });

  it('reads minutes in a range', () => {
    expect(parseWhen('Fri 5 Feb, 19:30-23.15')).toMatchObject({ start: 19 * 60 + 30, end: 23 * 60 + 15 });
  });

  it('reads Swedish month and weekday abbreviations', () => {
    expect(parseWhen('Lör 3 okt')).toMatchObject({ month: 10, day: 3, weekday: 6 });
  });

  it('is not fooled by a link without a date', () => {
    expect(parseWhen('✉️ Contact us')).toBeNull();
  });

  it('uses the weekday to pick the year', () => {
    // 31 Jan is a Sunday in 2027, not in 2026.
    expect(resolveYear(1, 31, 0, REF)).toBe(2027);
    // 20 Dec is a Sunday in 2026.
    expect(resolveYear(12, 20, 0, REF)).toBe(2026);
  });

  it('falls back to the month window without a weekday', () => {
    expect(resolveYear(2, 14, undefined, REF)).toBe(2027);
    expect(resolveYear(11, 14, undefined, REF)).toBe(2026);
  });

  it('matches venue names from venues.csv, accent-insensitively', () => {
    const venueOf = venueMatcher(venues);
    expect(venueOf('Alviks Kulturhus')).toBe('alvik');
    expect(venueOf('S:t Eriks Jazzbar')).toBe('sankteriksj');
    expect(venueOf('Årstaliden')).toBe('arstaliden');
    expect(venueOf('Somewhere New')).toBeNull();
  });
});

describe('fumblers edge cases', () => {
  it('uses an explicit range and leaves beginner_class empty without a class', () => {
    const { events: [e] } = parse(page('🎷 Fri 12 Feb, 19–23 · Swing Night · Alviks Kulturhus'), { venues, refDate: REF });
    expect(e).toMatchObject({ id: 'fumblers-2027-02-12', venueId: 'alvik', start: '19:00', end: '23:00', beginnerClass: '', style: 'all' });
  });

  it('flags a gig with no time instead of guessing a start', () => {
    const r = parse(page('🎷 Fri 12 Feb · Swing Night · Alviks Kulturhus'), { venues, refDate: REF });
    expect(r.events).toEqual([]);
    expect(r.notes[0]).toMatch(/no start time/);
  });

  it('flags a dated link that has no venue segment', () => {
    const r = parse(page('🎷 Fri 12 Feb, 19–23 · Swing Night'), { venues, refDate: REF });
    expect(r.events).toEqual([]);
    expect(r.notes[0]).toMatch(/not in "date · name · venue" form/);
  });

  it('keeps the first of two gigs on one date and flags the second', () => {
    const r = parse(page(
      'Fri 12 Feb, 19–23 · Swing Night · Alviks Kulturhus',
      'Fri 12 Feb, 20–23 · Late Set · Parken Söder',
    ), { venues, refDate: REF });
    expect(r.events.map((e) => e.venueId)).toEqual(['alvik']);
    expect(r.notes[0]).toMatch(/second gig on 2027-02-12/);
  });

  it('skips an out-of-town gig without proposing or flagging it', () => {
    const r = parse(page(
      'Sat 13 Feb, 19–23 · Swing Night · Katalin, Uppsala',
      'Sun 14 Feb, 18–21 · Lindy Exchange · Folkets Hus Göteborg',
    ), { venues, refDate: REF });
    expect(r.events).toEqual([]);
    expect(r.notes).toEqual([]);
  });

  it('only treats whole town names as out of town', () => {
    expect(isOutsideStockholm('Katalin, Uppsala')).toBe(true);
    expect(isOutsideStockholm('Göteborg')).toBe(true);
    expect(isOutsideStockholm('Stockholms improvisationsteater')).toBe(false);
    expect(isOutsideStockholm('Lundagatan 5')).toBe(false); // "lund" inside a street name
  });

  it('resolves aliases and ignores aliases not present in venues.csv', () => {
    const venueOf = venueMatcher(venues);
    expect(venueOf('Årsta dansbana')).toBe('arstaliden');
    expect(venueMatcher([{ id: 'other', name: 'Other Venue' }])('Årsta dansbana')).toBeNull();
  });

  it('rejects 24:30, accepts 24:00, and parses ASCII Swedish weekday abbreviations', () => {
    expect(parseWhen('Fri 12 Feb, 20:00–24:30')).toMatchObject({ start: 20 * 60, end: null });
    expect(parseWhen('Fri 12 Feb, 20:00–24:00')).toMatchObject({ start: 20 * 60, end: 0 });
    expect(parseWhen('Man 1 Feb, 19–22')).toMatchObject({ month: 2, day: 1, weekday: 1, start: 19 * 60, end: 22 * 60 });
  });

  it('falls back to the band name if stripping the class note empties the middle segment', () => {
    const { events: [e] } = parse(page('🎷 Fri 12 Feb · (beginner class 18:30) · Parken Söder'), { venues, refDate: REF });
    expect(e).toMatchObject({ name: 'Fumblers', start: '18:30', end: '22:00', beginnerClass: '18:30' });
  });

  it('suppresses notes for past gigs left on Linktree', () => {
    const afterDec20 = parse(html, { venues, refDate: { year: 2026, month: 12, day: 21 } });
    expect(afterDec20.notes).toEqual([]);

    const r = parse(page(
      '🎷 Sun 20 Dec, 17–21 · Malformed Title',
      '🎷 Sun 20 Dec · No Time · Parken Söder',
    ), { venues, refDate: { year: 2026, month: 12, day: 21 } });
    expect(r.notes).toEqual([]);
  });

  it('throws when the page has no Linktree data', () => {
    expect(() => parse('<html></html>', { venues, refDate: REF })).toThrow(/__NEXT_DATA__/);
  });
});
