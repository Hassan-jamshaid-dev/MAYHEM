import type { Vec2 } from '../types';
import {
  BODY_SWAP_BUBBLE_MAX,
  BODY_SWAP_BUBBLE_RADIUS,
  BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC,
  BODY_SWAP_BUBBLE_SPAWN_INTERVAL_SEC,
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_FIRE_BUFF_DURATION_SEC,
  BODY_SWAP_FIRE_DAMAGE_MULT,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SWORD_RANGE,
  BODY_SWAP_ZONE_BAND,
  BODY_SWAP_ZONE_HEAD_MULT,
  BODY_SWAP_ZONE_LEGS_MULT,
  BODY_SWAP_ZONE_TORSO_MULT,
} from '../constants';

export const BODY_SWAP_ARENA_W = 720;
export const BODY_SWAP_ARENA_H = 480;
/** Party pacing — was 152 (sluggish); ~182 feels responsive without zippy. */
export const BODY_SWAP_SPEED = 182;
export const BODY_SWAP_PLAYER_RADIUS = 14;

export {
  BODY_SWAP_BUBBLE_MAX,
  BODY_SWAP_BUBBLE_RADIUS,
  BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC,
  BODY_SWAP_BUBBLE_SPAWN_INTERVAL_SEC,
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_FIRE_BUFF_DURATION_SEC,
  BODY_SWAP_FIRE_DAMAGE_MULT,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SWORD_RANGE,
  BODY_SWAP_ZONE_BAND,
  BODY_SWAP_ZONE_HEAD_MULT,
  BODY_SWAP_ZONE_LEGS_MULT,
  BODY_SWAP_ZONE_TORSO_MULT,
};

export type BodySwapHitZone = 'legs' | 'torso' | 'head';

/**
 * Zone the attacker's sword contacts on the defender (lanky vertical body).
 * Attacker above (smaller y) → head; similar height → torso; below → legs.
 */
export function bodySwapHitZone(
  attackerY: number,
  defenderY: number,
  band = BODY_SWAP_ZONE_BAND
): BodySwapHitZone {
  const dy = attackerY - defenderY;
  if (dy < -band) return 'head';
  if (dy > band) return 'legs';
  return 'torso';
}

export function bodySwapZoneDamageMult(zone: BodySwapHitZone): number {
  switch (zone) {
    case 'legs':
      return BODY_SWAP_ZONE_LEGS_MULT;
    case 'head':
      return BODY_SWAP_ZONE_HEAD_MULT;
    default:
      return BODY_SWAP_ZONE_TORSO_MULT;
  }
}

/** Small floating wooden board (center + size). Collision + sword-cover. */
export type BodySwapBoard = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * Scattered cover platforms — very small planks across the floating arena.
 * Layout is fixed so client/server stay in sync without seeding boards.
 */
export const BODY_SWAP_BOARDS: readonly BodySwapBoard[] = [
  { id: 'b0', x: 150, y: 110, w: 54, h: 20 },
  { id: 'b1', x: 340, y: 78, w: 48, h: 18 },
  { id: 'b2', x: 560, y: 118, w: 56, h: 20 },
  { id: 'b3', x: 88, y: 230, w: 50, h: 18 },
  { id: 'b4', x: 250, y: 198, w: 42, h: 16 },
  { id: 'b5', x: 455, y: 220, w: 52, h: 18 },
  { id: 'b6', x: 630, y: 248, w: 46, h: 18 },
  { id: 'b7', x: 170, y: 360, w: 54, h: 20 },
  { id: 'b8', x: 360, y: 330, w: 58, h: 20 },
  { id: 'b9', x: 545, y: 372, w: 50, h: 18 },
  { id: 'b10', x: 300, y: 275, w: 40, h: 16 },
  { id: 'b11', x: 490, y: 145, w: 42, h: 16 },
  { id: 'b12', x: 210, y: 290, w: 38, h: 16 },
];

export type BodySwapBubble = {
  id: string;
  x: number;
  y: number;
  r: number;
};

/** Seeded RNG for deterministic color shuffles / bubble placement (shared client/server). */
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

/** Resolve circle vs board AABBs (push out of overlapping planks). */
export function resolveBoardCollisions(
  x: number,
  y: number,
  r: number,
  boards: readonly BodySwapBoard[] = BODY_SWAP_BOARDS
): Vec2 {
  let px = x;
  let py = y;
  for (const b of boards) {
    const hw = b.w / 2 + r;
    const hh = b.h / 2 + r;
    const dx = px - b.x;
    const dy = py - b.y;
    if (Math.abs(dx) > hw || Math.abs(dy) > hh) continue;
    const ox = hw - Math.abs(dx);
    const oy = hh - Math.abs(dy);
    if (ox < oy) {
      px += dx >= 0 ? ox : -ox;
    } else {
      py += dy >= 0 ? oy : -oy;
    }
  }
  return { x: px, y: py };
}

/** True if segment A→B is blocked by any board (sword cover). */
export function boardBlocksSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  boards: readonly BodySwapBoard[] = BODY_SWAP_BOARDS
): boolean {
  for (const board of boards) {
    if (segmentHitsAabb(ax, ay, bx, by, board.x, board.y, board.w, board.h)) return true;
  }
  return false;
}

function segmentHitsAabb(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  w: number,
  h: number
): boolean {
  const minX = cx - w / 2;
  const maxX = cx + w / 2;
  const minY = cy - h / 2;
  const maxY = cy + h / 2;
  // Liang–Barsky style clip against expanded AABB (boards as thin walls).
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, x1 - minX) &&
    clip(dx, maxX - x1) &&
    clip(-dy, y1 - minY) &&
    clip(dy, maxY - y1) &&
    t0 < t1
  );
}

/** Pick a bubble spawn point clear of boards + existing bubbles. */
export function pickBubbleSpawn(
  seed: number,
  salt: number,
  existing: readonly BodySwapBubble[],
  boards: readonly BodySwapBoard[] = BODY_SWAP_BOARDS
): Vec2 | null {
  const rand = bodySwapRand(seed, salt);
  const margin = 50;
  for (let attempt = 0; attempt < 28; attempt++) {
    const x = margin + rand() * (BODY_SWAP_ARENA_W - margin * 2);
    const y = margin + rand() * (BODY_SWAP_ARENA_H - margin * 2);
    let ok = true;
    for (const b of boards) {
      const hw = b.w / 2 + BODY_SWAP_BUBBLE_RADIUS + 8;
      const hh = b.h / 2 + BODY_SWAP_BUBBLE_RADIUS + 8;
      if (Math.abs(x - b.x) < hw && Math.abs(y - b.y) < hh) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    for (const e of existing) {
      if (Math.hypot(x - e.x, y - e.y) < BODY_SWAP_BUBBLE_RADIUS * 3) {
        ok = false;
        break;
      }
    }
    if (ok) return { x, y };
  }
  return null;
}
