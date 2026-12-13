import type { Vec2 } from '../types';

/** Flat-top hex size in world units (center → vertex) — layout spacing between tile centers. */
export const HEX_SIZE = 38;
/**
 * Visual tile fill of the cell (circumradius = HEX_SIZE * fill).
 * 1.0 = edge-to-edge continuous floor (no gutters).
 */
export const HEX_TILE_FILL = 1.0;
/** Axial radius of the playable hexagon (cols/rows = 2R+1). Was 5. */
export const HEX_RADIUS = 7;
export const HEX_ROWS = HEX_RADIUS * 2 + 1;
export const HEX_COLS = HEX_RADIUS * 2 + 1;
/** Time from step → tile vanishes. Short fair warn, then gone. */
export const HEX_FALL_DELAY_MS = 1100;
/** Stacked platform count (top → bottom). */
export const HEX_LAYER_COUNT = 4;
/** Vertical world gap between layer centers (sim is 2D; client maps this to 3D height). */
export const HEX_LAYER_SPACING = 130;
export const HEX_PLAYER_RADIUS = 14;
/**
 * Horizontal move speed (units/sec).
 * Was 180 (too zippy) → 120 (sluggish) → 148 sweet spot for party pacing.
 */
export const HEX_MOVE_SPEED = 148;
/** How close a player must be to a tile center to count as supported. */
export const HEX_SUPPORT_RADIUS = HEX_SIZE * HEX_TILE_FILL * 0.95;

/**
 * Per-layer face colors (top → bottom).
 * Layer 0 blue, 1 yellow, 2 orange, 3 red.
 */
export const HEX_LAYER_COLORS = [0x2f7bff, 0xffd200, 0xff8c00, 0xff3b3b] as const;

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

export function tileKey(layer: number, q: number, r: number): string {
  return `${layer},${q},${r}`;
}

export function buildHexGrid(
  seed: number,
  layer = 0
): Array<{ q: number; r: number; key: string; layer: number }> {
  const tiles: Array<{ q: number; r: number; key: string; layer: number }> = [];
  const half = HEX_RADIUS;
  for (let q = -half; q <= half; q++) {
    for (let r = -half; r <= half; r++) {
      if (Math.abs(q + r) > half) continue;
      // mild seed variation: drop a few edge tiles for interest (varies per layer)
      const h = hash(seed ^ (layer * 9973), q, r);
      if (Math.abs(q) === half || Math.abs(r) === half || Math.abs(q + r) === half) {
        if (h % 5 === 0) continue;
      }
      tiles.push({ q, r, key: tileKey(layer, q, r), layer });
    }
  }
  return tiles;
}

/** Build all stacked layers (0 = top). */
export function buildHexLayers(seed: number): Array<{ q: number; r: number; key: string; layer: number }> {
  const tiles: Array<{ q: number; r: number; key: string; layer: number }> = [];
  for (let layer = 0; layer < HEX_LAYER_COUNT; layer++) {
    tiles.push(...buildHexGrid(seed, layer));
  }
  return tiles;
}

function hash(seed: number, q: number, r: number): number {
  let h = seed ^ (q * 374761393) ^ (r * 668265263);
  h = (h ^ (h >>> 13)) * 1274126177;
  return Math.abs(h);
}

export function spawnPositions(count: number, tiles: Array<{ q: number; r: number }>): Vec2[] {
  const span = Math.max(2, Math.min(3, HEX_RADIUS - 1));
  const corners = [
    { q: -span, r: -span },
    { q: span, r: -span },
    { q: -span, r: span },
    { q: span, r: span },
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

/** Resolve solid face color for a layer index (wraps if layerCount > palette). */
export function hexLayerColor(layer: number): number {
  const i = ((layer % HEX_LAYER_COLORS.length) + HEX_LAYER_COLORS.length) % HEX_LAYER_COLORS.length;
  return HEX_LAYER_COLORS[i];
}
