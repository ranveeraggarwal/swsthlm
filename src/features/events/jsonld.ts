// Schema.org `DanceEvent` markup (issue #10). Feeds Google's event search and
// the AI crawlers — see docs/SEO.md.
//
// Times are emitted with an explicit Europe/Stockholm offset computed per date,
// so a summer event carries +02:00 and a winter one +01:00 rather than a single
// hardcoded guess.

import { addDays } from '@/lib/date/calendar';
import { SITE_URL } from '@/lib/site';
import { eventUrl, type SwingEvent } from './model/event';
import { eventSummary } from './model/labels';

const FREE_PRICE = /\b(free|gratis)\b|fri entr[ée]/i;

function stockholmOffset(date: string, time: string): string {
  const dt = new Date(`${date}T${time}:00`);
  const utc = new Date(dt.toLocaleString('en-US', { timeZone: 'UTC' }));
  const sthlm = new Date(dt.toLocaleString('en-US', { timeZone: 'Europe/Stockholm' }));
  const diffMinutes = (sthlm.getTime() - utc.getTime()) / 60000;
  const sign = diffMinutes >= 0 ? '+' : '-';
  const h = String(Math.floor(Math.abs(diffMinutes) / 60)).padStart(2, '0');
  const m = String(Math.abs(diffMinutes) % 60).padStart(2, '0');
  return `${sign}${h}:${m}`;
}

function toISO(date: string, time: string): string {
  return `${date}T${time}:00${stockholmOffset(date, time)}`;
}

function endDateTime(date: string, start: string, end: string): string {
  const overnight = end <= start;
  return overnight ? toISO(addDays(date, 1), end) : toISO(date, end);
}

export function eventToJsonLd(event: SwingEvent): Record<string, unknown> {
  const url = eventUrl(event);

  const jsonLd: Record<string, unknown> = {
    '@type': 'DanceEvent',
    name: event.title,
    description: event.body ? event.body.slice(0, 300) : eventSummary(event),
    startDate: toISO(event.date, event.start),
    endDate: endDateTime(event.date, event.start, event.end),
    eventStatus: event.cancelled
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url,
    image: `${url}/opengraph-image`,
    location: {
      '@type': 'Place',
      name: event.venue,
      address: {
        '@type': 'PostalAddress',
        streetAddress: event.address,
        addressLocality: 'Stockholm',
        addressCountry: 'SE',
      },
    },
  };

  if (event.organizer) {
    jsonLd.organizer = { '@type': 'Organization', name: event.organizer };
  }

  // An empty price means "unknown" (docs/DATA.md), never "free" — only a price
  // that says so marks the event free. Unknown gets no offer at all.
  if (event.price) {
    const numericMatch = event.price.match(/(\d+)/);
    const isFree = !numericMatch && FREE_PRICE.test(event.price);
    if (isFree) jsonLd.isAccessibleForFree = true;
    if (numericMatch || isFree) {
      jsonLd.offers = {
        '@type': 'Offer',
        url: event.ticket || url,
        availability: 'https://schema.org/InStock',
        price: numericMatch ? numericMatch[1] : 0,
        priceCurrency: 'SEK',
      };
    }
  }

  const performers: Record<string, unknown>[] = [];
  if (event.band) performers.push({ '@type': 'MusicGroup', name: event.band });
  if (event.dj) performers.push({ '@type': 'Person', name: event.dj });
  if (performers.length > 0) {
    jsonLd.performer = performers.length === 1 ? performers[0] : performers;
  }

  return jsonLd;
}

const organizationJsonLd: Record<string, unknown> = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'Stockholm Swing',
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512x512.png`,
};

// Site-level entity for the homepage graph. Gives search engines and AI
// crawlers a machine-readable statement of what the site is, alongside the
// individual DanceEvent nodes.
const websiteJsonLd: Record<string, unknown> = {
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'Stockholm Swing',
  alternateName: 'Stockholm Swing Dance Calendar',
  url: SITE_URL,
  description:
    'A free, community-maintained calendar of every swing dance event in Stockholm, Sweden — Lindy Hop, Balboa, Shag, and Blues socials, live-music dances, workshops, and jams.',
  inLanguage: 'en',
  publisher: { '@id': `${SITE_URL}/#organization` },
};

export function eventsJsonLd(events: SwingEvent[]): string {
  const items = events.map(eventToJsonLd);

  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [organizationJsonLd, websiteJsonLd, ...items],
  });
}

export function singleEventJsonLd(event: SwingEvent): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    ...eventToJsonLd(event),
  });
}

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export function breadcrumbJsonLd(items: ReadonlyArray<BreadcrumbItem>): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  });
}
