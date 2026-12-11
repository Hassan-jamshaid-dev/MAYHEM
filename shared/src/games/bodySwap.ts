import type { Vec2 } from '../types';
import { BODY_SWAP_COOLDOWN_SEC } from '../constants';

export const BODY_SWAP_ARENA_W = 720;
export const BODY_SWAP_ARENA_H = 480;
export const BODY_SWAP_SPEED = 200;
export const BODY_SWAP_PLAYER_RADIUS = 16;
export const BODY_SWAP_OBJECTIVE_RADIUS = 22;
export const BODY_SWAP_OBJECTIVE_SCORE = 1;
export const BODY_SWAP_OBJECTIVE_RESPAWN_SEC = 4;

export { BODY_SWAP_COOLDOWN_SEC };

export function bodySwapSpawns(count: number): Vec2[] {
  const margin = 80;
  const positions: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    positions.push({
      x: BODY_SWAP_ARENA_W / 2 + Math.cos(angle) * (BODY_SWAP_ARENA_W / 2 - margin),
      y: BODY_SWAP_ARENA_H / 2 + Math.sin(angle) * (BODY_SWAP_ARENA_H / 2 - margin),
    });
  }
  return positions;
}

export function objectivePosition(seed: number, index: number): Vec2 {
  let s = (seed + index * 9973) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const margin = 60;
  return {
    x: margin + rand() * (BODY_SWAP_ARENA_W - margin * 2),
    y: margin + rand() * (BODY_SWAP_ARENA_H - margin * 2),
  };
}

export function clampToArena(x: number, y: number, r = BODY_SWAP_PLAYER_RADIUS): Vec2 {
  return {
    x: Math.max(r, Math.min(BODY_SWAP_ARENA_W - r, x)),
    y: Math.max(r, Math.min(BODY_SWAP_ARENA_H - r, y)),
  };
}
