import { describe, it, expect } from 'vitest';
import { classifyCandidates } from './scrape.mjs';

const empty = () => ({ fields: [], rows: [] });

const candidate = (overrides = {}) => ({
  id: 'arstaliden-2027-07-09',
  name: 'Lindyhop i Årsta',
  style: 'lindy-hop',
  venueId: 'arstaliden',
  date: '2027-07-09',
  start: '18:00',
  end: '22:00',
  music: 'live',
  band: 'Fumblers',
  organizer: 'Årstaliden',
  url: 'https://example.com/arsta',
  description: '',
  status: 'live',
  ...overrides,
});

describe('classifyCandidates same-run dedup', () => {
  it('keeps the first source when two sources propose a new one-off for the same venue and date', () => {
    const res = classifyCandidates([
      candidate({ id: 'arstaliden-2027-07-09', organizer: 'Årstaliden' }),
      candidate({ id: 'fumblers-2027-07-09', organizer: 'Fumblers', url: 'https://example.com/fumblers' }),
    ], { oneoffs: empty(), series: empty(), exceptions: empty() });

    expect(res.added.map((r) => r.id)).toEqual(['arstaliden-2027-07-09']);
    expect(res.skipped).toBe(1);
    expect(res.collisionNotes).toEqual([]);
  });

  it('keeps the first source when two sources propose an exception for the same series occurrence', () => {
    const series = {
      fields: [],
      rows: [{
        id: 'weekly-friday',
        venue_id: 'arstaliden',
        weekday: 'friday',
        valid_from: '2027-01-01',
        valid_to: '',
        status: 'live',
        music: 'dj',
        dj: '',
        band: '',
        start: '18:00',
        end: '22:00',
      }],
    };

    const res = classifyCandidates([
      candidate({ id: 'arstaliden-2027-07-09', start: '19:00', end: '23:00', band: 'Venue Band' }),
      candidate({ id: 'fumblers-2027-07-09', start: '18:30', end: '22:00', band: 'Fumblers' }),
    ], { oneoffs: empty(), series, exceptions: empty() });

    expect(res.added).toEqual([]);
    expect(res.addedExceptions).toHaveLength(1);
    expect(res.addedExceptions[0].row).toMatchObject({
      series_id: 'weekly-friday',
      date: '2027-07-09',
      start: '19:00',
      end: '23:00',
      band: 'Venue Band',
    });
    expect(res.skipped).toBe(1);
  });

  it('keeps the first candidate and records a collision note on duplicate ids', () => {
    const res = classifyCandidates([
      candidate({ id: 'fumblers-2027-07-09', name: 'Early Set' }),
      candidate({ id: 'fumblers-2027-07-09', name: 'Late Set', venueId: 'parken-soder' }),
    ], { oneoffs: empty(), series: empty(), exceptions: empty() });

    expect(res.added.map((r) => r.name)).toEqual(['Early Set']);
    expect(res.collisionNotes).toHaveLength(1);
    expect(res.collisionNotes[0]).toMatch(/fumblers-2027-07-09/);
  });
});
