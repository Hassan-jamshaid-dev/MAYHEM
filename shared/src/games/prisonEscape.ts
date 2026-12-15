import type { Vec2 } from '../types';

export const PE_CELL = 40;
export const PE_COLS = 21;
export const PE_ROWS = 15;

/** Tuned for tense chase: snappy continuous move, polished feel. */
export const PE_PRISONER_SPEED = 218;
export const PE_GUARD_SPEED = 232;
/** Smaller than visual — soft corners so held-key slides don't glue. */
export const PE_BODY_RADIUS = 8;

/** Walk-over pickup + auto vault insert (no interact required). */
export const PE_PICKUP_RADIUS = 28;
export const PE_VAULT_INSERT_RADIUS = 42;
/** Legacy interact radius (manual insert fallback). */
export const PE_INTERACT_RADIUS = 38;

/**
 * Forward scan beam — longer ×1.5, wider ×2.
 * Penetrates walls/crates/bars (no LOS clipping); full length always.
 */
export const PE_BEAM_LENGTH = 139.5;
export const PE_BEAM_HALF_WIDTH = 27;
/** Continuous seconds in beam to capture (progress bar while charging). 0 = instant. */
export const PE_CAPTURE_TIME_SEC = 1.3;

export const PE_PRISONER_COLOR = '#FF8C00';
export const PE_GUARD_COLOR = '#1B3A6B';
export const PE_PRISONER_COLORS = ['#FF8C00', '#FFB347', '#E8720A', '#FFA05A'] as const;
export const PE_GUARD_COLORS = ['#1B3A6B', '#2A4F8A', '#0F2748', '#3D5A80'] as const;

/** Cell codes */
export const PE_FLOOR = 0;
export const PE_WALL = 1;
export const PE_CRATE = 2;
export const PE_BARS = 3;
/** Floor variants for spawn tint zones (walkable). */
export const PE_ZONE_PRISONER = 4;
export const PE_ZONE_GUARD = 5;
export const PE_VAULT_PAD = 6;
export const PE_EXIT = 7;

export type PrisonEscapeKeyState = 'ground' | 'carried' | 'inserted';

export type PrisonEscapeKey = {
  id: string;
  x: number;
  y: number;
  state: PrisonEscapeKeyState;
  carrierId?: string;
};

export type PrisonEscapeCapture = {
  prisonerId: string;
  guardId: string;
  progress: number;
};

export type PrisonEscapeBeam = {
  guardId: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  halfWidth: number;
};

function isSolid(cell: number): boolean {
  return cell === PE_WALL || cell === PE_CRATE || cell === PE_BARS;
}

export function cellToWorld(col: number, row: number): Vec2 {
  return {
    x: col * PE_CELL + PE_CELL / 2,
    y: row * PE_CELL + PE_CELL / 2,
  };
}

/**
 * Handcrafted compact prison:
 * - left orange prisoner zone, right blue guard zone
 * - central vault pad, single EXIT at bottom center
 * - corridors + crates, not a sealed maze
 */
export function buildPrisonLayout(): number[][] {
  // Each row must be exactly PE_COLS (21) characters.
  // Compact readable prison: open chase lanes, barred cells, clear spawn wings.
  // prettier-ignore
  const rows = [
    '#####################',
    '#BB.......#.......BB#',
    '#.##.###..#..###.##.#',
    '#.#...............#.#',
    '#B#.##...###...##.#B#',
    '#PP...............GG#',
    '#.####...VVV...####.#',
    '#PP...............GG#',
    '#B#.##...###...##.#B#',
    '#.#...............#.#',
    '#.##.###..#..###.##.#',
    '#BB.......#.......BB#',
    '#.####.........####.#',
    '#.........E.........#',
    '#####################',
  ];

  const grid: number[][] = [];
  for (let r = 0; r < PE_ROWS; r++) {
    const line = rows[r] || '#'.repeat(PE_COLS);
    const row: number[] = [];
    for (let c = 0; c < PE_COLS; c++) {
      const ch = line[c] || '#';
      switch (ch) {
        case '#':
          row.push(PE_WALL);
          break;
        case 'C':
          row.push(PE_CRATE);
          break;
        case 'B':
          row.push(PE_BARS);
          break;
        case 'P':
          row.push(PE_ZONE_PRISONER);
          break;
        case 'G':
          row.push(PE_ZONE_GUARD);
          break;
        case 'V':
          row.push(PE_VAULT_PAD);
          break;
        case 'E':
          row.push(PE_EXIT);
          break;
        default:
          row.push(PE_FLOOR);
      }
    }
    grid.push(row);
  }

  // Crates only in open corners — never choke corridors
  const crateSpots: Array<[number, number]> = [
    [3, 3],
    [17, 3],
    [3, 11],
    [17, 11],
    [8, 13],
    [12, 13],
  ];
  for (const [c, r] of crateSpots) {
    if (grid[r]?.[c] === PE_FLOOR) grid[r][c] = PE_CRATE;
  }

  return grid;
}

export function peTeamCounts(playerCount: number): { guards: number; prisoners: number } {
  if (playerCount <= 2) return { guards: 1, prisoners: 1 };
  if (playerCount === 3) return { guards: 1, prisoners: 2 };
  return { guards: 2, prisoners: 2 };
}

export function peSpawns(grid: number[][]): { prisoners: Vec2[]; guards: Vec2[] } {
  const prisoners: Vec2[] = [];
  const guards: Vec2[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === PE_ZONE_PRISONER) prisoners.push(cellToWorld(c, r));
      if (grid[r][c] === PE_ZONE_GUARD) guards.push(cellToWorld(c, r));
    }
  }
  // Fallbacks if layout missing zones
  if (!prisoners.length) prisoners.push(cellToWorld(2, 5), cellToWorld(2, 7));
  if (!guards.length) guards.push(cellToWorld(18, 5), cellToWorld(18, 7));
  return { prisoners, guards };
}

export function peVaultPos(grid: number[][]): Vec2 {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === PE_VAULT_PAD) {
        sx += c;
        sy += r;
        n++;
      }
    }
  }
  if (n === 0) return cellToWorld(10, 6);
  return cellToWorld(Math.round(sx / n), Math.round(sy / n));
}

export function peExitPads(grid: number[][]): Array<{ x: number; y: number; r: number }> {
  const pads: Array<{ x: number; y: number; r: number }> = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === PE_EXIT) {
        const p = cellToWorld(c, r);
        pads.push({ x: p.x, y: p.y, r: PE_CELL * 0.7 });
      }
    }
  }
  if (!pads.length) {
    pads.push({ ...cellToWorld(10, PE_ROWS - 2), r: PE_CELL * 0.7 });
  }
  return pads;
}

/**
 * Primary key positions: [0] near prisoner spawn, [1]/[2] deeper.
 * Alternate sets used when relocating after a capture.
 */
export function peKeySpawnSets(): Vec2[][] {
  // All positions are open floor cells (not walls/crates).
  // Set[0] first key is near prisoner spawn (left corridor).
  return [
    [cellToWorld(3, 5), cellToWorld(10, 3), cellToWorld(10, 9)],
    [cellToWorld(4, 5), cellToWorld(7, 9), cellToWorld(14, 3)],
    [cellToWorld(3, 7), cellToWorld(13, 9), cellToWorld(8, 3)],
    [cellToWorld(5, 5), cellToWorld(15, 7), cellToWorld(10, 12)],
  ];
}

export function canMoveTo(grid: number[][], x: number, y: number, radius = PE_BODY_RADIUS): boolean {
  // Cardinal + light diagonals — softer radius so corners don't glue held-key motion
  const soft = radius * 0.72;
  const samples = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.55, 0.55],
    [-0.55, 0.55],
    [0.55, -0.55],
    [-0.55, -0.55],
  ];
  for (const [sx, sy] of samples) {
    const px = x + sx * soft;
    const py = y + sy * soft;
    const col = Math.floor(px / PE_CELL);
    const row = Math.floor(py / PE_CELL);
    if (row < 0 || col < 0 || row >= grid.length || col >= grid[0].length) return false;
    if (isSolid(grid[row][col])) return false;
  }
  const col = Math.floor(x / PE_CELL);
  const row = Math.floor(y / PE_CELL);
  if (row < 0 || col < 0 || row >= grid.length || col >= grid[0].length) return false;
  if (isSolid(grid[row][col])) return false;
  return true;
}

/** Hand offset for carried key (matches prisoner stick arm). */
export function peKeyHandOffset(angle: number): Vec2 {
  return {
    x: Math.cos(angle) * 13 + Math.cos(angle + Math.PI / 2) * 2,
    y: Math.sin(angle) * 7 - 2,
  };
}

/**
 * Point-in-oriented rectangle (forward beam on floor).
 * Intentionally ignores walls/crates — laser penetrates solid cells.
 */
export function pointInBeam(
  px: number,
  py: number,
  ox: number,
  oy: number,
  angle: number,
  length: number,
  halfWidth: number
): boolean {
  const dx = px - ox;
  const dy = py - oy;
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const localX = dx * c - dy * s;
  const localY = dx * s + dy * c;
  // Beam extends forward (+localX) from just ahead of guard
  if (localX < PE_BODY_RADIUS * 0.35 || localX > length) return false;
  return Math.abs(localY) <= halfWidth;
}

export function peObjectiveText(opts: {
  inserted: number;
  unlocked: boolean;
  carrying: boolean;
}): string {
  if (opts.unlocked) return 'Vault open — reach EXIT!';
  if (opts.carrying) return 'Bring the key to the vault!';
  if (opts.inserted === 0) return 'Collect 3 keys and escape!';
  return `Collect keys — vault ${opts.inserted}/3`;
}

/** Highlight fragment for HUD (yellow accent on key count). */
export function peObjectiveParts(opts: {
  inserted: number;
  unlocked: boolean;
  carrying: boolean;
}): { before: string; highlight?: string; after?: string } {
  if (opts.unlocked) return { before: 'Vault open — reach ', highlight: 'EXIT', after: '!' };
  if (opts.carrying) return { before: 'Bring the key to the ', highlight: 'vault', after: '!' };
  if (opts.inserted === 0) return { before: 'Collect ', highlight: '3 keys', after: ' and escape!' };
  return {
    before: 'Collect keys — vault ',
    highlight: `${opts.inserted}/3`,
    after: '',
  };
}
