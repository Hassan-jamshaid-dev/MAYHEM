import type { Vec2 } from '../types';

export const HIDEOUT_CELL = 40;
export const HIDEOUT_COLS = 21;
export const HIDEOUT_ROWS = 15;
export const HIDEOUT_PLAYER_SPEED = 160;
export const HIDEOUT_SEEKER_SPEED = 175;
export const HIDEOUT_RUNNER_VISION = 120;
export const HIDEOUT_SEEKER_VISION = 200;
export const HIDEOUT_PING_RADIUS = 90;

/** 1 = wall, 0 = floor. Generated from seed with recursive-ish carve. */
export function generateMaze(seed: number): number[][] {
  const cols = HIDEOUT_COLS;
  const rows = HIDEOUT_ROWS;
  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(1));

  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  function carve(x: number, y: number) {
    grid[y][x] = 0;
    const dirs = [
      [0, -2],
      [0, 2],
      [-2, 0],
      [2, 0],
    ];
    // shuffle
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === 1) {
        grid[y + dy / 2][x + dx / 2] = 0;
        carve(nx, ny);
      }
    }
  }

  carve(1, 1);

  // ensure some open rooms
  for (let i = 0; i < 12; i++) {
    const x = 1 + Math.floor(rand() * (cols - 2));
    const y = 1 + Math.floor(rand() * (rows - 2));
    grid[y][x] = 0;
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
      if (grid[r][c] === 0) cells.push({ col: c, row: r });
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

export function canMoveTo(grid: number[][], x: number, y: number, radius = 12): boolean {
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
    if (grid[row][col] === 1) return false;
  }
  return true;
}
