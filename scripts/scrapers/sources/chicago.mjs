// Source: Chicago Swing Dance Studio events (chicago75.se/pa-gang).
//
// The /pa-gang page has two separate schedules:
//   - `[data-kalendarium]` ("Kalendarium") mixes studio courses (`k-*` rows)
//     with upcoming events — ignored so weekly classes never enter the feed.
//   - `#evenemang` (`[data-event-list]`) holds `<a data-card>` tiles for
//     events (Danskväll, Konsert, Workshop), each linking to `/evenemang/<slug>`
//     with a `data-when` / `data-start` timestamp.
//
// Individual event pages publish Schema.org `Event` JSON-LD (UTC `startDate`
// and `endDate` converted to Europe/Stockholm local date/time), an `<p class="overrad">`
// category line (`Danskväll`, `Konsert`, or `Workshop`), `<h1>` title, `<div class="desc">`
// rich-text blurb, and a sidebar facts panel (`Datum`, `Tid`, `Pris`).
//
// Studio courses and standalone classes/workshops published under `#evenemang`
// are dropped by `mergeSameNight`; only an immediate pre-event taster class
// (ending within 60 minutes of a single main event on the same night) is folded
// into the main event as `taster_class`.
//
// Chicago is a swing-dedicated venue → relevance: 'all', keep every dance event.

import * as cheerio from 'cheerio';

export const id = 'chicago';
export const label = 'Chicago Swing Dance Studio';
export const url = 'https://chicago75.se/pa-gang';
export const relevance = 'all';

const VENUE_ID = 'chicago';
const ORGANIZER = 'Chicago Swing Dance Studio';
const BASE = 'https://chicago75.se';

const pad = (n) => String(n).padStart(2, '0');

const STHLM_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Stockholm',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// hourCycle: 'h23' keeps midnight as "00:00" rather than "24:00".
const STHLM_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Stockholm',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function stockholmToday() {
  return STHLM_DATE.format(new Date());
}

function isoToStockholm(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return { date: STHLM_DATE.format(d), time: STHLM_TIME.format(d) };
}

function extractJsonLdEvent($) {
  const isEventNode = (node) => {
    if (!node || typeof node !== 'object') return false;
    const t = node['@type'];
    const types = Array.isArray(t) ? t : [t];
    return types.some((v) => typeof v === 'string' && v.endsWith('Event'));
  };
  const collect = (node) => {
    if (!node) return [];
    if (Array.isArray(node)) return node.flatMap(collect);
    if (typeof node === 'object') {
      if (Array.isArray(node['@graph'])) return [node, ...node['@graph'].flatMap(collect)];
      return [node];
    }
    return [];
  };
  for (const el of $('script[type="application/ld+json"]').toArray()) {
    try {
      const parsed = JSON.parse($(el).html() ?? '');
      const match = collect(parsed).find(isEventNode);
      if (match) return match;
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

const SWEDISH_MONTHS = {
  januari: 1,
  februari: 2,
  mars: 3,
  april: 4,
  maj: 5,
  juni: 6,
  juli: 7,
  augusti: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
};

// "lördag 12 december 2026" → "2026-12-12"
function parseSwedishDate(str) {
  const m = (str ?? '').match(/\b(\d{1,2})\s+([a-zåäö]+)\s+(\d{4})\b/i);
  if (!m) return null;
  const day = Number(m[1]);
  const month = SWEDISH_MONTHS[m[2].toLowerCase()];
  const year = Number(m[3]);
  if (!month || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

// "20:00–23:00" → { start: '20:00', end: '23:00' }
function parseTimeRange(str) {
  const m = (str ?? '').match(/\b(\d{1,2}):(\d{2})\s*[–\-]\s*(\d{1,2}):(\d{2})\b/);
  if (!m) return null;
  const sh = Number(m[1]);
  const sm = Number(m[2]);
  let eh = Number(m[3]);
  const em = Number(m[4]);
  if (eh === 24 && em === 0) eh = 0;
  if (sh > 23 || sm > 59 || eh > 23 || em > 59) return null;
  return { start: `${pad(sh)}:${pad(sm)}`, end: `${pad(eh)}:${pad(em)}` };
}

// Strip invisible filler characters and collapse whitespace so prose round-trips
// through CSV as one clean line.
const INVISIBLE = /[\u200b\u200c\u200d\u2060\ufeff\u00a0]/g;
const clean = (s) => (s ?? '').replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();

// DATA.md description hygiene: the structured date is the date, so a stray
// "Lördag 13/6" in the prose gets stripped rather than shipped.
const DATE_IN_PROSE =
  /\s*\b(?:(?:mån|tis|ons|tors|fre|lör|sön)dag(?:en)?\s+)?\d{1,2}\/\d{1,2}(?:\s+\d{4})?\b/gi;

// The event template renders a facts panel of label/value pairs:
// <p>Datum</p><p>lördag 12 december 2026</p>, <p>Tid</p><p>20:00–23:00</p>,
// <p>Pris</p><p>150 kr (100 kr för rabatterade)</p>.
function factValue($, fieldLabel) {
  const cell = $('p, div, dt')
    .filter((_, el) => {
      const $el = $(el);
      return $el.children().length === 0 && $el.text().trim() === fieldLabel;
    })
    .first();
  return clean(cell.next().text());
}

// "Har varit · Danskväll · lördag 12 december 2026" → "Danskväll"
// "Konsert · lör 19 dec" → "Konsert"
function parseCategory($) {
  const text = clean($('p.overrad').first().text());
  if (!text) return '';
  const parts = text.split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length && /^har varit$/i.test(parts[0])) parts.shift();
  return parts.length >= 2 ? parts[0] : '';
}

// Some blurbs publish the DJ as a line of its own: "DJ: Andreas Ohlsson". That
// is a structured fact, so it goes in `dj` and comes out of the prose (DATA.md:
// DJ/band are never written in prose). "DJ: TBA" (and "CLW - TBA") is unknown.
const DJ_LINE = /^DJs?\s*:\s*(.*)$/i;
const UNKNOWN = /^(?:tba|tbc|t\.b\.a\.?)?$/i;

// Prose that says the night is DJ-played, for pages whose title doesn't:
// "up-tempo DJ music for fast dancing", "Elevdanserna är DJ-kvällar".
const DJ_PROSE = /\bDJ[\s-]?(?:music\b|musik\b|kväll)/i;

// The same fact the other way round: "music from DJs", "swing music, …, from
// one of our favorite DJs", "musik från DJ …", or "dancing to the house DJ".
// Kept to one sentence, and a sentence that also mentions live music, a band,
// or break-fill DJing ("in the breaks", "i pausen") doesn't count.
const MUSIC_FROM_DJ = /(?<!\p{L})(?:music|musik|tunes)(?!\p{L}).*(?<!\p{L})(?:from|by|från|av)(?!\p{L}).*\bDJs?\b/iu;
const DANCE_TO_DJ = /(?:dancing|dans(?:a|ar)?)(?!\p{L}).*(?<!\p{L})(?:to|till)(?!\p{L}).*\bDJs?\b/iu;
const LIVE_PROSE = /(?<!\p{L})(?:live|levande|livemusik|(?:stor|live|jazz|swing|blues|dans|hus|house|gäst|kvälls|cover|rock)?band(?:et|en|s)?|orkester(?:n|ns)?|orchestras?)(?!\p{L})/iu;
const BREAK_PROSE = /(?<!\p{L})(?:in the breaks?|between (?:the )?sets|i paus(?:en|erna)|mellan set(?:en|ten))(?!\p{L})/iu;

const saysDjNight = (line) => DJ_PROSE.test(line)
  || line.split(/[.!?]+(?:\s|$)/).some((s) => (
    (MUSIC_FROM_DJ.test(s) || DANCE_TO_DJ.test(s)) && !LIVE_PROSE.test(s) && !BREAK_PROSE.test(s)
  ));

// A DJ named at the end of such a sentence: "… one of our favorite DJs - Salta
// Katten." Needs the spaced dash and a capitalised name, so ordinary prose
// after "DJs" is never mistaken for one.
const DJ_INLINE = /(\bDJs?)\s+[-–—]\s+(\p{Lu}[^.!?,;:()]*?)(?=\s*(?:[.!?]|$))/u;

// The `.desc` body is the organizer's blurb. Two pieces of chrome come off:
// a leading line repeating the event title, and the studio sign-off that
// closes every post.
//
// The organizer's layout is kept: each <p> is a paragraph and each <br> a line
// break, written as the literal `\n` escape the loader turns back into a real
// newline (docs/DATA.md "Description hygiene") — the CSV row stays one line.
//
// Besides the prose, the blurb is read for who is playing: `dj` from a
// "DJ: …" line or a "… DJs - Name." sentence (either way the name leaves the
// prose), and `djNight` when it says the night is DJ-played at all.
function parseBody($, name) {
  const $body = $('.desc').first();
  if (!$body.length) return { description: '', dj: undefined, djNight: false };

  $body.find('br').replaceWith('\n');

  const title = clean(name).toLowerCase();
  const paragraphs = $body
    .find('p')
    .toArray()
    .map((el) => $(el)
      .text()
      .split('\n')
      .map((line) => clean(line.replace(DATE_IN_PROSE, '')))
      .filter(Boolean)
      .filter((line) => line.toLowerCase() !== title)
      .filter((line) => !/^chicago swing dance studio$/i.test(line)));

  const lines = paragraphs.flat();
  const djNight = lines.some((line) => DJ_LINE.test(line) || saysDjNight(line));
  const djLine = lines.map((line) => DJ_LINE.exec(line)?.[1].trim()).find((n) => n !== undefined);
  const inlineSource = djLine === undefined
    ? lines.find((line) => saysDjNight(line) && DJ_INLINE.test(line))
    : undefined;
  const djName = djLine ?? (inlineSource && DJ_INLINE.exec(inlineSource)[2].trim());

  const description = paragraphs
    .map((para) => para
      .filter((line) => !DJ_LINE.test(line))
      .map((line) => (line === inlineSource ? line.replace(DJ_INLINE, '$1') : line))
      .join('\\n'))
    .filter(Boolean)
    .join('\\n\\n');

  return {
    description,
    dj: djName && !UNKNOWN.test(djName) ? djName : undefined,
    djNight,
  };
}

// Straight or curly apostrophe — Chicago's pages use both.
const ZINKENS = /\bZinken['’]?s Rhythm Club\b/i;

/**
 * Parse one Chicago event page HTML → CandidateEvent[]. Pure — no network.
 * Returns a single-element array on success, [] if the page can't be parsed.
 */
export function parse(html) {
  const $ = cheerio.load(html);
  const ld = extractJsonLdEvent($);

  const name = clean($('h1').first().text()) || clean(ld?.name);
  if (!name) return [];

  const startInfo = isoToStockholm(ld?.startDate);
  const endInfo = isoToStockholm(ld?.endDate);
  const factTime = parseTimeRange(factValue($, 'Tid'));
  const date = startInfo?.date || parseSwedishDate(factValue($, 'Datum'));
  const start = startInfo?.time || factTime?.start;
  const end = endInfo?.time || factTime?.end;
  if (!date || !start || !end) return [];

  const rawUrl = $('link[rel="canonical"]').attr('href')?.trim()
    || $('meta[property="og:url"]').attr('content')?.trim()
    || ld?.url
    || url;
  let eventUrl = url;
  try {
    eventUrl = new URL(rawUrl, BASE).href;
  } catch {
    eventUrl = url;
  }

  const category = parseCategory($);
  const body = parseBody($, name);

  // "DJs The Hot Shots" → music:'dj', dj:'The Hot Shots'
  // "DJ-kväll"         → music:'dj', no dj name (no space after DJs?)
  // Titles like "Zinken's Rhythm Club" don't say, so the blurb gets a say
  // ("DJ music", "DJ: …") — unless the title itself says Live, which wins: a
  // live night's blurb can mention DJs without being one. With no signal at
  // all it stays 'live': `music` is required on a one-off, so it can't be blank.
  const djMatch = /\bDJs?\s+(.+)/i.exec(name);
  const isDj = djMatch || /\bDJs?\b/i.test(name) || (body.djNight && !/\blive\b/i.test(name));
  const music = isDj ? 'dj' : 'live';
  const dj = djMatch?.[1].trim() || body.dj;

  // "Chicago Live Wednesdays - Hällgren's Lucky Quartet" → band:"Hällgren's Lucky Quartet"
  const isLiveWednesdays = music === 'live' && /^Chicago Live Wednesdays\b/.test(name);
  const bandMatch = isLiveWednesdays ? /^Chicago Live Wednesdays\s*[-–]\s*(.+)$/.exec(name) : null;
  const rawBand = bandMatch?.[1].trim();
  const band = rawBand && !UNKNOWN.test(rawBand) ? rawBand : undefined;

  // Chicago Live Wednesdays always runs a beginner drop-in at the door, same time as doors.
  const beginnerClass = isLiveWednesdays ? start : undefined;

  // Zinken's Rhythm Club is Chicago's balboa night, every edition (Thursdays,
  // "Saturday Edition"): the blurb welcomes all dances, but it's built for the
  // Stockholm balboa crowd. Everything else at Chicago is an all-styles social.
  const style = ZINKENS.test(name) ? 'balboa' : 'all';

  return [{
    id: `${VENUE_ID}-${date}`,
    name,
    ...(category ? { category } : {}),
    style,
    venueId: VENUE_ID,
    date,
    start,
    end,
    music,
    dj,
    band,
    beginnerClass,
    price: factValue($, 'Pris'),
    organizer: ORGANIZER,
    url: eventUrl,
    description: body.description,
    status: 'live',
  }];
}

/**
 * Extract `/evenemang/...` paths from the `#evenemang` listing (`[data-event-list]`).
 * Pure — no network. Ignores `[data-kalendarium]` (which mixes weekly studio courses)
 * and `/kursutbud` / `/danskurser` links. When `today` (YYYY-MM-DD) is given,
 * cards dated strictly before `today` are skipped to avoid fetching past pages.
 */
export function parseListing(html, { today } = {}) {
  const $ = cheerio.load(html);
  const paths = new Set();

  $('[data-event-list] a[data-card]').each((_, el) => {
    const $el = $(el);
    const href = ($el.attr('href') ?? '').trim();
    if (!href.startsWith('/evenemang/') || href.length <= '/evenemang/'.length) return;
    if (today) {
      const rawWhen = ($el.find('[data-when]').attr('data-when') ?? '').trim();
      const when = /^\d{4}-\d{2}-\d{2}$/.test(rawWhen)
        ? rawWhen
        : isoToStockholm($el.attr('data-start'))?.date;
      if (when && when < today) return;
    }
    paths.add(href);
  });

  return [...paths];
}

// A class/course/workshop page rather than a dance night.
const CLASS_CATEGORY = /^(?:workshop|kurs|klass)$/i;
const CLASS_TITLE =
  /(?<!\p{L})(?:class(?:es)?|course(?:s)?|workshop(?:s)?|taster|prova[- ]?på)(?!\p{L})|(?:kurs(?:er)?|klass(?:er)?)(?!\p{L})/iu;
const MULTI_WEEK = /(?<!\p{L})\d+[- ]?(?:weeks?(?!\p{L})|veck(?:a|or|ors))/iu;

function isClassEvent(e) {
  if (e.category) {
    if (CLASS_CATEGORY.test(e.category)) return true;
    if (/^danskväll$/i.test(e.category)) return false;
  }
  return CLASS_TITLE.test(e.name);
}

// How close a class has to end before the main event starts to count as its
// taster ("starting in immediate connection to the class"). A course that
// ends hours before the evening's dance is its own thing, not a taster.
const TASTER_GAP_MIN = 60;

const minutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Drop studio courses/classes and fold an immediate pre-event taster into the
 * main event on the same night. Pure.
 *
 * Chicago publishes workshops, multi-week courses, open-house drop-in classes,
 * and pre-event tasters under `#evenemang`. Standalone classes and non-taster
 * courses (or overlapping open houses) are excluded completely. When a single
 * main event is immediately preceded by one non-multi-week taster class
 * (gap <= 60 min), the taster is folded into the main event as `tasterClass`
 * with its earlier start, price, and blurb.
 *
 * When multiple main events share a date (e.g. an afternoon show and an
 * evening dance night), `Danskväll` is placed before `Konsert`/other so the
 * social dance wins `chicago-<date>`.
 */
export function mergeSameNight(events) {
  const byDate = new Map();
  for (const e of events) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }

  const out = [];
  for (const group of byDate.values()) {
    const classes = group.filter(isClassEvent);
    const mains = group.filter((e) => !isClassEvent(e));
    if (mains.length === 0) continue;

    mains.sort((a, b) => {
      const aDance = /^danskväll$/i.test(a.category ?? '') ? 0 : 1;
      const bDance = /^danskväll$/i.test(b.category ?? '') ? 0 : 1;
      return aDance - bDance;
    });

    if (mains.length === 1 && classes.length >= 1) {
      const [main] = mains;
      const tasters = classes.filter((c) => {
        if (MULTI_WEEK.test(c.name)) return false;
        const gap = minutes(main.start) - minutes(c.end);
        return gap >= 0 && gap <= TASTER_GAP_MIN;
      });
      if (tasters.length === 1) {
        const [taster] = tasters;
        const price = [main.price, taster.price && `taster class: ${taster.price}`]
          .filter(Boolean)
          .join('; ');
        const tasterBlurb = [taster.name, taster.description].filter(Boolean).join('\\n');
        const description = [main.description, tasterBlurb].filter(Boolean).join('\\n\\n');

        out.push({
          ...main,
          start: taster.start,
          tasterClass: taster.start,
          price,
          description,
        });
        continue;
      }
      out.push(main);
      continue;
    }

    out.push(...mains);
  }
  return out;
}

export async function scrape() {
  const listRes = await fetch(url, { redirect: 'follow' });
  if (!listRes.ok) throw new Error(`${label}: HTTP ${listRes.status}`);
  const listHtml = await listRes.text();

  const paths = parseListing(listHtml, { today: stockholmToday() });
  if (paths.length === 0) return [];

  const results = await Promise.all(paths.map(async (p) => {
    try {
      const res = await fetch(new URL(p, BASE).href, { redirect: 'follow' });
      if (!res.ok) return [];
      return parse(await res.text());
    } catch {
      return [];
    }
  }));

  return mergeSameNight(results.flat());
}
