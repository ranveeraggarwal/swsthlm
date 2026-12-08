// Pure selection of cross-link events for a permalink page: other dates in the
// same series/run, and other upcoming events at the same venue.

import type { Now } from '@/lib/date/clock';
import type { SwingEvent } from './event';
import { isPastEvent } from './temporal';

export interface RelatedEvents {
  /** Other upcoming occurrences of the same series or multi-day run. */
  moreDates: SwingEvent[];
  /** Distinct upcoming events at the same venue (one per sourceId). */
  moreAtVenue: SwingEvent[];
}

const MAX_RELATED = 4;

/**
 * Pick upcoming cross-links for an event permalink page:
 * - Other upcoming dates in the same series / multi-day run.
 * - Distinct upcoming events at the same venue (earliest upcoming date per series/one-off).
 *
 * Ended and cancelled occurrences are excluded so links always point to active
 * upcoming events.
 */
export function findRelatedEvents(
  target: SwingEvent,
  events: SwingEvent[],
  now: Now,
  limit: number = MAX_RELATED,
): RelatedEvents {
  const upcoming = events.filter(
    (e) => e.id !== target.id && !e.cancelled && !isPastEvent(e, now),
  );

  const moreDates = upcoming
    .filter((e) => e.sourceId === target.sourceId)
    .slice(0, limit);

  const seenSources = new Set<string>([target.sourceId]);
  const moreAtVenue: SwingEvent[] = [];
  for (const e of upcoming) {
    if (e.venue !== target.venue) continue;
    if (seenSources.has(e.sourceId)) continue;
    seenSources.add(e.sourceId);
    moreAtVenue.push(e);
    if (moreAtVenue.length >= limit) break;
  }

  return { moreDates, moreAtVenue };
}
