import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseListing, relevance } from './scala.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (f) => readFileSync(path.join(here, '../fixtures', f), 'utf-8');
const showHtml = fixture('scala-lonnkrogen.html');
const listingHtml = fixture('scala-forestallningar.html');

// The fixture was saved on 2026-11-30.
const REF = { year: 2026, month: 11 };
const SHOW_URL = 'https://www.scalateatern.se/forestallning/lonnkrogen-5/';
const events = parse(showHtml, REF, SHOW_URL);

describe('scala listing', () => {
  it('discovers the Lönnkrogen show page and nothing else', () => {
    expect(parseListing(listingHtml)).toEqual([SHOW_URL]);
  });

  it('finds a re-created show page under a new slug', () => {
    const html = '<a href="/forestallning/lonnkrogen-6/">x</a><a href="/forestallning/grandi/">y</a>';
    expect(parseListing(html)).toEqual(['https://www.scalateatern.se/forestallning/lonnkrogen-6/']);
  });
});

describe('scala parser', () => {
  it('extracts only the show dates, not the "Närmast på Scala" widget', () => {
    expect(events.map((e) => e.date)).toEqual(['2026-12-05', '2026-12-18']);
  });

  it('maps a card to a full candidate', () => {
    expect(events[0]).toEqual({
      id: 'scala-2026-12-05',
      name: 'Lönnkrogen',
      style: 'all',
      venueId: 'scala',
      date: '2026-12-05',
      start: '21:00',
      end: '01:00',
      music: 'live',
      band: 'Lönnkrogen',
      organizer: 'Lönnkrogen',
      price: '100 kr / 75 kr (student)',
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

  it('skips cards for other shows', () => {
    const html = `<div id="datum-biljetter"></div><div class="post-list"><div class="post-list--item">
      <div class="date"><span class="day">05</span><span class="month">dec</span></div>
      <div class="meta"><span>19:00</span></div><div class="title"><span>GRANDI</span></div>
    </div></div>`;
    expect(parse(html, REF)).toEqual([]);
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
