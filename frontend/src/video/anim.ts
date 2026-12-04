/** Small animation helpers shared by all scenes (timing values come from video.config.ts). */
import { interpolate, type EasingFunction } from 'remotion';
import { DUR, EASE } from './video.config';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Animate a value between two frames with easing (clamped outside the range). */
export function tween(frame: number, start: number, end: number, from: number, to: number, easing: EasingFunction = EASE.inOut): number {
  return interpolate(frame, [start, end], [from, to], { ...clamp, easing });
}

/** 0 -> 1 progress from `delay` over `duration` frames. */
export const progress = (frame: number, delay: number, duration: number = DUR.base, easing: EasingFunction = EASE.inOut) =>
  tween(frame, delay, delay + duration, 0, 1, easing);

/** Fade + rise entrance. Returns style props. */
export function enter(frame: number, delay: number, distance = 30, duration: number = DUR.slow) {
  const p = progress(frame, delay, duration, EASE.out);
  return { opacity: p, transform: `translateY(${(1 - p) * distance}px)` };
}

/** Scale + fade "pop" entrance. Returns style props. */
export function pop(frame: number, delay: number, duration: number = DUR.base) {
  const p = progress(frame, delay, duration, EASE.pop);
  return { opacity: Math.min(1, p * 1.5), transform: `scale(${0.5 + 0.5 * p})` };
}

/** Opacity that fades in at `start` and out at `end`. */
export function fadeWindow(frame: number, start: number, end: number, fade: number = DUR.base): number {
  return Math.min(progress(frame, start, fade), 1 - progress(frame, end - fade, fade));
}

/** Gentle floating offset (px) - sine wave, different per `seed`. */
export const float = (frame: number, seed: number, amplitude = 8, speed = 0.035) => Math.sin(frame * speed + seed * 1.7) * amplitude;
