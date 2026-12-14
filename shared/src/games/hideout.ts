import type { Vec2 } from '../types';

export const HIDEOUT_CELL = 40;
export const HIDEOUT_COLS = 21;
export const HIDEOUT_ROWS = 15;
export const HIDEOUT_PLAYER_SPEED = 160;
export const HIDEOUT_SEEKER_SPEED = 178;
export const HIDEOUT_RUNNER_VISION = 130;
export const HIDEOUT_SEEKER_VISION = 210;
export const HIDEOUT_PING_RADIUS = 100;
export const HIDEOUT_CAPTURE_RADIUS = 28;
export const HIDEOUT_PING_JITTER = 55;
/** Collision radius for movement against solid cells. */
export const HIDEOUT_BODY_RADIUS = 12;

/** Cell codes: 0 floor, 1 wall, 2 crate (solid), 3 bush (LOS only). */
export const HIDEOUT_FLOOR = 0;
export const HIDEOUT_WALL = 1;
export const HIDEOUT_CRATE = 2;
export const HIDEOUT_BUSH = 3;

export type HideoutPing = {
  x: number;
  y: number;
  radius: number;
  t: number;
  runnerId?: string;
};

function isSolidMove(cell: number): boolean {
  return cell === HIDEOUT_WALL || cell === HIDEOUT_CRATE;
}

function isLosBlock(cell: number): boolean {
  return cell === HIDEOUT_WALL || cell === HIDEOUT_CRATE || cell === HIDEOUT_BUSH;
}

/** 1/2/3 = cover. Generated from seed with recursive carve + props. */
export function generateMaze(seed: number): number[][] {
  const cols = HIDEOUT_COLS;
  const rows = HIDEOUT_ROWS;
  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(HIDEOUT_WALL));

  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  function carve(x: number, y: number) {
    grid[y][x] = HIDEOUT_FLOOR;
    const dirs = [
      [0, -2],
      [0, 2],
      [-2, 0],
      [2, 0],
    ];
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === HIDEOUT_WALL) {
        grid[y + dy / 2][x + dx / 2] = HIDEOUT_FLOOR;
        carve(nx, ny);
      }
    }
  }

  carve(1, 1);

  // open rooms
  for (let i = 0; i < 14; i++) {
    const x = 1 + Math.floor(rand() * (cols - 2));
    const y = 1 + Math.floor(rand() * (rows - 2));
    grid[y][x] = HIDEOUT_FLOOR;
  }

  // place crates + bushes on open cells near walls (cover without sealing the maze)
  const open = findOpenCells(grid);
  const propCount = Math.min(28, Math.floor(open.length * 0.12));
  for (let i = 0; i < propCount; i++) {
    const cell = open[Math.floor(rand() * open.length)];
    if (!cell) continue;
    if (cell.col === 1 && cell.row === 1) continue;
    const neighbors = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    let nearWall = false;
    for (const [dx, dy] of neighbors) {
      const nr = cell.row + dy;
      const nc = cell.col + dx;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
      if (grid[nr][nc] === HIDEOUT_WALL) nearWall = true;
    }
    if (!nearWall && rand() > 0.35) continue;
    grid[cell.row][cell.col] = rand() > 0.45 ? HIDEOUT_CRATE : HIDEOUT_BUSH;
  }

  return grid;
}

export function mazeToWorld(col: number, row: number): Vec2 {
  return {
    x: col * HIDEOUT_CELL + HIDEOUT_CELL / 2,
    y: row * HIDEOUT_CELL + HIDEOUT_CELL / 2,
  };
}

export function findOpenCells(grid: number[][]): Array<{ col: number; row: number }> {
  const cells: Array<{ col: number; row: number }> = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === HIDEOUT_FLOOR) cells.push({ col: c, row: r });
    }
  }
  return cells;
}

export function hideoutSpawns(grid: number[][], count: number, seed: number): { seeker: Vec2; runners: Vec2[] } {
  const open = findOpenCells(grid);
  let s = seed >>> 0;
  const pick = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return open[s % open.length];
  };
  const seekerCell = pick();
  const runners: Vec2[] = [];
  for (let i = 0; i < count - 1; i++) {
    let cell = pick();
    let tries = 0;
    while (Math.hypot(cell.col - seekerCell.col, cell.row - seekerCell.row) < 6 && tries++ < 40) {
      cell = pick();
    }
    runners.push(mazeToWorld(cell.col, cell.row));
  }
  return { seeker: mazeToWorld(seekerCell.col, seekerCell.row), runners };
}

export function canMoveTo(grid: number[][], x: number, y: number, radius = HIDEOUT_BODY_RADIUS): boolean {
  const points = [
    { x: x - radius, y: y - radius },
    { x: x + radius, y: y - radius },
    { x: x - radius, y: y + radius },
    { x: x + radius, y: y + radius },
    { x, y },
  ];
  for (const p of points) {
    const col = Math.floor(p.x / HIDEOUT_CELL);
    const row = Math.floor(p.y / HIDEOUT_CELL);
    if (row < 0 || col < 0 || row >= grid.length || col >= grid[0].length) return false;
    if (isSolidMove(grid[row][col])) return false;
  }
  return true;
}

/** True if a wall/crate/bush cell blocks the segment between two world points. */
export function mazeBlocksSegment(grid: number[][], ax: number, ay: number, bx: number, by: number): boolean {
  const dist = Math.hypot(bx - ax, by - ay);
  if (dist < 1) return false;
  const steps = Math.max(4, Math.ceil(dist / (HIDEOUT_CELL * 0.35)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const col = Math.floor(x / HIDEOUT_CELL);
    const row = Math.floor(y / HIDEOUT_CELL);
    if (row < 0 || col < 0 || row >= grid.length || col >= grid[0].length) return true;
    if (isLosBlock(grid[row][col])) return true;
  }
  return false;
}

export function hasLineOfSight(grid: number[][], ax: number, ay: number, bx: number, by: number): boolean {
  return !mazeBlocksSegment(grid, ax, ay, bx, by);
}

/** Coarse area around a runner — jittered so pings never mark the exact cell. */
export function approximatePingPos(x: number, y: number, seedSalt: number): Vec2 {
  let s = seedSalt >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const ang = rand() * Math.PI * 2;
  const dist = HIDEOUT_PING_JITTER * (0.45 + rand() * 0.55);
  return {
    x: x + Math.cos(ang) * dist,
    y: y + Math.sin(ang) * dist,
  };
}
