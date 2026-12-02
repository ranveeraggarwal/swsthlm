'use client';

// Full-viewport canvas snowfall for winter mode (`data-theme="winter"`).
//
// Snowflakes drift down from the top of the viewport; those that hit the top
// edge of a `[data-snow-surface]` card settle on it and fade away over 5
// seconds (tracking the card as the user scrolls). Flakes that miss the cards
// keep falling until they exit the bottom of the viewport.
//
// Respects `prefers-reduced-motion: reduce` and pauses while the tab is hidden.

import { useEffect, useRef, useState } from 'react';
import {
  createFallingFlake,
  landedFlakeOpacity,
  stepSnowfall,
  type Snowflake,
  type SurfaceRect,
} from '@/lib/snowfall';
import { THEME_CHANGE_EVENT } from '@/lib/theme';

const SURFACE_SELECTOR = '[data-snow-surface]';
const MAX_DT_MS = 50;

function drawFlake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opacity: number,
  crystal: boolean,
  rotation: number,
  color: string,
) {
  if (opacity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);

  if (crystal) {
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.8, radius * 0.28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI) / 3;
      const dx = Math.cos(angle) * radius;
      const dy = Math.sin(angle) * radius;
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function Snowfall() {
  const [active, setActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const sync = () => {
      const isWinter = document.documentElement.getAttribute('data-theme') === 'winter';
      setActive(isWinter && !motionQuery.matches);
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    motionQuery.addEventListener('change', sync);

    return () => {
      observer.disconnect();
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      motionQuery.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const snowColor =
      getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || '#ece3d5';

    const maxFalling = () => Math.min(85, Math.max(30, Math.round(width / 18)));

    // Seed a light scatter near the top of the viewport so snow is visible
    // right away when switching to winter mode.
    let flakes: Snowflake<Element>[] = [];
    const initialCount = Math.min(18, Math.round(maxFalling() * 0.3));
    for (let i = 0; i < initialCount; i++) {
      flakes.push(createFallingFlake(width, Math.random() * Math.min(220, height * 0.25)));
    }

    let rafId = 0;
    let lastTime: number | null = null;
    let spawnCarry = 0;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);

      if (document.hidden) {
        lastTime = null;
        return;
      }

      if (lastTime === null) {
        lastTime = now;
        return;
      }

      const dtMs = Math.min(MAX_DT_MS, now - lastTime);
      lastTime = now;
      if (dtMs <= 0) return;

      // Spawn new snowflakes at a gentle steady rate scaled to viewport width.
      let fallingCount = 0;
      for (const f of flakes) {
        if (f.kind === 'falling') fallingCount++;
      }
      const targetFalling = maxFalling();
      const spawnPerSec = targetFalling / 6.5;
      spawnCarry += (spawnPerSec * dtMs) / 1000;
      while (spawnCarry >= 1 && fallingCount < targetFalling) {
        flakes.push(createFallingFlake(width));
        fallingCount++;
        spawnCarry -= 1;
      }
      if (fallingCount >= targetFalling) spawnCarry = 0;

      // Snapshot visible card surfaces for collision detection & scroll tracking.
      const nodes = document.querySelectorAll(SURFACE_SELECTOR);
      const surfaces: SurfaceRect<Element>[] = [];
      const rectMap = new Map<Element, DOMRect>();
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        rectMap.set(el, rect);
        surfaces.push({
          id: el,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
        });
      }

      flakes = stepSnowfall(flakes, surfaces, dtMs, height);

      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        if (flake.kind === 'falling') {
          drawFlake(
            ctx,
            flake.x,
            flake.y,
            flake.radius,
            flake.opacity,
            flake.crystal,
            flake.rotation,
            snowColor,
          );
        } else {
          const rect = rectMap.get(flake.surface);
          if (!rect) continue;
          const y = rect.top + flake.offsetY;
          if (y < -flake.radius * 2 || y > height + flake.radius * 2) continue;
          const opacity = landedFlakeOpacity(flake.opacity, flake.ageMs);
          drawFlake(
            ctx,
            rect.left + flake.offsetX,
            y,
            flake.radius,
            opacity,
            flake.crystal,
            flake.rotation,
            snowColor,
          );
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) lastTime = null;
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
