import { describe, expect, it } from 'vitest';
import {
  FADE_OUT_MS,
  LANDED_LIFETIME_MS,
  landedFlakeOpacity,
  stepSnowfall,
  type FallingFlake,
  type SurfaceRect,
} from './snowfall';

function makeFlake(overrides: Partial<FallingFlake> = {}): FallingFlake {
  return {
    kind: 'falling',
    x: 150,
    y: 95,
    radius: 2,
    speedY: 100,
    swayAmp: 0,
    swayFreq: 0,
    swayPhase: 0,
    opacity: 0.8,
    crystal: false,
    rotation: 0,
    spinSpeed: 0,
    ...overrides,
  };
}

const CARD: SurfaceRect<string> = {
  id: 'card-1',
  left: 100,
  right: 300,
  top: 100,
  bottom: 300,
};

describe('stepSnowfall', () => {
  it('lands a falling snowflake on a card top edge and tracks offset from card left', () => {
    const flake = makeFlake({ x: 160, y: 95, speedY: 100 });
    const next = stepSnowfall([flake], [CARD], 100, 800);

    expect(next).toHaveLength(1);
    expect(next[0].kind).toBe('landed');
    if (next[0].kind === 'landed') {
      expect(next[0].surface).toBe('card-1');
      expect(next[0].offsetX).toBe(60);
      expect(next[0].ageMs).toBe(0);
    }
  });

  it('removes a landed snowflake after 5 seconds', () => {
    const landed = stepSnowfall([makeFlake()], [CARD], 100, 800);
    expect(landed).toHaveLength(1);

    const stillThere = stepSnowfall(landed, [CARD], LANDED_LIFETIME_MS - 1, 800);
    expect(stillThere).toHaveLength(1);

    const gone = stepSnowfall(stillThere, [CARD], 1, 800);
    expect(gone).toHaveLength(0);
  });

  it('lets snowflakes that miss cards keep falling and disappear past the viewport', () => {
    const missed = makeFlake({ x: 50, y: 95, speedY: 100 });

    const midAir = stepSnowfall([missed], [CARD], 100, 800);
    expect(midAir).toHaveLength(1);
    expect(midAir[0].kind).toBe('falling');
    if (midAir[0].kind === 'falling') {
      expect(midAir[0].y).toBe(105);
    }

    const nearBottom = makeFlake({ x: 50, y: 799, radius: 2, speedY: 100 });
    const exited = stepSnowfall([nearBottom], [CARD], 100, 800);
    expect(exited).toHaveLength(0);
  });

  it('does not catch snowflakes on cards whose top edge is scrolled above the viewport', () => {
    const scrolledCard: SurfaceRect<string> = {
      id: 'card-above',
      left: 100,
      right: 300,
      top: -50,
      bottom: 200,
    };
    const flake = makeFlake({ x: 150, y: 0, speedY: 100 });
    const next = stepSnowfall([flake], [scrolledCard], 100, 800);

    expect(next).toHaveLength(1);
    expect(next[0].kind).toBe('falling');
  });

  it('removes landed snowflakes when their card unmounts', () => {
    const landed = stepSnowfall([makeFlake()], [CARD], 100, 800);
    expect(landed).toHaveLength(1);

    const afterUnmount = stepSnowfall(landed, [], 16, 800);
    expect(afterUnmount).toHaveLength(0);
  });
});

describe('landedFlakeOpacity', () => {
  it('stays at full base opacity before the fade window and reaches 0 at 5 seconds', () => {
    expect(landedFlakeOpacity(0.8, 0)).toBeCloseTo(0.8);
    expect(landedFlakeOpacity(0.8, LANDED_LIFETIME_MS - FADE_OUT_MS)).toBeCloseTo(0.8);
    expect(landedFlakeOpacity(0.8, LANDED_LIFETIME_MS - FADE_OUT_MS / 2)).toBeCloseTo(0.4);
    expect(landedFlakeOpacity(0.8, LANDED_LIFETIME_MS)).toBe(0);
  });
});
