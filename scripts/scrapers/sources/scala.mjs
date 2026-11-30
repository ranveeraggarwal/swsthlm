// Source: Lönnkrogen at Scalateatern (scalateatern.se).
//
// Scala is a theatre that runs many shows; the only swing night is Lönnkrogen,
// the speakeasy club night in the cellar (Källaren) with a live band. So this
// source is scoped to that one show, not the whole venue — like Årstaliden is
// scoped to its Lindy page — and declares relevance 'all'.
//
// Scala re-creates the show page each season under a numbered slug
// (/forestallning/lonnkrogen-5/ today). The current number lives in
// scripts/scrapers/state/scala.json. Every night the source reads that page
// AND probes the next one up (N+1). Scala answers 404 for a slug that doesn't
// exist yet. When N+1 turns up as a Lönnkrogen page:
//   - its dates are proposed like any other (events PR), and
//   - the source proposes bumping the state file to N+1, which the runner
//     writes and the workflow opens as its own PR (bot/source-updates). Once
//     that is merged the source reads N+1 and probes N+2.
// The bump is a proposal, never applied silently — a human sees the new page
// and the move in review.
//
// Each show page has a "Datum & biljetter" list of `.post-list--item` cards:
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
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const id = 'scala';
export const label = 'Scala / Lönnkrogen';
export const relevance = 'all';

const BASE = 'https://www.scalateatern.se';
export const showUrl = (n) => `${BASE}/forestallning/lonnkrogen-${n}/`;

const STATE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '../state/scala.json');
const STATE_REL = 'scripts/scrapers/state/scala.json';

export function readVersion() {
  const v = JSON.parse(readFileSync(STATE_PATH, 'utf-8')).version;
  if (!Number.isInteger(v) || v < 1) throw new Error(`${STATE_REL}: version must be a positive integer`);
  return v;
}

// Read at import only for the `url` label. A broken state file must not crash
// the runner before other sources run, so it falls back here and scrape()
// (inside the runner's per-source try/catch) reports the real error.
let initialVersion = null;
try { initialVersion = readVersion(); } catch { /* reported by scrape() */ }
export const url = initialVersion ? showUrl(initialVersion) : `${BASE}/forestallning/`;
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

// Set by scrape(); read by the runner through stateProposal().
let proposal = null;

// null, or { path, content, note } — a state-file change for a human to review.
export function stateProposal() {
  return proposal;
}

async function fetchPage(u) {
  const res = await fetch(u, { redirect: 'follow' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status} for ${u}`);
  return res.text();
}

export async function scrape() {
  proposal = null;
  const ref = stockholmToday();
  const current = readVersion();
  const next = current + 1;

  const currentHtml = await fetchPage(showUrl(current));
  const currentIsLive = currentHtml !== null && isShowPage(currentHtml);

  // The N+1 probe is speculative: an unpublished draft (403) or a hiccup on
  // it must not sink a working scrape of N. Its error only matters when N is
  // gone too.
  let nextError = null;
  const nextHtml = await fetchPage(showUrl(next)).catch((e) => { nextError = e; return null; });
  const nextIsLive = nextHtml !== null && isShowPage(nextHtml);

  const events = [];
  if (!currentIsLive && !nextIsLive) {
    if (nextError) throw nextError;
    throw new Error(`${label}: ${showUrl(current)} is no longer a Lönnkrogen page and ${showUrl(next)} doesn't exist yet — find the new page and update ${STATE_REL}`);
  }
  if (currentIsLive) events.push(...parse(currentHtml, ref, showUrl(current)));
  if (nextIsLive) {
    events.push(...parse(nextHtml, ref, showUrl(next)));
    proposal = {
      path: STATE_REL,
      content: `${JSON.stringify({ version: next }, null, 2)}\n`,
      note: `Scala has a new Lönnkrogen page: ${showUrl(next)} . Merging this moves the scraper from lonnkrogen-${current} to lonnkrogen-${next}; from then on it also checks lonnkrogen-${next + 1}.`,
    };
  }

  // Both pages listing the same night: keep the newer page's card.
  const byDate = new Map();
  for (const e of events) byDate.set(e.date, e);
  return [...byDate.values()].sort((x, y) => x.date.localeCompare(y.date));
}
