import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, normalizePrice, isShowPage, relevance, scrape, stateProposal, readVersion, showUrl } from './scala.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (f) => readFileSync(path.join(here, '../fixtures', f), 'utf-8');
const showHtml = fixture('scala-lonnkrogen.html');

// The fixture was saved on 2026-11-30.
const REF = { year: 2026, month: 11 };
const SHOW_URL = 'https://www.scalateatern.se/forestallning/lonnkrogen-5/';
const events = parse(showHtml, REF, SHOW_URL);

describe('scala show-page check', () => {
  it('recognises the Lönnkrogen page', () => {
    expect(isShowPage(showHtml)).toBe(true);
  });

  it('rejects a page for another show', () => {
    expect(isShowPage('<h1>GRANDI</h1>')).toBe(false);
  });
});

describe('scala parser', () => {
  it('extracts only the show dates, not the "Närmast på Scala" widget', () => {
    expect(events.map((e) => e.date)).toEqual(['2026-12-05', '2026-12-18']);
  });

  it('maps a card to a full candidate', () => {
    expect(events[0]).toEqual({
      id: 'lonnkrogen-2026-12-05',
      name: 'Lönnkrogen',
      style: 'all',
      venueId: 'scala',
      date: '2026-12-05',
      start: '21:00',
      end: '01:00',
      music: 'live',
      band: 'Lönnkrogen',
      organizer: 'Lönnkrogen',
      price: '100/75 kr (student)',
      url: SHOW_URL,
      description: '',
      status: 'live',
    });
  });

  it('rolls an early-year date seen in December into next year', () => {
    const html = `<div id="datum-biljetter"></div><div class="post-list"><div class="post-list--item">
      <div class="date"><span class="day">16</span><span class="month">jan</span></div>
      <div class="meta"><span>21:00</span></div><div class="title"><span>LÖNNKROGEN</span></div>
    </div></div>`;
    expect(parse(html, { year: 2026, month: 12 })[0].date).toBe('2027-01-16');
  });

  it('keeps a stale December card seen in January in the past year', () => {
    const html = `<div id="datum-biljetter"></div><div class="post-list"><div class="post-list--item">
      <div class="date"><span class="day">18</span><span class="month">dec</span></div>
      <div class="meta"><span>21:00</span></div><div class="title"><span>LÖNNKROGEN</span></div>
    </div></div>`;
    expect(parse(html, { year: 2027, month: 1 })[0].date).toBe('2026-12-18');
  });

  it('skips cards for other shows', () => {
    const html = `<div id="datum-biljetter"></div><div class="post-list"><div class="post-list--item">
      <div class="date"><span class="day">05</span><span class="month">dec</span></div>
      <div class="meta"><span>19:00</span></div><div class="title"><span>GRANDI</span></div>
    </div></div>`;
    expect(parse(html, REF)).toEqual([]);
  });

  it('matches the hand-entered price format', () => {
    expect(normalizePrice('100kr / 75kr (student)')).toBe('100/75 kr (student)');
    expect(normalizePrice('120 kr')).toBe('120 kr');
  });

  it('leaves price empty when the page has none', () => {
    const html = `<div id="datum-biljetter"></div><div class="post-list"><div class="post-list--item">
      <div class="date"><span class="day">05</span><span class="month">dec</span></div>
      <div class="meta"><span>21:00</span></div><div class="title"><span>LÖNNKROGEN</span></div>
    </div></div>`;
    expect(parse(html, REF)[0].price).toBe('');
  });

  it('declares all relevance (scoped to the swing night)', () => {
    expect(relevance).toBe('all');
  });
});

// scrape() with fetch stubbed: `pages` maps a version number to the HTML it
// serves; any other URL answers 404.
function stubPages(pages) {
  vi.stubGlobal('fetch', vi.fn(async (u) => {
    const n = Object.keys(pages).find((k) => u === showUrl(Number(k)));
    return n === undefined
      ? { ok: false, status: 404, text: async () => '' }
      : { ok: true, status: 200, text: async () => pages[n] };
  }));
}

const card = (day, month) => `<div class="post-list--item">
  <div class="date"><span class="day">${day}</span><span class="month">${month}</span></div>
  <div class="meta"><span>21:00</span></div><div class="title"><span>LÖNNKROGEN</span></div></div>`;
const page = (...cards) => `<h1>LÖNNKROGEN</h1><div id="datum-biljetter"></div><div class="post-list">${cards.join('')}</div>`;

describe('scala version check', () => {
  afterEach(() => vi.unstubAllGlobals());
  const N = readVersion();

  it('reads only the current page while the next one is 404', async () => {
    stubPages({ [N]: page(card('05', 'dec')) });
    const got = await scrape();
    expect(got.map((e) => e.url)).toEqual([showUrl(N)]);
    expect(stateProposal()).toBeNull();
  });

  it('proposes moving to N+1 when that page appears, and reads its dates', async () => {
    stubPages({ [N]: page(card('05', 'dec')), [N + 1]: page(card('05', 'dec'), card('16', 'jan')) });
    const got = await scrape();
    expect(got.map((e) => e.url)).toEqual([showUrl(N + 1), showUrl(N + 1)]);
    const p = stateProposal();
    expect(p.path).toBe('scripts/scrapers/state/scala.json');
    expect(JSON.parse(p.content)).toEqual({ version: N + 1 });
    expect(p.note).toContain(`lonnkrogen-${N + 2}`);
  });

  it('ignores an N+1 that is some other show', async () => {
    stubPages({ [N]: page(card('05', 'dec')), [N + 1]: '<h1>GRANDI</h1>' });
    await scrape();
    expect(stateProposal()).toBeNull();
  });

  it('still proposes the move when the current page is gone', async () => {
    stubPages({ [N + 1]: page(card('16', 'jan')) });
    const got = await scrape();
    expect(got).toHaveLength(1);
    expect(JSON.parse(stateProposal().content).version).toBe(N + 1);
  });

  it('ignores a failing N+1 probe while N works', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u) => (u === showUrl(N)
      ? { ok: true, status: 200, text: async () => page(card('05', 'dec')) }
      : { ok: false, status: 403, text: async () => '' })));
    const got = await scrape();
    expect(got).toHaveLength(1);
    expect(stateProposal()).toBeNull();
  });

  it('fails loudly when N redirects to a non-Lönnkrogen page and N+1 is 404', async () => {
    stubPages({ [N]: '<h1>Scala</h1>' });
    await expect(scrape()).rejects.toThrow(/no longer a Lönnkrogen page/);
  });

  it('fails loudly when neither page exists', async () => {
    stubPages({});
    await expect(scrape()).rejects.toThrow(/no longer a Lönnkrogen page/);
  });
});
