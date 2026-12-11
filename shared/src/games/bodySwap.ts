import type { Vec2 } from '../types';
import {
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SWORD_RANGE,
} from '../constants';

export const BODY_SWAP_ARENA_W = 720;
export const BODY_SWAP_ARENA_H = 480;
export const BODY_SWAP_SPEED = 210;
export const BODY_SWAP_PLAYER_RADIUS = 14;

export {
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SWORD_RANGE,
};

/** Seeded RNG for deterministic color shuffles (shared client/server). */
export function bodySwapRand(seed: number, salt: number): () => number {
  let s = (seed + salt * 9973) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Fisher–Yates shuffle of outer colors among players (true colors stay fixed). */
export function shuffleOuterColors<T extends { color: string }>(
  players: T[],
  seed: number,
  shuffleIndex: number
): void {
  const colors = players.map((p) => p.color);
  const rand = bodySwapRand(seed, shuffleIndex + 1);
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = colors[i];
    colors[i] = colors[j];
    colors[j] = tmp;
  }
  // Prefer a non-identity permutation when possible (one re-roll).
  let same = colors.every((c, i) => c === players[i].color);
  if (same && players.length > 1) {
    for (let i = colors.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = colors[i];
      colors[i] = colors[j];
      colors[j] = tmp;
    }
  }
  players.forEach((p, i) => {
    p.color = colors[i];
  });
}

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

export function clampToArena(x: number, y: number, r = BODY_SWAP_PLAYER_RADIUS): Vec2 {
  return {
    x: Math.max(r, Math.min(BODY_SWAP_ARENA_W - r, x)),
    y: Math.max(r, Math.min(BODY_SWAP_ARENA_H - r, y)),
  };
}
