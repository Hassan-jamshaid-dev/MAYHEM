import type { Vec2 } from '../types';

export const HEX_SIZE = 48;
export const HEX_ROWS = 7;
export const HEX_COLS = 7;
export const HEX_FALL_DELAY_MS = 800;
export const HEX_PLAYER_RADIUS = 14;
export const HEX_MOVE_SPEED = 180;

/** Flat-top hex axial layout helpers */
export function hexToPixel(q: number, r: number, size = HEX_SIZE): Vec2 {
  const x = size * ((3 / 2) * q);
  const y = size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r);
  return { x, y };
}

export function pixelToHex(x: number, y: number, size = HEX_SIZE): { q: number; r: number } {
  const q = ((2 / 3) * x) / size;
  const r = ((-1 / 3) * x + (Math.sqrt(3) / 3) * y) / size;
  return hexRound(q, r);
}

function hexRound(q: number, r: number): { q: number; r: number } {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const qDiff = Math.abs(rq - q);
  const rDiff = Math.abs(rr - r);
  const sDiff = Math.abs(rs - s);
  if (qDiff > rDiff && qDiff > sDiff) rq = -rr - rs;
  else if (rDiff > sDiff) rr = -rq - rs;
  return { q: rq, r: rr };
}

export function buildHexGrid(seed: number): Array<{ q: number; r: number; key: string }> {
  const tiles: Array<{ q: number; r: number; key: string }> = [];
  const half = Math.floor(HEX_COLS / 2);
  for (let q = -half; q <= half; q++) {
    for (let r = -half; r <= half; r++) {
      if (Math.abs(q + r) > half) continue;
      // mild seed variation: drop a few edge tiles for interest
      const h = hash(seed, q, r);
      if (Math.abs(q) === half || Math.abs(r) === half || Math.abs(q + r) === half) {
        if (h % 5 === 0) continue;
      }
      tiles.push({ q, r, key: `${q},${r}` });
    }
  }
  return tiles;
}

function hash(seed: number, q: number, r: number): number {
  let h = seed ^ (q * 374761393) ^ (r * 668265263);
  h = (h ^ (h >>> 13)) * 1274126177;
  return Math.abs(h);
}

export function spawnPositions(count: number, tiles: Array<{ q: number; r: number }>): Vec2[] {
  const corners = [
    { q: -2, r: -2 },
    { q: 2, r: -2 },
    { q: -2, r: 2 },
    { q: 2, r: 2 },
  ];
  const positions: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const c = corners[i % corners.length];
    const tile = tiles.find((t) => t.q === c.q && t.r === c.r) ?? tiles[i % tiles.length];
    const p = hexToPixel(tile.q, tile.r);
    positions.push(p);
  }
  return positions;
}
