'use client';

// The permalink page's body.
//
// Split out of `app/event/[id]/[date]/page.tsx` so the route keeps
// `generateStaticParams`, `generateMetadata` and the JSON-LD script — all
// server-only — while the visible chrome reads the locale. Same split as
// `HomeHero` and `AboutContent`.
//
// Without this the page was half-translated: its chips, facts and badges came
// from the bundle (they're client components), while the back link, the date
// line and the source button stayed English because the route rendered them
// on the server.

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { stockholmNow, type Now } from '@/lib/date/clock';
import { formatEventDate, formatEventDateShort } from '@/lib/date/format';
import { ReportCorrectionButton } from '@/features/corrections/ReportCorrectionButton';
import { AddToCalendarButton } from './AddToCalendarButton';
import { DanceabilityMeter } from './DanceabilityMeter';
import { BeginnerChip, StyleChip, TasterClassChip } from './EventChips';
import { EventFacts } from './EventFacts';
import { ShareButton } from './ShareButton';
import { eventPath, type SwingEvent } from '../model/event';
import { isPastEvent } from '../model/temporal';

const CLOCK_TICK_MS = 60_000;

interface EventPermalinkProps {
  event: SwingEvent;
  moreDates?: SwingEvent[];
  moreAtVenue?: SwingEvent[];
  initialNow: Now;
}

export function EventPermalink({
  event,
  moreDates = [],
  moreAtVenue = [],
  initialNow,
}: EventPermalinkProps) {
  const { locale, bundle } = useLocale();
  const [now, setNow] = useState<Now>(initialNow);

  useEffect(() => {
    const tick = () => setNow(stockholmNow());
    tick();
    const id = setInterval(tick, CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const ended = isPastEvent(event, now);
  const upcomingDates = moreDates.filter((item) => !isPastEvent(item, now));
  const upcomingAtVenue = moreAtVenue.filter((item) => !isPastEvent(item, now));

  return (
    <>
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)] hover:text-[var(--primary)] transition-colors mb-6 font-sans"
      >
        <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
        {bundle.permalink.backToAll}
      </Link>

      {ended && (
        <div className="mb-4 rounded border border-[var(--outline-variant)] bg-[var(--surface-container)] px-4 py-3 font-sans text-sm text-[var(--on-surface-variant)] flex flex-wrap items-center justify-between gap-2">
          <span>{bundle.permalink.endedNotice}</span>
          <Link href="/" className="font-bold text-[var(--primary)] hover:underline">
            {bundle.permalink.browseUpcoming}
          </Link>
        </div>
      )}

      <article
        data-snow-surface=""
        className="border-2 border-[var(--border-ink)] bg-[var(--surface-container-low)] rounded overflow-hidden"
      >
        <div className="p-6 space-y-5">
          <p className="font-sans text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
            {formatEventDate(event.date, locale)}
          </p>

          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[var(--on-surface)] leading-snug break-words">
            {event.title}
          </h1>

          <p className="font-sans font-bold text-lg tabular-nums tracking-tight text-[var(--on-surface)]">
            {event.start} – {event.end}
          </p>

          <EventFacts event={event} />

          <DanceabilityMeter
            danceability={event.danceability}
            muted={event.cancelled}
            className="max-w-sm rounded border border-[var(--surface-container-highest)] bg-[var(--surface-container)] px-4 py-3"
          />

          <div className="flex flex-wrap items-center gap-2 font-sans">
            <StyleChip style={event.style} layout="permalink" />
            <BeginnerChip beginnerClass={event.beginnerClass} />
            <TasterClassChip tasterClass={event.tasterClass} />
          </div>

          {event.body && (
            <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed whitespace-pre-line">
              {event.body}
            </p>
          )}

          {event.ticket && (
            <a
              href={event.ticket}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-[var(--border-ink)] bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-container)] font-bold uppercase tracking-wider text-xs lift-btn-primary"
            >
              <Ticket aria-hidden="true" className="w-4 h-4" />
              {bundle.card.source}
              <span className="sr-only">{bundle.card.opensInNewTab}</span>
            </a>
          )}
        </div>
      </article>

      <div className="flex items-center gap-2 mt-4">
        <AddToCalendarButton event={event} />
        <ShareButton event={event} />
        <ReportCorrectionButton event={event} />
      </div>

      {(upcomingDates.length > 0 || upcomingAtVenue.length > 0) && (
        <aside className="mt-10 pt-8 border-t border-[var(--surface-container-highest)] space-y-8 font-sans">
          {upcomingDates.length > 0 && (
            <section>
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--on-surface-variant)] mb-3">
                <CalendarDays aria-hidden="true" className="w-3.5 h-3.5 text-[var(--primary)]" />
                {bundle.permalink.moreDatesHeading}
              </h2>
              <ul className="divide-y divide-[var(--surface-container-highest)] border border-[var(--surface-container-highest)] rounded bg-[var(--surface-container-low)]">
                {upcomingDates.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={eventPath(item)}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-[var(--surface-container)] transition-colors"
                    >
                      <span className="font-semibold text-[var(--on-surface)]">
                        {formatEventDate(item.date, locale)}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[var(--on-surface-variant)]">
                        {item.start}–{item.end}
                        {item.band ? ` · ${item.band}` : item.dj ? ` · ${item.dj}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {upcomingAtVenue.length > 0 && (
            <section>
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--on-surface-variant)] mb-3">
                <MapPin aria-hidden="true" className="w-3.5 h-3.5 text-[var(--primary)]" />
                {bundle.permalink.moreAtVenueHeading.replace('{venue}', event.venue)}
              </h2>
              <ul className="divide-y divide-[var(--surface-container-highest)] border border-[var(--surface-container-highest)] rounded bg-[var(--surface-container-low)]">
                {upcomingAtVenue.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={eventPath(item)}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-[var(--surface-container)] transition-colors"
                    >
                      <span className="font-semibold text-[var(--on-surface)]">
                        {item.title}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[var(--on-surface-variant)]">
                        {formatEventDateShort(item.date, locale)} · {item.start}–{item.end}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      )}
    </>
  );
}
