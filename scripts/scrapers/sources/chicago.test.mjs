import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseListing, relevance, mergeSameNight, scrape, url } from './chicago.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, '../fixtures/chicago.html'), 'utf-8');
const listingHtml = readFileSync(path.join(here, '../fixtures/chicago-listing.html'), 'utf-8');
const events = parse(html);

const withTitle = (title, source = html) => source
  .replace(/<h1[^>]*>.*?<\/h1>/s, `<h1>${title}</h1>`);

const withBlurb = (title, paragraphs, source = html) => withTitle(title, source)
  .replace(
    /<div class="desc"[^>]*>.*?<\/div>/s,
    `<div class="desc">${paragraphs.map((p) => `<p>${p}</p>`).join('')}</div>`,
  );

describe('chicago parser', () => {
  it('parses the event page into one candidate', () => {
    expect(events).toHaveLength(1);
  });

  it('extracts the core fields from Chicago Elevdans', () => {
    expect(events[0]).toMatchObject({
      id: 'chicago-2026-12-12',
      name: 'Chicago Elevdans',
      category: 'Danskväll',
      venueId: 'chicago',
      date: '2026-12-12',
      start: '20:00',
      end: '23:00',
      style: 'all',
      // The blurb says "Elevdanserna är DJ-kvällar" — a DJ night despite a
      // title that doesn't mention a DJ.
      music: 'dj',
      organizer: 'Chicago Swing Dance Studio',
      status: 'live',
    });
  });

  it('extracts the price from the facts panel', () => {
    expect(events[0].price).toBe('150 kr (100 kr för rabatterade) OBS! inget förköp');
  });

  it('leaves price empty when the page has no Pris row', () => {
    const noPrice = html.replace('>Pris<', '>Avgift<');
    expect(parse(noPrice)[0]?.price).toBe('');
  });

  it('extracts the description from the .desc body', () => {
    expect(events[0].description).toMatch(/^I slutet av varje kursomgång/);
    expect(events[0].description).toMatch(/Varmt välkomna alla!$/);
  });

  it('drops the repeated title line and the studio sign-off', () => {
    expect(events[0].description).not.toMatch(/chicago elevdans/i);
    expect(events[0].description).not.toMatch(/swing dance studio/i);
  });

  it('keeps paragraph and line breaks as literal \\n escapes, never real newlines', () => {
    expect(events[0].description).toMatch(/socialdansgolvet ännu\.\\n\\nVarmt välkomna alla!$/);
    expect(events[0].description).not.toMatch(/[\r\n]/);

    const withBr = html.replace('Varmt välkomna alla!<br/>', 'Varmt välkomna alla!<br/>Ta med vänner!<br/>');
    expect(parse(withBr)[0].description).toMatch(/Varmt välkomna alla!\\nTa med vänner!$/);
  });

  it('keeps dates out of the description (DATA.md hygiene)', () => {
    expect(events[0].description).not.toMatch(/\d{1,2}\/\d{1,2}/);
    const withDate = withBlurb('Chicago Elevdans', ['Nästa danskväll Lördag 13/6 2026 blir extra festlig.']);
    expect(parse(withDate)[0].description).toBe('Nästa danskväll blir extra festlig.');
  });

  it('strips invisible filler characters from the description', () => {
    expect(events[0].description).not.toMatch(/[\u200b\u200c\u200d\u2060\ufeff\u00a0]/);
    const dirty = withBlurb('Chicago Elevdans', ['Kvällen\u200b bjuder\u00a0på\ufeff sväng.']);
    expect(parse(dirty)[0].description).toBe('Kvällen bjuder på sväng.');
    expect(parse(dirty)[0].description).not.toMatch(/[\u200b\u200c\u200d\u2060\ufeff\u00a0]/);
  });

  it('sets the canonical event URL', () => {
    expect(events[0].url).toBe('https://chicago75.se/evenemang/chicago-elevdans-5');
  });

  it('extracts category with or without the "Har varit · " prefix', () => {
    expect(parse(html.replace('Har varit · Danskväll · lördag 12 december 2026', 'Konsert · lör 19 dec'))[0]?.category).toBe('Konsert');
    expect(parse(html.replace('Har varit · Danskväll · lördag 12 december 2026', 'Har varit · Workshop · söndag 4 oktober 2026'))[0]?.category).toBe('Workshop');
    expect(parse(html.replace('Har varit · Danskväll · lördag 12 december 2026', 'Workshop · ons 6 jan'))[0]?.category).toBe('Workshop');
  });

  it('converts JSON-LD UTC timestamps to Stockholm local time across DST and midnight', () => {
    const summer = html
      .replace('2026-12-12T19:00:00.000Z', '2026-08-26T16:00:00.000Z')
      .replace('2026-12-12T22:00:00.000Z', '2026-08-26T22:00:00.000Z');
    expect(parse(summer)[0]).toMatchObject({ date: '2026-08-26', start: '18:00', end: '00:00' });

    const winterMidnight = html
      .replace('2026-12-12T19:00:00.000Z', '2026-11-28T20:00:00.000Z')
      .replace('2026-12-12T22:00:00.000Z', '2026-11-28T23:00:00.000Z');
    expect(parse(winterMidnight)[0]).toMatchObject({ date: '2026-11-28', start: '21:00', end: '00:00' });
  });

  it('falls back to the facts panel (Datum / Tid) when Event JSON-LD is absent', () => {
    const noEventLd = html.replace(
      /<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"Event".*?<\/script>/s,
      '',
    );
    expect(parse(noEventLd)[0]).toMatchObject({
      id: 'chicago-2026-12-12',
      date: '2026-12-12',
      start: '20:00',
      end: '23:00',
    });

    const midnightFallback = noEventLd.replace('20:00–23:00', '20:00–24:00');
    expect(parse(midnightFallback)[0]).toMatchObject({
      date: '2026-12-12',
      start: '20:00',
      end: '00:00',
    });

    expect(parse(noEventLd.replace('20:00–23:00', '25:00–26:00'))).toEqual([]);
    expect(parse(noEventLd.replaceAll('lördag 12 december 2026', 'lördag 31 februari 2026'))).toEqual([]);
  });

  it('declares all relevance (swing-dedicated venue)', () => {
    expect(relevance).toBe('all');
  });

  it('detects DJ nights from the title', () => {
    const djEvents = parse(withTitle('Chicago Swing Wednesdays - DJs The Hot Shots'));
    expect(djEvents[0]?.music).toBe('dj');
  });

  it('extracts DJ name from "DJs [Name]" title', () => {
    const djEvents = parse(withTitle('Chicago Swing Wednesdays - DJs The Hot Shots'));
    expect(djEvents[0]?.dj).toBe('The Hot Shots');
  });

  it('detects DJ night without a named DJ ("DJ-kväll")', () => {
    const djEvents = parse(withTitle('Onsdag DJ-kväll'));
    expect(djEvents[0]?.music).toBe('dj');
    expect(djEvents[0]?.dj).toBeFalsy();
  });

  describe('DJ nights whose title does not say DJ', () => {
    // Zinken's Rhythm Club (Thursdays): the title has no "DJ", the blurb does.
    const intro = 'Zinken’s Rhythm Club. An almost weekly social dance evening with up-tempo DJ music for fast dancing.';
    const outro = 'We think this will be a good complement to our Live Music dance evenings on Wednesdays and Saturdays.';

    it('reads "DJ music" in the blurb as a DJ night, not the live default', () => {
      const [e] = parse(withBlurb("Zinken's Rhythm Club", [intro, outro]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBeFalsy();
    });

    it('reads the DJ from a "DJ: Name" line and takes it out of the prose', () => {
      const [e] = parse(withBlurb("Zinken's Rhythm Club", [intro, 'DJ: Andreas Ohlsson', outro]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBe('Andreas Ohlsson');
      expect(e.description).not.toMatch(/Andreas|DJ:/);
      expect(e.description).toBe(`${intro}\\n\\n${outro}`);
    });

    it('treats "DJ: TBA" as an unknown DJ: still a DJ night, no name, line dropped', () => {
      const [e] = parse(withBlurb("Zinken's Rhythm Club - Saturday Edition", [intro, 'DJ: TBA', outro]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBeFalsy();
      expect(e.description).not.toMatch(/TBA|DJ:/);
    });

    it('reads "music from DJs" in the blurb as a DJ night', () => {
      const [e] = parse(withBlurb('After "The Snowball" Rhythm Club Hang Out', [
        "We'll have music from DJs suitable for Balboa or any up-tempo swing dance.",
      ]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBeFalsy();
    });

    it('reads "dancing to the house DJ" in the blurb as a DJ night', () => {
      const [e] = parse(withBlurb('THE BLUE ROOM – BLUES NITE', [
        '21:00 – 00:00 - The Blue Room Blues Nite, blues social dancing to the house DJ',
      ]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBeFalsy();
    });

    it('reads a DJ named mid-prose ("favorite DJs - Name.") and takes the name out', () => {
      const [e] = parse(withBlurb('The Swing Dance After Party!', [
        "Come and dance. This night we'll have swing music, tempos suitable for Lindy Hop, from one of our favorite DJs - Salta Katten.",
        'Most Welcome!',
      ]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBe('Salta Katten');
      expect(e.description).toBe(
        "Come and dance. This night we'll have swing music, tempos suitable for Lindy Hop, from one of our favorite DJs.\\n\\nMost Welcome!",
      );
    });

    it('stays live when DJs are only mentioned alongside live music or in the breaks', () => {
      for (const blurb of [
        'Live music by Hornsgatan Ramblers, and music from DJs in the breaks.',
        'Hornsgatan Ramblers spelar tre set. In the breaks we have music from DJs.',
        'Musik av Tommy Löbels storband och DJ i pausen.',
        'Hornsgatan Ramblers spelar. I pauserna spelas musik från DJs.',
        'Socialdans till livemusik varje onsdag, och emellanåt till stans vassaste DJs.',
        'Allt som oftast till levande musik men emellanåt till stans vassaste DJs.',
      ]) {
        const [e] = parse(withBlurb('Chicago Julavslutning', [blurb]));
        expect(e.music).toBe('live');
        expect(e.dj).toBeFalsy();
      }
    });

    it('does not mistake Swedish words ending in "band" (like samband) for a live band', () => {
      const [e] = parse(withBlurb('Rhythm Club Hang Out', [
        'I samband med The Snowball bjuder vi på musik från DJs hela kvällen.',
      ]));
      expect(e.music).toBe('dj');
      expect(e.dj).toBeFalsy();
    });

    it("files every Zinken's Rhythm Club edition as balboa", () => {
      for (const title of ["Zinken's Rhythm Club", 'Zinken’s Rhythm Club - Saturday Edition']) {
        const [e] = parse(withBlurb(title, [intro, outro]));
        expect(e.style).toBe('balboa');
      }
    });

    it('lets a Live title win over a blurb that mentions DJs', () => {
      const [e] = parse(withBlurb('Chicago Live Saturdays - TBA', [intro, 'DJ: Andreas Ohlsson']));
      expect(e.music).toBe('live');
    });

    it('stays live when neither the title nor the blurb mentions a DJ', () => {
      const [e] = parse(withBlurb('Chicago Swing Jam', ['Bandet spelar tre set. Det blir fest helt enkelt.']));
      expect(e.music).toBe('live');
      expect(e.dj).toBeFalsy();
    });
  });

  it('extracts the band from a "Chicago Live Wednesdays - [Band]" title', () => {
    const liveEvents = parse(withTitle("Chicago Live Wednesdays - Hällgren's Lucky Quartet"));
    expect(liveEvents[0]?.music).toBe('live');
    expect(liveEvents[0]?.band).toBe("Hällgren's Lucky Quartet");
  });

  it('leaves band unset for "Chicago Live Wednesdays - TBA" and titles without the pattern', () => {
    expect(events[0]?.band).toBeFalsy();
    const tbaEvents = parse(withTitle('Chicago Live Wednesdays - TBA'));
    expect(tbaEvents[0]?.music).toBe('live');
    expect(tbaEvents[0]?.band).toBeFalsy();
    expect(tbaEvents[0]?.beginnerClass).toBe(tbaEvents[0]?.start);
  });

  it('sets the beginner drop-in class for Chicago Live Wednesdays, at doors time', () => {
    const liveEvents = parse(withTitle("Chicago Live Wednesdays - Hällgren's Lucky Quartet"));
    expect(liveEvents[0]?.beginnerClass).toBe(liveEvents[0]?.start);
  });

  it('leaves beginnerClass unset for nights that are not Chicago Live Wednesdays', () => {
    expect(events[0]?.beginnerClass).toBeFalsy();
  });

  it('returns [] when neither JSON-LD endDate nor Tid provides a time range', () => {
    const noTime = html
      .replace(/"endDate":"[^"]+",?/, '')
      .replace('20:00–23:00', '20:00');
    expect(parse(noTime)).toHaveLength(0);
  });
});

describe('chicago listing parser', () => {
  it('extracts only /evenemang/ paths from [data-event-list], ignoring Kalendarium courses and /kursutbud', () => {
    const paths = parseListing(listingHtml);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((p) => p.startsWith('/evenemang/'))).toBe(true);
    expect(paths.some((p) => p.includes('kursutbud') || p.includes('danskurser'))).toBe(false);
    expect(paths).toContain('/evenemang/chicago-elevdans-5');
    expect(paths).toContain('/evenemang/chicagos-julavslutning---hornsgatan-ramblers');
  });

  it('filters out past events when today is provided, keeping only upcoming events', () => {
    const upcoming = parseListing(listingHtml, { today: '2026-12-18' });
    expect(upcoming).toEqual([
      '/evenemang/the-hot-shots---show-pa-chicago',
      '/evenemang/the-hot-shots---show-pa-chicago-18-30',
      '/evenemang/chicagos-julavslutning---hornsgatan-ramblers',
      '/evenemang/öppet-hus-gratis-drop-in-prova-på-kurser',
      '/evenemang/chicago-live-wednesdays-midnight-swing-society-copy',
    ]);
  });

  it('ignores bare /evenemang/ links and falls back to data-start when data-when is non-ISO', () => {
    const synthetic = `
      <div data-event-list>
        <a href="/evenemang/" data-card data-start="2099-01-06T18:00:00.000Z">
          <span data-when="2099-01-06"></span>
        </a>
        <a href="/evenemang/non-iso-when" data-card data-start="2099-01-07T18:00:00.000Z">
          <span data-when="7/1"></span>
        </a>
      </div>
    `;
    expect(parseListing(synthetic, { today: '2026-12-18' })).toEqual(['/evenemang/non-iso-when']);
  });
});

describe('mergeSameNight', () => {
  const base = { style: 'all', venueId: 'chicago', date: '2026-10-04', music: 'live', organizer: 'Chicago Swing Dance Studio', status: 'live' };
  const jam = {
    ...base,
    id: 'chicago-2026-10-04',
    name: 'Chicago "Swing" Jam Session #22',
    category: 'Konsert',
    start: '19:00',
    end: '22:00',
    price: 'fri entré - men swisha dricks till husbandet!',
    url: 'https://chicago75.se/evenemang/chicago-swing-jam-session-22',
    description: 'A jam session at Chicago!',
  };
  const taster = {
    ...base,
    id: 'chicago-2026-10-04',
    name: 'Lindy Hop Musicality Class with Live Music',
    category: 'Workshop',
    start: '18:00',
    end: '19:00',
    price: '200kr (140 kr för rabatterade)',
    url: 'https://chicago75.se/evenemang/lindy-hop-musicality-class-with-live-music',
    description: 'Explore how musicians think when they play.',
  };

  it('folds the taster into the jam instead of letting one replace the other', () => {
    for (const order of [[jam, taster], [taster, jam]]) {
      const merged = mergeSameNight(order);
      expect(merged).toHaveLength(1);
      expect(merged[0]).toMatchObject({
        id: 'chicago-2026-10-04',
        name: jam.name,
        url: jam.url,
        start: '18:00',
        end: '22:00',
        tasterClass: '18:00',
      });
    }
  });

  it('keeps both prices, the main event first', () => {
    expect(mergeSameNight([jam, taster])[0].price).toBe(
      'fri entré - men swisha dricks till husbandet!; taster class: 200kr (140 kr för rabatterade)',
    );
  });

  it('appends the taster blurb under its own title after the main description', () => {
    expect(mergeSameNight([taster, jam])[0].description).toBe(
      'A jam session at Chicago!\\n\\nLindy Hop Musicality Class with Live Music\\nExplore how musicians think when they play.',
    );
  });

  it('drops standalone classes, courses, and workshops', () => {
    const course = {
      ...base,
      id: 'chicago-2026-09-05',
      date: '2026-09-05',
      name: '8 week blues dancing course with Nikoleta and Nick',
      category: 'Workshop',
      start: '11:00',
      end: '12:00',
    };
    const workshopNoKeyword = {
      ...base,
      id: 'chicago-2026-03-01',
      date: '2026-03-01',
      name: 'Lindy Hop Akrobatik med Elice och Nils',
      category: 'Workshop',
      start: '13:00',
      end: '16:00',
    };
    const standaloneTaster = {
      ...taster,
      id: 'chicago-2026-10-05',
      date: '2026-10-05',
    };
    expect(mergeSameNight([course, workshopNoKeyword, standaloneTaster])).toEqual([]);
  });

  it('drops non-taster and overlapping classes on the same night as a main event without folding', () => {
    const course = { ...taster, name: 'Balboa kurs', start: '17:15', end: '18:15' };
    const zinken = { ...jam, name: "Zinken's Rhythm Club", category: 'Danskväll', start: '20:30', end: '22:30' };
    const zinkenOut = mergeSameNight([course, zinken]);
    expect(zinkenOut).toEqual([zinken]);
    expect(zinkenOut[0].tasterClass).toBeUndefined();

    const oppetHus = {
      ...base,
      id: 'chicago-2027-01-06',
      date: '2027-01-06',
      name: 'ÖPPET HUS - Gratis drop-in prova-på-kurser',
      category: 'Workshop',
      start: '18:00',
      end: '20:00',
    };
    const clw = {
      ...base,
      id: 'chicago-2027-01-06',
      date: '2027-01-06',
      name: 'Chicago Live Wednesdays - TBA',
      category: 'Danskväll',
      start: '19:00',
      end: '23:00',
      beginnerClass: '19:00',
    };
    expect(mergeSameNight([oppetHus, clw])).toEqual([clw]);
  });

  it('never folds a multi-week course even if its end time is close to a main event', () => {
    for (const title of [
      '8 week blues dancing course with Nikoleta and Nick',
      '8-veckorskurs i Balboa',
      '6 veckors kurs',
    ]) {
      const multiWeek = {
        ...taster,
        name: title,
        category: 'Workshop',
        start: '19:00',
        end: '20:00',
      };
      const bluesNite = { ...jam, name: 'THE BLUE ROOM – BLUES NITE', category: 'Danskväll', start: '20:00', end: '00:00' };
      expect(mergeSameNight([multiWeek, bluesNite])).toEqual([bluesNite]);
    }
  });

  it('drops uncategorized Swedish compound/Unicode class titles while keeping non-class words', () => {
    const classTitles = [
      'Prova på Lindy Hop',
      'Gratis prova-på!',
      'Buggkurs med Tobias och Lena',
      'AW på Chicago - Temakurs - Swing Out Basics',
    ].map((name, i) => ({
      ...base,
      id: `chicago-2026-10-0${i + 1}`,
      date: `2026-10-0${i + 1}`,
      name,
      start: '17:00',
      end: '18:00',
    }));
    expect(mergeSameNight(classTitles)).toEqual([]);

    const nonClasses = [
      { ...base, id: 'chicago-2026-10-08', date: '2026-10-08', name: 'Classic Swing Night', start: '20:00', end: '23:00' },
      { ...base, id: 'chicago-2026-10-09', date: '2026-10-09', name: 'Klassisk jazz', start: '20:00', end: '23:00' },
    ];
    expect(mergeSameNight(nonClasses)).toEqual(nonClasses);
  });

  it('keeps a Danskväll even when its title mentions prova-på-kurs', () => {
    const danskvall = {
      ...jam,
      name: 'CHICAGO Swing Wednesdays - samt öppet hus - gratis lindy hop prova-på-kurs',
      category: 'Danskväll',
    };
    expect(mergeSameNight([danskvall])).toEqual([danskvall]);
  });

  it('sorts Danskväll before Konsert on the same date so social dances win chicago-<date>', () => {
    const show1 = {
      ...base,
      id: 'chicago-2026-12-19',
      date: '2026-12-19',
      name: 'The Hot Shots - show på Chicago (15.00)',
      category: 'Konsert',
      start: '15:00',
      end: '16:00',
    };
    const show2 = {
      ...base,
      id: 'chicago-2026-12-19',
      date: '2026-12-19',
      name: 'The Hot Shots - show på Chicago (18.30)',
      category: 'Konsert',
      start: '18:30',
      end: '19:30',
    };
    const jul = {
      ...base,
      id: 'chicago-2026-12-19',
      date: '2026-12-19',
      name: 'CHICAGOS JULAVSLUTNING - Hornsgatan Ramblers',
      category: 'Danskväll',
      start: '21:00',
      end: '00:00',
    };
    expect(mergeSameNight([show1, show2, jul]).map((e) => e.name)).toEqual([
      jul.name,
      show1.name,
      show2.name,
    ]);
  });

  it('leaves non-class events on different nights alone', () => {
    const other = { ...jam, id: 'chicago-2026-10-05', date: '2026-10-05', name: "Zinken's Rhythm Club" };
    expect(mergeSameNight([jam, other])).toEqual([jam, other]);
  });
});

describe('chicago scrape()', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('throws on a non-OK listing HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, text: async () => '' })));
    await expect(scrape()).rejects.toThrow(/HTTP 503/);
  });

  it('fetches only upcoming events, encodes non-ASCII slugs, drops workshops, and skips 404 pages', async () => {
    const listing = `
      <div data-kalendarium>
        <li data-row="k-1"><a href="/kursutbud?tag=Prova">Lindy Hop – Nybörjare</a></li>
        <li data-row="e-1"><a href="/evenemang/kalendarium-only">Kalendarium Only</a></li>
      </div>
      <div data-event-list>
        <a href="/evenemang/past-dance" data-card data-start="2020-01-01T18:00:00.000Z">
          <span data-when="2020-01-01"></span>
        </a>
        <a href="/evenemang/öppet-hus-gratis-drop-in-prova-på-kurser" data-card data-start="2099-01-06T17:00:00.000Z">
          <span data-when="2099-01-06"></span>
        </a>
        <a href="/evenemang/missing-page" data-card data-start="2099-01-06T19:00:00.000Z">
          <span data-when="2099-01-06"></span>
        </a>
        <a href="/evenemang/future-wednesday" data-card data-start="2099-01-07T18:00:00.000Z">
          <span data-when="2099-01-07"></span>
        </a>
      </div>
    `;

    const workshopPage = html
      .replace('Har varit · Danskväll · lördag 12 december 2026', 'Workshop · tis 6 jan')
      .replace(/<h1[^>]*>.*?<\/h1>/s, '<h1>ÖPPET HUS - Gratis drop-in prova-på-kurser</h1>')
      .replace('https://chicago75.se/evenemang/chicago-elevdans-5', 'https://chicago75.se/evenemang/%C3%B6ppet-hus-gratis-drop-in-prova-p%C3%A5-kurser')
      .replace('2026-12-12T19:00:00.000Z', '2099-01-06T17:00:00.000Z')
      .replace('2026-12-12T22:00:00.000Z', '2099-01-06T19:00:00.000Z');

    const dancePage = withBlurb(
      'Chicago Live Wednesdays - Swing Band',
      ['Socialdans till livemusik.'],
      html
        .replace('Har varit · Danskväll · lördag 12 december 2026', 'Danskväll · ons 7 jan')
        .replace('https://chicago75.se/evenemang/chicago-elevdans-5', 'https://chicago75.se/evenemang/future-wednesday')
        .replace('2026-12-12T19:00:00.000Z', '2099-01-07T18:00:00.000Z')
        .replace('2026-12-12T22:00:00.000Z', '2099-01-07T22:00:00.000Z'),
    );

    const encodedWorkshopUrl = 'https://chicago75.se/evenemang/%C3%B6ppet-hus-gratis-drop-in-prova-p%C3%A5-kurser';
    const pages = new Map([
      [url, { status: 200, body: listing }],
      [encodedWorkshopUrl, { status: 200, body: workshopPage }],
      ['https://chicago75.se/evenemang/missing-page', { status: 404, body: '' }],
      ['https://chicago75.se/evenemang/future-wednesday', { status: 200, body: dancePage }],
    ]);

    const fetchedUrls = [];
    vi.stubGlobal('fetch', vi.fn(async (reqUrl) => {
      fetchedUrls.push(reqUrl);
      const entry = pages.get(reqUrl);
      if (!entry) return { ok: false, status: 404, text: async () => '' };
      return { ok: entry.status < 400, status: entry.status, text: async () => entry.body };
    }));

    const out = await scrape();
    expect(fetchedUrls).toEqual([
      url,
      encodedWorkshopUrl,
      'https://chicago75.se/evenemang/missing-page',
      'https://chicago75.se/evenemang/future-wednesday',
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: 'chicago-2099-01-07',
      name: 'Chicago Live Wednesdays - Swing Band',
      band: 'Swing Band',
      date: '2099-01-07',
      start: '19:00',
      end: '23:00',
      beginnerClass: '19:00',
      url: 'https://chicago75.se/evenemang/future-wednesday',
    });
  });
});
