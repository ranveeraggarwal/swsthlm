// Source: Lönnkrogen at Scalateatern (scalateatern.se).
//
// Scala is a theatre that runs many shows; the only swing night is Lönnkrogen,
// the speakeasy club night in the cellar (Källaren) with a live band. So this
// source is scoped to that one show, not the whole venue — like Årstaliden is
// scoped to its Lindy page — and declares relevance 'all'.
//
// Two steps:
//   1. The programme listing (/forestallningar/) is scanned for show pages
//      whose slug starts with "lonnkrogen". Scala re-creates the show page each
//      season (lonnkrogen-5 today), so the slug is discovered, not hardcoded.
//      If the listing yields nothing, FALLBACK_URL is tried.
//   2. Each show page has a "Datum & biljetter" list of `.post-list--item`
//      cards: day ("05"), month ("dec"), start time ("21:00"), title
//      ("LÖNNKROGEN"). The page body carries "Entré: 100kr / 75kr (student)".
//
// Dates are day + short month only, no year. The year is resolved against
// refDate: a month more than two months behind refDate's month is next year
// (a January date seen in December). Past dates are dropped by the runner.
//
// The cards list a start time (doors) only. `end` is required downstream, so
// it is filled as start + SLOT_HOURS — 21:00 → 01:00, matching the hand-entered
// rows. A human corrects it on review if a night runs differently.

import * as cheerio from 'cheerio';

export const id = 'scala';
export const label = 'Scala / Lönnkrogen';
export const url = 'https://www.scalateatern.se/forestallningar/';
export const relevance = 'all';

const BASE = 'https://www.scalateatern.se';
const FALLBACK_URL = `${BASE}/forestallning/lonnkrogen-5/`;
const VENUE_ID = 'scala';
const NAME = 'Lönnkrogen';
const SLOT_HOURS = 4;

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12,
};

const pad = (n) => String(n).padStart(2, '0');
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

function stockholmToday() {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm' })
    .format(new Date()).split('-').map(Number);
  return { year: y, month: m };
}

function resolveYear(month, ref) {
  return month < ref.month - 2 ? ref.year + 1 : ref.year;
}

// "Entré: 100kr / 75kr (student)" -> "100 kr / 75 kr (student)". Empty if absent.
// The facts sit in one <p> as <br>-separated lines, so split on <br> and read
// the line that starts with "Entré:".
function extractPrice($) {
  for (const p of $('.editor-content p').toArray()) {
    for (const line of ($(p).html() ?? '').split(/<br\s*\/?>/i)) {
      const m = clean(cheerio.load(line).text()).match(/^Entré:\s*(.+)$/i);
      if (m) return m[1].replace(/(\d)\s*kr\b/gi, '$1 kr').trim();
    }
  }
  return '';
}

// Programme listing -> absolute URLs of Lönnkrogen show pages (deduped).
export function parseListing(html) {
  const $ = cheerio.load(html);
  const urls = new Set();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const abs = href.startsWith('/') ? `${BASE}${href}` : href;
    if (/^https:\/\/www\.scalateatern\.se\/forestallning\/lonnkrogen[a-z0-9-]*\/?$/i.test(abs)) {
      urls.add(abs.endsWith('/') ? abs : `${abs}/`);
    }
  });
  return [...urls];
}

// One show page -> CandidateEvent[].
export function parse(html, refDate, pageUrl = FALLBACK_URL) {
  const ref = refDate ?? stockholmToday();
  const $ = cheerio.load(html);
  const price = extractPrice($);

  const events = [];
  const seen = new Set();

  $('#datum-biljetter').nextAll('.post-list').find('.post-list--item').each((_, el) => {
    const card = $(el);
    const title = clean(card.find('.title').text());
    if (!/lönnkrogen/i.test(title)) return;

    const day = Number(clean(card.find('.date .day').text()));
    const month = MONTHS[clean(card.find('.date .month').text()).toLowerCase().slice(0, 3)];
    if (!month || !(day >= 1 && day <= 31)) return;

    const t = clean(card.find('.meta').text()).match(/\b(\d{1,2}):(\d{2})\b/);
    if (!t) return;
    const sh = Number(t[1]);
    const sm = Number(t[2]);
    if (sh > 23 || sm > 59) return;

    const date = `${resolveYear(month, ref)}-${pad(month)}-${pad(day)}`;
    if (seen.has(date)) return;
    seen.add(date);

    events.push({
      id: `${VENUE_ID}-${date}`,
      name: NAME,
      style: 'all',
      venueId: VENUE_ID,
      date,
      start: `${pad(sh)}:${pad(sm)}`,
      end: `${pad((sh + SLOT_HOURS) % 24)}:${pad(sm)}`,
      music: 'live',
      band: NAME,
      organizer: NAME,
      price,
      url: pageUrl,
      description: '',
      status: 'live',
    });
  });

  return events;
}

async function fetchText(u) {
  const res = await fetch(u, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} for ${u}`);
  return res.text();
}

export async function scrape() {
  let pages = parseListing(await fetchText(url));
  if (pages.length === 0) pages = [FALLBACK_URL];

  const ref = stockholmToday();
  const results = await Promise.all(pages.map(async (p) => parse(await fetchText(p), ref, p)));

  // Two show pages listing the same night: keep the first.
  const byDate = new Map();
  for (const e of results.flat()) if (!byDate.has(e.date)) byDate.set(e.date, e);
  return [...byDate.values()];
}
