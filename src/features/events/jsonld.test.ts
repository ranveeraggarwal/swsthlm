import { describe, expect, it } from 'vitest';
import { breadcrumbJsonLd, eventToJsonLd } from './jsonld';
import type { SwingEvent } from './model/event';

const baseEvent = (overrides: Partial<SwingEvent> = {}): SwingEvent => ({
  id: 'norrport-2026-10-15',
  title: 'Tommy Löbel Swing Band',
  cancelled: false,
  date: '2026-10-15',
  start: '19:00',
  end: '22:00',
  venue: 'Norrport',
  address: 'Roslagsgatan 38',
  neighborhood: 'Vasastan',
  style: 'all',
  music: 'live',
  organizer: 'Norrport',
  ticket: 'https://example.com',
  body: '',
  sourceType: 'oneoff',
  sourceId: 'norrport-2026-10-15',
  ...overrides,
});

describe('eventToJsonLd price', () => {
  it('does not mark an unknown (empty) price as free', () => {
    const ld = eventToJsonLd(baseEvent({ price: undefined }));
    expect(ld.isAccessibleForFree).toBeUndefined();
    expect(ld.offers).toBeUndefined();
  });

  it('marks an explicitly free price as free', () => {
    const ld = eventToJsonLd(baseEvent({ price: 'Free (no booking needed)' }));
    expect(ld.isAccessibleForFree).toBe(true);
    expect(ld.offers).toMatchObject({ price: 0, priceCurrency: 'SEK' });
  });

  it('emits the first number of a priced event', () => {
    const ld = eventToJsonLd(baseEvent({ price: '100/80 kr' }));
    expect(ld.isAccessibleForFree).toBeUndefined();
    expect(ld.offers).toMatchObject({ price: '100', priceCurrency: 'SEK' });
  });

  it('emits no offer for a non-numeric price that is not free', () => {
    const ld = eventToJsonLd(baseEvent({ price: 'By donation' }));
    expect(ld.isAccessibleForFree).toBeUndefined();
    expect(ld.offers).toBeUndefined();
  });
});

describe('eventToJsonLd rich result fields', () => {
  it('includes the event opengraph image URL', () => {
    const ld = eventToJsonLd(baseEvent());
    expect(ld.image).toBe(
      'https://stockholmswing.com/event/norrport-2026-10-15/2026-10-15/opengraph-image',
    );
  });

  it('uses body when present and falls back to structured summary when empty', () => {
    const withBody = eventToJsonLd(baseEvent({ body: 'Live jazz all evening.' }));
    expect(withBody.description).toBe('Live jazz all evening.');

    const withoutBody = eventToJsonLd(
      baseEvent({ body: '', band: 'Tommy Löbel Swing Band', beginnerClass: '19:00' }),
    );
    expect(withoutBody.description).toBe(
      'Social – all styles with live music by Tommy Löbel Swing Band at Norrport (Vasastan), Stockholm. Beginner class 19:00.',
    );
  });

  it('advances overnight end dates to the following calendar day', () => {
    const ld = eventToJsonLd(baseEvent({ date: '2026-10-31', start: '20:00', end: '01:00' }));
    expect(ld.startDate).toMatch(/^2026-10-31T20:00:00/);
    expect(ld.endDate).toMatch(/^2026-11-01T01:00:00/);
  });
});

describe('breadcrumbJsonLd', () => {
  it('emits a numbered schema.org BreadcrumbList', () => {
    const parsed = JSON.parse(
      breadcrumbJsonLd([
        { name: 'Stockholm Swing', url: 'https://stockholmswing.com' },
        { name: 'About', url: 'https://stockholmswing.com/about' },
      ]),
    );
    expect(parsed['@type']).toBe('BreadcrumbList');
    expect(parsed.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Stockholm Swing', item: 'https://stockholmswing.com' },
      { '@type': 'ListItem', position: 2, name: 'About', item: 'https://stockholmswing.com/about' },
    ]);
  });
});
