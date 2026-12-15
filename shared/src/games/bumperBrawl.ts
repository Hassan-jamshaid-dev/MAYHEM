import type { Vec2 } from '../types';

/** ~0.83× prior 210 — tighter oily arena; spawns/elim scale with radius. */
export const BUMPER_ARENA_RADIUS = 175;
/** Larger Matter hitbox / body for meatier collisions. */
export const BUMPER_PLAYER_RADIUS = 28;

/**
 * Matter.js engine substep (seconds). Velocities handed to Matter are
 * displacement-per-substep (= worldUnits/sec * this). Keep ≤ 1/60.
 */
export const BUMPER_MATTER_DT = 1 / 60;

/**
 * Matter air friction per base-delta substep — extremely low for oily ice coasting.
 * (~8% speed loss per second at 3 substeps / 20Hz tick)
 */
export const BUMPER_FRICTION = 0.0014;

/** Forward thrust in world units / sec² — builds gradually. */
export const BUMPER_ACCEL = 140;
/** Weaker reverse so backing up doesn't yeet you off. */
export const BUMPER_REVERSE_ACCEL = 68;
/** Soft brake multiplier per sim tick (20Hz) while holding action. */
export const BUMPER_BRAKE = 0.975;
/** Turn rate (rad/s). Moderate so momentum carries through corners. */
export const BUMPER_STEER_RATE = 2.45;
/** Cap in world units / sec — ~1.4s to cross arena diameter at full send. */
export const BUMPER_MAX_SPEED = 195;
/** Reverse speed cap (world units / sec). */
export const BUMPER_REVERSE_MAX = 95;
/** Near-max restitution — collisions fling hard on the oily floor. */
export const BUMPER_BOUNCE = 0.99;
/** Extra hit punch on top of restitution (~1.75× prior 2.4). */
export const BUMPER_KNOCKBACK = 4.2;
/**
 * Fraction of lateral velocity kept while steering.
 * Higher = oilier drift / ice-rink slide.
 */
export const BUMPER_TURN_SLIP = 0.93;
/** Tiny continuous drag (units/sec²) — barely bleeds speed while coasting. */
export const BUMPER_COAST_DRAG = 4;

/** Spawn well inside the rim so opening throttle can’t KO you. */
export function bumperSpawnPositions(count: number): Vec2[] {
  const positions: Vec2[] = [];
  const radius = BUMPER_ARENA_RADIUS * 0.38;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    positions.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    });
  }
  return positions;
}

/**
 * Fall off only once the car center clears the platform rim
 * (was too aggressive: eliminated while still mostly on-stage).
 */
export function isOutsideArena(x: number, y: number, margin = 6): boolean {
  return Math.hypot(x, y) > BUMPER_ARENA_RADIUS + margin;
}
