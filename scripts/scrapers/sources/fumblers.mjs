// Source: Fumblers (band) — their Linktree, linktr.ee/fumblersjazzband.
//
// A band source, not a venue source: Fumblers are a Stockholm swing band
// ("Lindy Hop Dancers Turned Jazz Band") and every gig they list is a dance
// night, so relevance is 'all'. Because one band plays many venues, this source
// is cross-venue: each gig's venue string is mapped to a `venue_id` from
// data/venues.csv. A gig at a venue we don't track is NEVER given an invented
// venue — it is reported as a note for a human to add by hand.
//
// Linktree is a Next.js page. Its links sit in the `__NEXT_DATA__` JSON at
// props.pageProps.links, each with a `title` and `url`. The band writes one
// link per upcoming gig, titled like
//
//   🎄 Sun 20 Dec, 17–21 · Lindy Hop & Christmas Joy · Stockholms improvisationsteater
//   🎷 Sun 31 Jan · Livejazz & Lindy Hop (beginner class 18:30) · Parken Söder
//
// i.e. "<emoji> <weekday> <day> <month>[, <start>–<end>] · <name> · <venue>".
// Stockholm only: a gig becomes an event only at a venue in venues.csv. An
// untracked venue that names another town (OUTSIDE_STOCKHOLM) is skipped
// silently; any other untracked venue is reported, since it may be a new
// Stockholm place.
//
// A link is a gig iff its first segment holds a "<day> <month>" date; the rest
// (Contact, Facebook, Instagram) are ignored silently. A gig link whose title
// doesn't fit the rest of the shape (no name/venue segment, no usable time) is
// reported as a note rather than guessed at.
//
// Year: the title has no year. The weekday is used to pick it — of last year,
// this year and next year, the one where that date falls on that weekday,
// nearest to today. Without a weekday (or if none matches) it falls back to
// the same month-window rule as Scala.
//
// Times: "17–21" gives start and end. Without a range, a "beginner class
// 18:30" note gives the start (the class opens the night, as on the
// hand-entered Fumblers rows), and `end` — required downstream — is filled as
// start + SLOT_MINUTES (18:30 → 22:00, matching every hand-entered Fumblers
// night). A human corrects it on review if a night runs differently. With no
// time at all the gig is reported, not proposed.
//
// What the title can't tell us is left empty for review, never guessed: price,
// and description. `organizer` is required, and the band is the one listing the
// gig, so it is 'Fumblers' — the reviewer swaps in the host (Woost, SSS…) when
// the linked page names one.

import * as cheerio from 'cheerio';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';

export const id = 'fumblers';
export const label = 'Fumblers (band)';
export const relevance = 'all';
export const url = 'https://linktr.ee/fumblersjazzband';

const BAND = 'Fumblers';
const ID_PREFIX = 'fumblers';
const SLOT_MINUTES = 210; // 3.5h: 18:30 → 22:00

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, may: 5, jun: 6, jul: 7,
  aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12,
};
// Sunday = 0, matching Date#getUTCDay. English and Swedish abbreviations.
const WEEKDAYS = {
  sun: 0, sön: 0, son: 0, mon: 1, mån: 1, man: 1, tue: 2, tis: 2, wed: 3, ons: 3,
  thu: 4, tor: 4, fri: 5, fre: 5, sat: 6, lör: 6, lor: 6,
};

// Venue strings that don't match a venues.csv name or id as written. Keys are
// normalised (see normVenue). Everything else is matched against data/venues.csv,
// so adding a venue there is usually enough.
const VENUE_ALIASES = {
  'arsta dansbana': 'arstaliden',
};

// The site is Stockholm-only, and the band also plays elsewhere. A gig is only
// ever proposed at a venue in data/venues.csv (all Stockholm), so an
// out-of-town gig can never become an event. This list only decides whether an
// untracked venue is worth a note: one that names another town is skipped
// quietly, so the review PR doesn't ask anyone to add, say, an Uppsala venue.
// Normalised (accents stripped, lowercase); matched as whole words. Stockholm
// suburbs (Solna, Lidingö, Nacka…) are deliberately NOT here.
export const OUTSIDE_STOCKHOLM = [
  'uppsala', 'goteborg', 'gothenburg', 'malmo', 'lund', 'vasteras', 'orebro',
  'linkoping', 'norrkoping', 'jonkoping', 'gavle', 'sundsvall', 'umea', 'lulea',
  'karlstad', 'vaxjo', 'kalmar', 'visby', 'gotland', 'eskilstuna', 'nykoping',
  'sodertalje', 'norrtalje', 'enkoping', 'sigtuna', 'strangnas',
  'falun', 'borlange', 'helsingborg', 'halmstad', 'boras', 'trollhattan',
  'ostersund', 'kristianstad', 'karlskrona', 'skovde', 'hudiksvall',
  'oslo', 'kopenhamn', 'copenhagen', 'helsinki', 'helsingfors', 'tallinn',
  'aland', 'mariehamn', 'turku', 'abo', 'berlin', 'hamburg', 'london', 'paris',
  'herrang',
];

const pad = (n) => String(n).padStart(2, '0');
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const normVenue = (s) => clean(s).toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9:]+/g, ' ').trim();

function stockholmToday() {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm' }).format(new Date());
  const [year, month, day] = s.split('-').map(Number);
  return { year, month, day };
}

const weekdayOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const isRealDate = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

export function resolveYear(month, day, weekday, ref) {
  if (weekday !== undefined) {
    const refT = Date.UTC(ref.year, ref.month - 1, ref.day ?? 15);
    const fits = [ref.year - 1, ref.year, ref.year + 1]
      .filter((y) => isRealDate(y, month, day) && weekdayOf(y, month, day) === weekday)
      .sort((a, b) => Math.abs(Date.UTC(a, month - 1, day) - refT) - Math.abs(Date.UTC(b, month - 1, day) - refT));
    if (fits.length) return fits[0];
  }
  if (month < ref.month - 2) return ref.year + 1;
  if (month > ref.month + 9) return ref.year - 1;
  return ref.year;
}

// "17", "17:30", "17.30" -> minutes since midnight, or null.
function toMinutes(h, m) {
  const hh = Number(h);
  const mm = Number(m ?? 0);
  if (!((hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) || (hh === 24 && mm === 0))) return null;
  return (hh % 24) * 60 + mm;
}
const fmt = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;

// "🎷 Sun 31 Jan, 17–21" -> { month, day, weekday, start, end } (times may be null).
export function parseWhen(segment) {
  const s = clean(segment).toLowerCase();
  const d = s.match(/(?:([a-zåäö]{3})[a-zåäö]*\.?\s+)?(\d{1,2})\s+([a-zåäö]{3})[a-zåäö]*\.?/u);
  if (!d) return null;
  const month = MONTHS[d[3]];
  const day = Number(d[2]);
  if (!month || !(day >= 1 && day <= 31)) return null;
  const weekday = d[1] !== undefined ? WEEKDAYS[d[1]] : undefined;

  const rest = s.slice(d.index + d[0].length);
  const r = rest.match(/(\d{1,2})(?:[:.](\d{2}))?\s*[–—-]\s*(\d{1,2})(?:[:.](\d{2}))?/);
  const start = r ? toMinutes(r[1], r[2]) : null;
  const end = r ? toMinutes(r[3], r[4]) : null;
  return { month, day, weekday, start, end };
}

// Does a venue string name a town outside Stockholm?
export function isOutsideStockholm(raw) {
  const words = new Set(normVenue(raw).split(/[\s:]+/));
  return OUTSIDE_STOCKHOLM.some((town) => words.has(town));
}

// venues.csv rows -> lookup(venue string) -> venue_id | null.
export function venueMatcher(venues) {
  const byName = new Map();
  const validIds = new Set();
  for (const v of venues) {
    if (!v.id) continue;
    validIds.add(v.id);
    byName.set(normVenue(v.name), v.id);
    byName.set(normVenue(v.id), v.id);
  }
  return (raw) => {
    const key = normVenue(raw);
    const alias = VENUE_ALIASES[key];
    if (alias && (validIds.size === 0 || validIds.has(alias))) return alias;
    return byName.get(key) ?? null;
  };
}

function nextData(html) {
  const $ = cheerio.load(html);
  const raw = $('script#__NEXT_DATA__').text();
  if (!raw) throw new Error(`${label}: no __NEXT_DATA__ on ${url} — Linktree changed its page; update scripts/scrapers/sources/fumblers.mjs`);
  return JSON.parse(raw);
}

// Linktree page -> { events: CandidateEvent[], notes: string[] }.
// `venues` are data/venues.csv rows ({ id, name }); `refDate` is
// { year, month, day } (Stockholm today by default).
export function parse(html, { venues = [], refDate } = {}) {
  const ref = refDate ?? stockholmToday();
  const refIso = `${ref.year}-${pad(ref.month)}-${pad(ref.day ?? 1)}`;
  const venueOf = venueMatcher(venues);
  const links = nextData(html)?.props?.pageProps?.links ?? [];

  const events = [];
  const notes = [];
  const seen = new Set();

  for (const link of links) {
    const title = clean(link?.title);
    const parts = title.split(/\s+·\s+/);
    const when = parseWhen(parts[0]);
    if (!when) continue; // not a gig link (Contact, Facebook, Instagram…)

    const year = resolveYear(when.month, when.day, when.weekday, ref);
    if (!isRealDate(year, when.month, when.day)) continue;
    const date = `${year}-${pad(when.month)}-${pad(when.day)}`;
    const isPast = date < refIso;

    if (parts.length < 3) {
      if (!isPast) notes.push(`gig link not in "date · name · venue" form, skipped: "${title}"`);
      continue;
    }
    const venueRaw = clean(parts[parts.length - 1]);
    const middle = clean(parts.slice(1, -1).join(' · '));

    const classTime = middle.match(/beginner class\s+(\d{1,2})[:.](\d{2})|nybörjar\w*\s+(\d{1,2})[:.](\d{2})/i);
    const classMin = classTime ? toMinutes(classTime[1] ?? classTime[3], classTime[2] ?? classTime[4]) : null;
    const name = clean(middle.replace(/\s*\((?:[^)]*\b(?:beginner|nybörjar)[^)]*)\)\s*/gi, ' ')) || BAND;

    const venueId = venueOf(venueRaw);
    if (!venueId) {
      if (isOutsideStockholm(venueRaw)) continue; // out of town: not for this site
      if (!isPast) {
        notes.push(`untracked venue "${venueRaw}" — if it's in Stockholm, add it to data/venues.csv (or VENUE_ALIASES) and the gig will be proposed next run; if it's out of town, ignore this (or add the town to OUTSIDE_STOCKHOLM): "${title}"`);
      }
      continue;
    }

    const start = when.start ?? classMin;
    if (start === null) {
      if (!isPast) notes.push(`no start time in the title, skipped — add by hand: "${title}"`);
      continue;
    }
    const end = when.end ?? (start + SLOT_MINUTES) % (24 * 60);

    const eventId = `${ID_PREFIX}-${date}`;
    if (seen.has(eventId)) {
      if (!isPast) notes.push(`second gig on ${date}, skipped — add by hand: "${title}"`);
      continue;
    }
    seen.add(eventId);

    events.push({
      id: eventId,
      name,
      style: /lindy/i.test(name) ? 'lindy-hop' : 'all',
      venueId,
      date,
      start: fmt(start),
      end: fmt(end),
      music: 'live',
      band: BAND,
      organizer: BAND,
      price: '',
      beginnerClass: classMin !== null ? fmt(classMin) : '',
      url: clean(link?.url) || url,
      description: '',
      status: 'live',
    });
  }

  return { events, notes };
}

function loadVenues() {
  const text = readFileSync(path.join(process.cwd(), 'data', 'venues.csv'), 'utf-8');
  return Papa.parse(text, { header: true, skipEmptyLines: true }).data;
}

export async function scrape() {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} for ${url}`);
  return parse(await res.text(), { venues: loadVenues() });
}
