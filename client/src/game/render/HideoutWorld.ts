import Phaser from 'phaser';
import {
  HIDEOUT_BUSH,
  HIDEOUT_CELL,
  HIDEOUT_CRATE,
  HIDEOUT_WALL,
  hasLineOfSight,
} from '@mayhem/shared';

type Vec = { x: number; y: number };

type HideoutPlayer = {
  id: string;
  displayName: string;
  color: string;
  role?: string;
  alive: boolean;
  render: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
};

export type HideoutDrawContext = {
  graphics: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  overlay: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  time: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  grid: number[][];
  vision: { runner: number; seeker: number };
  headstart: number;
  pings: Array<{ x: number; y: number; radius: number; t: number }>;
  players: HideoutPlayer[];
  localIds: Set<string>;
  localPlayer?: { id: string; role?: string; render: Vec } | null;
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  drawTrails: (ip: HideoutPlayer, ox: number, oy: number) => void;
};

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

/** Colourful floating maze + ninja stickmen + LOS fog + ping rings. */
export const HideoutWorld = {
  drawSky(bg: Phaser.GameObjects.Graphics, w: number, h: number, time: number) {
    bg.fillStyle(0x1a2a6c, 1);
    bg.fillRect(0, 0, w, h);
    // floating island glow under maze
    bg.fillStyle(0x2ecc71, 0.12);
    bg.fillEllipse(w * 0.5, h * 0.72, w * 0.55, h * 0.18);
    bg.fillStyle(0xff6bcb, 0.08);
    bg.fillCircle(w * 0.18, h * 0.22, 70 + Math.sin(time) * 6);
    bg.fillStyle(0xffe86a, 0.1);
    bg.fillCircle(w * 0.82, h * 0.18, 55 + Math.cos(time * 0.8) * 5);
    // distant towers
    for (let i = 0; i < 5; i++) {
      const x = w * (0.12 + i * 0.18);
      const th = 40 + ((i * 37) % 50);
      bg.fillStyle(0x4a1f8e, 0.35);
      bg.fillRect(x, h * 0.55 - th, 18, th);
      bg.fillStyle(0xff6bcb, 0.25);
      bg.fillRect(x + 2, h * 0.55 - th - 8, 14, 10);
    }
  },

  draw(ctx: HideoutDrawContext) {
    const { graphics: g, overlay, fx, grid, cx, cy } = ctx;
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const mapW = cols * HIDEOUT_CELL;
    const mapH = rows * HIDEOUT_CELL;
    const ox = cx - mapW / 2;
    const oy = cy - mapH / 2;

    // floating platform shadow + rim
    g.fillStyle(0x000000, 0.28);
    g.fillRoundedRect(ox - 14, oy + mapH - 6, mapW + 28, 22, 12);
    g.fillStyle(0xff6bcb, 0.35);
    g.fillRoundedRect(ox - 12, oy - 12, mapW + 24, mapH + 24, 16);
    g.lineStyle(4, 0x111111, 1);
    g.strokeRoundedRect(ox - 12, oy - 12, mapW + 24, mapH + 24, 16);

    g.fillStyle(0x243a8c, 0.7);
    g.fillRoundedRect(ox - 4, oy - 4, mapW + 8, mapH + 8, 10);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ox + c * HIDEOUT_CELL;
        const y = oy + r * HIDEOUT_CELL;
        const cell = grid[r][c];
        if (cell === HIDEOUT_WALL) {
          const hue = (r + c) % 3;
          const wallCol = [0x6b2fff, 0x8e2de2, 0x4a7dff][hue];
          g.fillStyle(wallCol, 1);
          g.fillRoundedRect(x + 2, y + 2, HIDEOUT_CELL - 4, HIDEOUT_CELL - 4, 6);
          g.lineStyle(2.5, 0x111111, 1);
          g.strokeRoundedRect(x + 2, y + 2, HIDEOUT_CELL - 4, HIDEOUT_CELL - 4, 6);
          g.fillStyle(0xffffff, 0.2);
          g.fillRoundedRect(x + 5, y + 5, HIDEOUT_CELL * 0.38, 5, 3);
        } else if (cell === HIDEOUT_CRATE) {
          const checker = (r + c) % 2 === 0;
          g.fillStyle(checker ? 0x1e3278 : 0x182a66, 0.55);
          g.fillRect(x, y, HIDEOUT_CELL, HIDEOUT_CELL);
          g.fillStyle(0xc4782a, 1);
          g.fillRoundedRect(x + 6, y + 8, HIDEOUT_CELL - 12, HIDEOUT_CELL - 14, 4);
          g.lineStyle(2, 0x111111, 1);
          g.strokeRoundedRect(x + 6, y + 8, HIDEOUT_CELL - 12, HIDEOUT_CELL - 14, 4);
          g.lineStyle(1.5, 0x111111, 0.7);
          g.lineBetween(x + 6, y + HIDEOUT_CELL / 2, x + HIDEOUT_CELL - 6, y + HIDEOUT_CELL / 2);
          g.lineBetween(x + HIDEOUT_CELL / 2, y + 8, x + HIDEOUT_CELL / 2, y + HIDEOUT_CELL - 6);
          g.fillStyle(0xffffff, 0.2);
          g.fillRect(x + 8, y + 10, 8, 3);
        } else if (cell === HIDEOUT_BUSH) {
          const checker = (r + c) % 2 === 0;
          g.fillStyle(checker ? 0x1e3278 : 0x182a66, 0.55);
          g.fillRect(x, y, HIDEOUT_CELL, HIDEOUT_CELL);
          g.fillStyle(0x1faa4a, 1);
          g.fillCircle(x + 14, y + 22, 11);
          g.fillCircle(x + 26, y + 20, 12);
          g.fillCircle(x + 20, y + 14, 10);
          g.lineStyle(2, 0x111111, 0.85);
          g.strokeCircle(x + 14, y + 22, 11);
          g.strokeCircle(x + 26, y + 20, 12);
          g.strokeCircle(x + 20, y + 14, 10);
          g.fillStyle(0x7dff9a, 0.35);
          g.fillCircle(x + 17, y + 12, 4);
        } else {
          const checker = (r + c) % 2 === 0;
          g.fillStyle(checker ? 0x2ecc71 : 0x27ae60, 0.45);
          g.fillRect(x, y, HIDEOUT_CELL, HIDEOUT_CELL);
          g.fillStyle(checker ? 0x1e3278 : 0x182a66, 0.35);
          g.fillRect(x, y, HIDEOUT_CELL, HIDEOUT_CELL);
        }
      }
    }

    const local = ctx.localPlayer;
    const visionR =
      local?.role === 'seeker' ? ctx.vision.seeker : ctx.vision.runner;

    // Fog with punched vision hole
    overlay.clear();
    overlay.setBlendMode(Phaser.BlendModes.NORMAL);
    overlay.fillStyle(0x050816, 0.78);
    overlay.fillRect(0, 0, ctx.width, ctx.height);
    if (local) {
      overlay.fillStyle(0xffffff, 1);
      overlay.setBlendMode(Phaser.BlendModes.ERASE);
      overlay.fillCircle(ox + local.render.x, oy + local.render.y, visionR);
      overlay.setBlendMode(Phaser.BlendModes.NORMAL);
      // soft vision rim on maze layer
      g.lineStyle(2.5, 0xffd200, 0.4);
      g.strokeCircle(ox + local.render.x, oy + local.render.y, visionR);
      g.fillStyle(0xffffff, 0.04);
      g.fillCircle(ox + local.render.x, oy + local.render.y, visionR);
    }

    for (const ping of ctx.pings) {
      const a = Math.min(1, ping.t);
      const rad = ping.radius * (1.15 + (1.35 - ping.t) * 0.55);
      g.lineStyle(3.5, 0xffd200, a);
      g.strokeCircle(ox + ping.x, oy + ping.y, rad);
      g.lineStyle(2, 0xff6bcb, a * 0.7);
      g.strokeCircle(ox + ping.x, oy + ping.y, rad * 0.62);
      fx.fillStyle(0xffd200, a * 0.12);
      fx.fillCircle(ox + ping.x, oy + ping.y, rad * 0.35);
    }

    const active = new Set<string>();
    for (const ip of ctx.players) {
      if (!ip.alive) continue;
      const x = ox + ip.render.x;
      const y = oy + ip.render.y;

      let show = true;
      if (local && ip.id !== local.id) {
        const dist = Math.hypot(ip.render.x - local.render.x, ip.render.y - local.render.y);
        const inRange = dist < visionR;
        const los = hasLineOfSight(grid, local.render.x, local.render.y, ip.render.x, ip.render.y);
        show = inRange && los;
      }
      if (!show) continue;

      ctx.drawTrails(ip, ox, oy);
      HideoutWorld.drawNinja(g, x, y, ip.color, 12, ctx.localIds.has(ip.id), ip.squash, ip.hitFlash);
      const tag = ip.role === 'seeker' ? `${ip.displayName} ★` : ip.displayName;
      ctx.ensureLabel(ip.id, tag, x, y - 34);
      active.add(ip.id);
    }
    ctx.hideUnusedLabels(active);
  },

  drawNinja(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: string,
    radius: number,
    highlight: boolean,
    squash = 1,
    flash = 0
  ) {
    const sy = squash;
    const sx = 2 - squash;
    const col = flash > 0 ? 0xffffff : hexColor(color);
    const r = radius;
    const limb = Math.max(5, r * 0.62);

    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(x, y + r * 1.2, r * 1.25 * sx, r * 0.38);

    const drawLimb = (x1: number, y1: number, x2: number, y2: number) => {
      g.lineStyle(limb + 3.2, 0x111111, 1);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(limb, col, 1);
      g.lineBetween(x1, y1, x2, y2);
    };

    drawLimb(x, y + r * 0.32 * sy, x - r * 0.6 * sx, y + r * 1.2 * sy);
    drawLimb(x, y + r * 0.32 * sy, x + r * 0.6 * sx, y + r * 1.2 * sy);
    const armSwing = (1.15 - squash) * r * 0.35;
    drawLimb(x, y - r * 0.1 * sy, x - r * 0.85 * sx, y + r * 0.28 * sy - armSwing);
    drawLimb(x, y - r * 0.1 * sy, x + r * 0.85 * sx, y + r * 0.28 * sy + armSwing);
    drawLimb(x, y - r * 0.4 * sy, x, y + r * 0.42 * sy);

    const hr = r * 0.72 * Math.max(sx, sy) * 0.95;
    const hy = y - r * 0.88 * sy;
    g.fillStyle(0x111111, 1);
    g.fillCircle(x, hy, hr + 2.2);
    g.fillStyle(col, 1);
    g.fillCircle(x, hy, hr);
    // ninja headband
    g.fillStyle(0x111111, 1);
    g.fillRect(x - hr * 0.95, hy - hr * 0.15, hr * 1.9, hr * 0.38);
    g.fillStyle(0xff3b3b, 1);
    g.fillRect(x - hr * 0.9, hy - hr * 0.08, hr * 1.8, hr * 0.22);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(x - hr * 0.32, hy - hr * 0.28, hr * 0.22);

    if (highlight) {
      g.lineStyle(3.5, 0xffd200, 0.95);
      g.strokeCircle(x, y - r * 0.15, r * 1.65);
      g.lineStyle(2, 0xffe86a, 0.45);
      g.strokeCircle(x, y - r * 0.15, r * 1.85);
    }
  },
};
