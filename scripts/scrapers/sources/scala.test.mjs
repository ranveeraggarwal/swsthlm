import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, normalizePrice, isShowPage, relevance, scrape, url } from './scala.mjs';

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

// scrape() with fetch stubbed to answer `status` with `html`.
function stubFetch(status, html = '') {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 400, status, text: async () => html })));
}

describe('scala alert when the page disappears', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the show page', async () => {
    stubFetch(200, showHtml);
    expect((await scrape()).length).toBeGreaterThan(0);
    expect(fetch).toHaveBeenCalledWith(url, expect.anything());
  });

  it('fails loudly on a 404', async () => {
    stubFetch(404);
    await expect(scrape()).rejects.toThrow(/is gone \(404\).*update the url/);
  });

  it('fails loudly when the page is no longer Lönnkrogen', async () => {
    stubFetch(200, '<h1>Scala</h1>');
    await expect(scrape()).rejects.toThrow(/no longer a Lönnkrogen page/);
  });

  it('fails on other HTTP errors', async () => {
    stubFetch(503);
    await expect(scrape()).rejects.toThrow(/HTTP 503/);
  });
});
