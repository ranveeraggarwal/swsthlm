// Source: Lönnkrogen at Scalateatern (scalateatern.se).
//
// Scala is a theatre that runs many shows; the only swing night is Lönnkrogen,
// the speakeasy club night in the cellar (Källaren) with a live band. So this
// source is scoped to that one show, not the whole venue — like Årstaliden is
// scoped to its Lindy page — and declares relevance 'all'.
//
// The show page is a fixed URL (/forestallning/lonnkrogen-5/, in use since
// 2022). If it ever disappears — a 404, or a redirect to something that isn't
// Lönnkrogen — scrape() throws, and the runner reports it as a failed source
// in the nightly PR, so a human can find the new page and update SHOW_URL.
//
// The show page has a "Datum & biljetter" list of `.post-list--item` cards:
// day ("05"), month ("dec"), start time ("21:00"), title ("LÖNNKROGEN"). The
// page body carries "Entré: 100kr / 75kr (student)". The page also has a
// "Närmast på Scala" widget listing other shows; it is ignored.
//
// Dates are day + short month only, no year. The year is resolved against
// refDate: a month more than two months behind refDate's month is next year
// (a January date seen in December). Past dates are dropped by the runner.
//
// Ids are `lonnkrogen-<date>`, not the usual `<venue>-<date>`: the night has
// been hand-entered under that scheme since before this source existed, and the
// runner only proposes updates for an id it already knows. Matching it lets the
// scraper keep those rows current (a moved page URL, a changed time or price).
//
// The cards list a start time (doors) only. `end` is required downstream, so
// it is filled as start + SLOT_HOURS — 21:00 → 01:00, matching the hand-entered
// rows. A human corrects it on review if a night runs differently.

import * as cheerio from 'cheerio';

export const id = 'scala';
export const label = 'Scala / Lönnkrogen';
export const relevance = 'all';
// A failure here means the page moved; fail the nightly run so someone notices.
export const alertOnFailure = true;

export const url = 'https://www.scalateatern.se/forestallning/lonnkrogen-5/';
const VENUE_ID = 'scala';
const NAME = 'Lönnkrogen';
const SLOT_HOURS = 4;
const ID_PREFIX = 'lonnkrogen';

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
  if (month < ref.month - 2) return ref.year + 1; // January card seen in December
  if (month > ref.month + 9) return ref.year - 1; // stale December card seen in January
  return ref.year;
}

// "Entré: 100kr / 75kr (student)" -> "100/75 kr (student)", the format the
// hand-entered rows use. A single price -> "100 kr". Empty if absent.
// The facts sit in one <p> as <br>-separated lines, so split on <br> and read
// the line that starts with "Entré:".
export function normalizePrice(raw) {
  const s = clean(raw);
  const two = s.match(/^(\d+)\s*kr\s*\/\s*(\d+)\s*kr\b\s*(.*)$/i);
  if (two) return clean(`${two[1]}/${two[2]} kr ${two[3]}`);
  return s.replace(/(\d)\s*kr\b/gi, '$1 kr');
}

function extractPrice($) {
  for (const p of $('.editor-content p').toArray()) {
    for (const line of ($(p).html() ?? '').split(/<br\s*\/?>/i)) {
      const m = clean(cheerio.load(line).text()).match(/^Entré:\s*(.+)$/i);
      if (m) return normalizePrice(m[1]);
    }
  }
  return '';
}

// Is this a Lönnkrogen show page? Guards against a slug that answers 200 with
// something else (a redirect to the start page, a different show).
export function isShowPage(html) {
  const $ = cheerio.load(html);
  return /lönnkrogen/i.test(clean($('h1').text()));
}

// One show page -> CandidateEvent[].
export function parse(html, refDate, pageUrl = url) {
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
      id: `${ID_PREFIX}-${date}`,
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

export async function scrape() {
  const res = await fetch(url, { redirect: 'follow' });
  if (res.status === 404) {
    throw new Error(`${label}: ${url} is gone (404) — find the new Lönnkrogen page and update the url in scripts/scrapers/sources/scala.mjs`);
  }
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} for ${url}`);
  const html = await res.text();
  if (!isShowPage(html)) {
    throw new Error(`${label}: ${url} is no longer a Lönnkrogen page — find the new one and update the url in scripts/scrapers/sources/scala.mjs`);
  }
  return parse(html);
}
