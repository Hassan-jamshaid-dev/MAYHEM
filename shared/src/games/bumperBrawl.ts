import type { Vec2 } from '../types';

export const BUMPER_ARENA_RADIUS = 280;
export const BUMPER_PLAYER_RADIUS = 22;
export const BUMPER_FRICTION = 0.015;
export const BUMPER_ACCEL = 520;
export const BUMPER_MAX_SPEED = 420;
export const BUMPER_BOUNCE = 0.85;
export const BUMPER_KNOCKBACK = 1.15;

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

export function isOutsideArena(x: number, y: number, margin = BUMPER_PLAYER_RADIUS): boolean {
  return Math.hypot(x, y) > BUMPER_ARENA_RADIUS - margin;
}
