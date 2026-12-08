// Statically-generated event permalink: `/event/[series-or-oneoff-id]/[YYYY-MM-DD]`.
//
// IDs are immutable per docs/DATA.md, so these URLs are safe to share and to
// index. The path mirrors the occurrenceId format (`${sourceId}:${date}`) split
// across two segments, avoiding a colon in the URL.
//
// Only paths from `generateStaticParams` exist — `dynamicParams = false` means an
// unknown id 404s instead of trying to render.

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { stockholmNow } from '@/lib/date/clock';
import { formatEventDate } from '@/lib/date/format';
import { SITE_URL } from '@/lib/site';
import { EventPermalink } from '@/features/events/components/EventPermalink';
import { breadcrumbJsonLd, singleEventJsonLd } from '@/features/events/jsonld';
import { getEvents, getPermalinkEvents } from '@/features/events/loader';
import { eventUrl, type SwingEvent } from '@/features/events/model/event';
import { eventSummary } from '@/features/events/model/labels';
import { findRelatedEvents } from '@/features/events/model/related';
import { isPastEvent } from '@/features/events/model/temporal';

export const dynamicParams = false;

/** The route's two segments identify one occurrence; find the one they name. */
async function findEvent(id: string, date: string): Promise<SwingEvent | undefined> {
  const events = await getPermalinkEvents();
  return events.find((event) => event.sourceId === id && event.date === date);
}

export async function generateStaticParams() {
  const events = await getPermalinkEvents();
  return events.map((event) => ({ id: event.sourceId, date: event.date }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; date: string }>;
}): Promise<Metadata> {
  const { id, date } = await params;
  const event = await findEvent(id, date);
  if (!event) return {};

  const ogTitle = `${event.title} — ${formatEventDate(event.date)} at ${event.venue}`;
  const title = `${ogTitle} | Stockholm Swing`;
  const summary = event.body ? event.body.slice(0, 140) : eventSummary(event);
  const description = [`${event.start}–${event.end}`, event.price ?? null, summary]
    .filter(Boolean)
    .join(' · ');
  const ended = isPastEvent(event, stockholmNow());

  return {
    title,
    description,
    alternates: { canonical: `/event/${id}/${date}` },
    ...(ended ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: ogTitle,
      description,
      url: `/event/${id}/${date}`,
      siteName: 'Stockholm Swing',
      locale: 'en',
      type: 'website',
    },
  };
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string; date: string }>;
}) {
  const { id, date } = await params;
  const event = await findEvent(id, date);
  if (!event) notFound();

  const now = stockholmNow();
  const upcomingEvents = await getEvents();
  const { moreDates, moreAtVenue } = findRelatedEvents(event, upcomingEvents, now);
  const breadcrumb = breadcrumbJsonLd([
    { name: 'Stockholm Swing', url: SITE_URL },
    { name: event.title, url: eventUrl(event) },
  ]);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: singleEventJsonLd(event) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumb }}
      />
      <EventPermalink
        event={event}
        moreDates={moreDates}
        moreAtVenue={moreAtVenue}
        initialNow={now}
      />
    </div>
  );
}
