// Pure snowfall simulation for winter mode.
//
// Snowflakes fall from the top of the viewport with a gentle horizontal sway.
// If a flake crosses the top edge of a visible card surface, it lands on that
// card and melts away over 5 seconds (`LANDED_LIFETIME_MS`). If it misses all
// cards, it keeps falling until it leaves the bottom of the viewport.

export const LANDED_LIFETIME_MS = 5000;
export const FADE_OUT_MS = 1500;

export interface SurfaceRect<T = Element> {
  id: T;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface FallingFlake {
  kind: 'falling';
  x: number;
  y: number;
  radius: number;
  /** Vertical fall speed in px/s. */
  speedY: number;
  /** Horizontal sinusoidal drift amplitude in px/s. */
  swayAmp: number;
  /** Horizontal drift angular frequency in rad/s. */
  swayFreq: number;
  swayPhase: number;
  opacity: number;
  /** Larger flakes render as 6-pointed crystals; smaller ones as soft dots. */
  crystal: boolean;
  rotation: number;
  spinSpeed: number;
}

export interface LandedFlake<T = Element> {
  kind: 'landed';
  surface: T;
  /** Offset from `surface.left` in px so the flake tracks the card on scroll. */
  offsetX: number;
  /** Slight vertical settle into the card's top border in px. */
  offsetY: number;
  radius: number;
  opacity: number;
  crystal: boolean;
  rotation: number;
  /** Milliseconds elapsed since landing; removed at `LANDED_LIFETIME_MS`. */
  ageMs: number;
}

export type Snowflake<T = Element> = FallingFlake | LandedFlake<T>;

export function createFallingFlake(
  viewportWidth: number,
  initialY?: number,
  random: () => number = Math.random,
): FallingFlake {
  const radius = 1.6 + random() * 2.6;
  const crystal = radius >= 3.1;
  return {
    kind: 'falling',
    x: random() * viewportWidth,
    y: initialY ?? -radius * 2,
    radius,
    speedY: 36 + random() * 48,
    swayAmp: 8 + random() * 16,
    swayFreq: 0.45 + random() * 0.75,
    swayPhase: random() * Math.PI * 2,
    opacity: 0.45 + random() * 0.45,
    crystal,
    rotation: random() * Math.PI * 2,
    spinSpeed: (random() < 0.5 ? -1 : 1) * (0.25 + random() * 0.6),
  };
}

/**
 * Effective opacity of a landed snowflake: stays crisp for the first 3.5s,
 * then fades smoothly to 0 by 5.0s (`LANDED_LIFETIME_MS`).
 */
export function landedFlakeOpacity(baseOpacity: number, ageMs: number): number {
  if (ageMs >= LANDED_LIFETIME_MS) return 0;
  const fadeStart = LANDED_LIFETIME_MS - FADE_OUT_MS;
  if (ageMs <= fadeStart) return baseOpacity;
  const progress = (ageMs - fadeStart) / FADE_OUT_MS;
  return baseOpacity * (1 - progress);
}

/**
 * Advance all snowflakes by `dtMs` milliseconds against the current visible
 * card surfaces.
 */
export function stepSnowfall<T>(
  flakes: readonly Snowflake<T>[],
  surfaces: readonly SurfaceRect<T>[],
  dtMs: number,
  viewportHeight: number,
  maxLanded = 200,
): Snowflake<T>[] {
  const dtSec = dtMs / 1000;

  // Build a fast lookup for live surfaces and a top-sorted list of visible top
  // edges so a flake crossing multiple stacked cards hits the uppermost first.
  const activeSurfaces = new Set<T>();
  const catchable: SurfaceRect<T>[] = [];
  for (const s of surfaces) {
    activeSurfaces.add(s.id);
    if (s.top >= 0 && s.top <= viewportHeight && s.right > s.left) {
      catchable.push(s);
    }
  }
  catchable.sort((a, b) => a.top - b.top);

  const next: Snowflake<T>[] = [];
  let landedCount = 0;

  // First pass: age existing landed flakes so we know how many remain.
  for (const flake of flakes) {
    if (flake.kind !== 'landed') continue;
    const ageMs = flake.ageMs + dtMs;
    if (ageMs >= LANDED_LIFETIME_MS) continue;
    if (!activeSurfaces.has(flake.surface)) continue;
    next.push({ ...flake, ageMs });
    landedCount++;
  }

  // Second pass: advance falling flakes and check card top-edge collisions.
  for (const flake of flakes) {
    if (flake.kind !== 'falling') continue;

    const prevY = flake.y;
    const swayPhase = flake.swayPhase + flake.swayFreq * dtSec;
    const nextX = flake.x + Math.sin(swayPhase) * flake.swayAmp * dtSec;
    const nextY = prevY + flake.speedY * dtSec;
    const rotation = flake.rotation + flake.spinSpeed * dtSec;

    let hit: SurfaceRect<T> | null = null;
    for (const s of catchable) {
      if (
        prevY <= s.top &&
        nextY >= s.top &&
        nextX >= s.left + flake.radius &&
        nextX <= s.right - flake.radius
      ) {
        hit = s;
        break;
      }
    }

    if (hit) {
      if (landedCount < maxLanded) {
        next.push({
          kind: 'landed',
          surface: hit.id,
          offsetX: nextX - hit.left,
          offsetY: Math.min(2, flake.radius * 0.4),
          radius: flake.radius,
          opacity: flake.opacity,
          crystal: flake.crystal,
          rotation,
          ageMs: 0,
        });
        landedCount++;
      }
      continue;
    }

    // Missed every card: keep falling until out of the viewport.
    if (nextY - flake.radius > viewportHeight) continue;

    next.push({
      ...flake,
      x: nextX,
      y: nextY,
      swayPhase,
      rotation,
    });
  }

  return next;
}
