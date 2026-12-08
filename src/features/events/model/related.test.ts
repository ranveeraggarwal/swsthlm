import { describe, expect, it } from 'vitest';
import type { SwingEvent } from './event';
import { findRelatedEvents } from './related';

const makeEvent = (overrides: Partial<SwingEvent> = {}): SwingEvent => ({
  id: 'chicago-weds:2026-12-09',
  sourceId: 'chicago-weds',
  sourceType: 'series',
  title: 'Chicago Live Wednesdays',
  date: '2026-12-09',
  start: '19:00',
  end: '23:00',
  cancelled: false,
  venue: 'Chicago Swing Dance Studio',
  address: 'Hornsgatan 75',
  neighborhood: 'Söder',
  style: 'all',
  music: 'live',
  organizer: 'Chicago Swing Dance Studio',
  body: '',
  ...overrides,
});

const now = { date: '2026-12-07', time: '12:00' };

describe('findRelatedEvents', () => {
  it('returns other upcoming dates of the same series, excluding the target and past/cancelled dates', () => {
    const target = makeEvent({ id: 'chicago-weds:2026-12-09', date: '2026-12-09' });
    const events = [
      makeEvent({ id: 'chicago-weds:2026-12-02', date: '2026-12-02' }), // past
      target,
      makeEvent({ id: 'chicago-weds:2026-12-16', date: '2026-12-16' }),
      makeEvent({ id: 'chicago-weds:2026-12-23', date: '2026-12-23', cancelled: true }),
      makeEvent({ id: 'chicago-weds:2026-12-30', date: '2026-12-30' }),
    ];

    const { moreDates, moreAtVenue } = findRelatedEvents(target, events, now);
    expect(moreDates.map((e) => e.date)).toEqual(['2026-12-16', '2026-12-30']);
    expect(moreAtVenue).toEqual([]);
  });

  it('deduplicates same-venue events by sourceId so one weekly series does not crowd out others', () => {
    const target = makeEvent({ id: 'chicago-weds:2026-12-09', date: '2026-12-09' });
    const events = [
      target,
      makeEvent({
        id: 'zinkens:2026-12-10',
        sourceId: 'zinkens',
        title: "Zinken's Rhythm Club",
        date: '2026-12-10',
      }),
      makeEvent({
        id: 'zinkens:2026-12-17',
        sourceId: 'zinkens',
        title: "Zinken's Rhythm Club",
        date: '2026-12-17',
      }),
      makeEvent({
        id: 'saturday-social:2026-12-12',
        sourceId: 'saturday-social',
        sourceType: 'oneoff',
        title: 'Saturday Social',
        date: '2026-12-12',
      }),
      makeEvent({
        id: 'other-venue:2026-12-11',
        sourceId: 'other-venue',
        sourceType: 'oneoff',
        title: 'Norrport Swing',
        venue: 'Norrport',
        date: '2026-12-11',
      }),
    ];

    const { moreAtVenue } = findRelatedEvents(target, events, now);
    expect(moreAtVenue.map((e) => e.id)).toEqual([
      'zinkens:2026-12-10',
      'saturday-social:2026-12-12',
    ]);
  });

  it('respects the limit parameter', () => {
    const target = makeEvent({ id: 'chicago-weds:2026-12-09', date: '2026-12-09' });
    const events = [
      target,
      makeEvent({ id: 'chicago-weds:2026-12-16', date: '2026-12-16' }),
      makeEvent({ id: 'chicago-weds:2026-12-23', date: '2026-12-23' }),
      makeEvent({ id: 'chicago-weds:2026-12-30', date: '2026-12-30' }),
    ];

    const { moreDates } = findRelatedEvents(target, events, now, 2);
    expect(moreDates).toHaveLength(2);
  });
});
