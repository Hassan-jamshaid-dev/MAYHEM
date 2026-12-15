import type { Vec2 } from '../types';

/** Approximate circumradius of the stone octagon arena. */
export const KOTH_ARENA_RADIUS = 268;
/** Central raised hill scoring zone. */
export const KOTH_HILL_RADIUS = 58;
export const KOTH_PLAYER_RADIUS = 16;

/** Light momentum movement. */
export const KOTH_ACCEL = 920;
export const KOTH_FRICTION = 4.2;
export const KOTH_MAX_SPEED = 255;

/** Space dash / bump. */
export const KOTH_DASH_SPEED = 520;
export const KOTH_DASH_COOLDOWN_SEC = 1.15;
export const KOTH_DASH_DURATION_SEC = 0.16;
/** ~1.75× prior 700 — extreme bumps that clear the hill. */
export const KOTH_KNOCKBACK = 1225;
export const KOTH_BUMP_RADIUS = KOTH_PLAYER_RADIUS * 2.05;

/** Continuous score while standing on the hill (points / sec). */
export const KOTH_SCORE_PER_SEC = 2.2;

/** Fall off → brief respawn at a corner pad. */
export const KOTH_RESPAWN_DELAY_SEC = 1.35;
export const KOTH_FALL_MARGIN = KOTH_PLAYER_RADIUS * 0.35;

/** Corner spawn pads (NE, NW, SW, SE-ish), matching the mockup. */
export function kothSpawnPositions(count: number): Vec2[] {
  const pads: Vec2[] = [
    { x: 168, y: -168 },
    { x: -168, y: -168 },
    { x: -168, y: 168 },
    { x: 168, y: 168 },
  ];
  const out: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ ...pads[i % pads.length] });
  }
  return out;
}

/** Regular octagon: outside if beyond flat-to-flat distance. */
export function isOutsideKothArena(x: number, y: number, margin = KOTH_FALL_MARGIN): boolean {
  const r = KOTH_ARENA_RADIUS - margin;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  // Octagon flat-to-flat ≈ 2 * r * cos(π/8); use inscribed check
  const s = r * Math.cos(Math.PI / 8);
  if (ax > s || ay > s) return true;
  // Corner cuts: |x| + |y| > s * (1 + √2) * cos-ish → use diagonal bound
  const diag = s * (1 + Math.SQRT1_2) * 1.05;
  return ax + ay > diag;
}

export function isOnHill(x: number, y: number): boolean {
  return Math.hypot(x, y) <= KOTH_HILL_RADIUS;
}
