import type { Vec2 } from '../types';

export const BUMPER_ARENA_RADIUS = 280;
export const BUMPER_PLAYER_RADIUS = 22;
/** Low air drag — cars stay slippery between inputs. */
export const BUMPER_FRICTION = 0.0045;
export const BUMPER_ACCEL = 380;
export const BUMPER_REVERSE_ACCEL = 260;
export const BUMPER_BRAKE = 0.88;
export const BUMPER_STEER_RATE = 3.4;
export const BUMPER_MAX_SPEED = 390;
export const BUMPER_BOUNCE = 0.92;
export const BUMPER_KNOCKBACK = 1.22;
/** Lateral grip loss while turning at speed (slippery turns). */
export const BUMPER_TURN_SLIP = 0.72;

export function bumperSpawnPositions(count: number): Vec2[] {
  const positions: Vec2[] = [];
  const radius = BUMPER_ARENA_RADIUS * 0.55;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    positions.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    });
  }
  return positions;
}

export function isOutsideArena(x: number, y: number, margin = BUMPER_PLAYER_RADIUS * 0.4): boolean {
  return Math.hypot(x, y) > BUMPER_ARENA_RADIUS - margin;
}
