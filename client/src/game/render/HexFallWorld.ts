import Phaser from 'phaser';
import { HEX_LAYER_COUNT, HEX_LAYER_COLORS, HEX_RADIUS, hexLayerColor } from '@mayhem/shared';

/** Reused scratch verts — never allocate hex rings in the hot path. */
const HEX_PTS: Array<{ x: number; y: number }> = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
];
const HEX_SIDE: Array<{ x: number; y: number }> = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
];
const TMP_COLOR = new Phaser.Display.Color();
const TILE_PALETTE = [...HEX_LAYER_COLORS];

export type HexFallTile = {
  key: string;
  x: number;
  y: number;
  solid: boolean;
  fallingAt: number | null;
  layer?: number;
};

export type FallingHexAnim = {
  x: number;
  y: number;
  layer: number;
  color: number;
  life: number;
  maxLife: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  shards: Array<{
    ox: number;
    oy: number;
    vx: number;
    vy: number;
    rot: number;
    spin: number;
    size: number;
    life: number;
  }>;
};

export type HexFallTrailPlayer = {
  color: string;
  trail: Array<{ x: number; y: number }>;
  target: { x: number; y: number };
  prev: { x: number; y: number };
  renderLayer: number;
};

export type HexFallProject = {
  x: number;
  y: number;
  scale: number;
  alpha: number;
};

export type HexFallDrawArgs = {
  bg: Phaser.GameObjects.Graphics;
  g: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  cx: number;
  cy: number;
  w: number;
  h: number;
  time: number;
  layerCount: number;
  hexRadius: number;
  tiles: HexFallTile[];
  falling: FallingHexAnim[];
  /** Tile keys currently occupied by living players (underfoot warn highlight). */
  occupiedKeys?: Set<string>;
};

function fillHexPts(x: number, y: number, size: number, rot = 0) {
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30) + rot;
    HEX_PTS[i].x = x + size * Math.cos(angle);
    HEX_PTS[i].y = y + size * Math.sin(angle);
  }
}

function strokeHexPath(g: Phaser.GameObjects.Graphics) {
  g.beginPath();
  g.moveTo(HEX_PTS[0].x, HEX_PTS[0].y);
  for (let i = 1; i < 6; i++) g.lineTo(HEX_PTS[i].x, HEX_PTS[i].y);
  g.closePath();
}

function fillHexPath(g: Phaser.GameObjects.Graphics) {
  strokeHexPath(g);
  g.fillPath();
}

function darken(color: number, amount: number): number {
  TMP_COLOR.setTo(
    (color >> 16) & 0xff,
    (color >> 8) & 0xff,
    color & 0xff
  );
  TMP_COLOR.darken(amount);
  return TMP_COLOR.color;
}

function lighten(color: number, amount: number): number {
  TMP_COLOR.setTo(
    (color >> 16) & 0xff,
    (color >> 8) & 0xff,
    color & 0xff
  );
  TMP_COLOR.lighten(amount);
  return TMP_COLOR.color;
}

function hexColor(c: string): number {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

/**
 * Premium sky-kingdom Hex Fall renderer.
 * Scene owns stickmen / labels; this module owns sky, arena, tiles, debris, trails.
 */
export const HexFallWorld = {
  palette(layerOrKey: number | string): number {
    if (typeof layerOrKey === 'number') return hexLayerColor(layerOrKey);
    // Legacy key hash path — prefer layer when available
    let h = 0;
    for (let i = 0; i < layerOrKey.length; i++) h = (h * 31 + layerOrKey.charCodeAt(i)) | 0;
    return TILE_PALETTE[Math.abs(h) % TILE_PALETTE.length];
  },

  layerView(layer: number, layerCount = HEX_LAYER_COUNT): { scale: number; yOff: number; alpha: number; ySquash: number } {
    const t = Phaser.Math.Clamp(layer / Math.max(1, layerCount - 1), 0, 1);
    return {
      // Stronger foreshortening so 4 rungs read as true depth
      scale: 1 - t * 0.4,
      // Bigger vertical separation between layers (matches taller 3D stack feel)
      yOff: -120 + t * 260,
      alpha: 1 - t * 0.2,
      ySquash: 0.88 - t * 0.1,
    };
  },

  worldScale(hexRadius: number): number {
    return Phaser.Math.Clamp(3.15 / Math.max(3, hexRadius), 0.52, 0.72);
  },

  project(
    cx: number,
    cy: number,
    x: number,
    y: number,
    layer: number,
    hexRadius: number,
    layerCount = HEX_LAYER_COUNT
  ): HexFallProject {
    const ws = HexFallWorld.worldScale(hexRadius);
    const view = HexFallWorld.layerView(layer, layerCount);
    return {
      x: cx + x * ws * view.scale,
      y: cy + view.yOff + y * ws * view.scale * view.ySquash,
      scale: ws * view.scale,
      alpha: view.alpha,
    };
  },

  createFalling(x: number, y: number, layer: number, color: number, size = 34): FallingHexAnim {
    const shards: FallingHexAnim['shards'] = [];
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 120;
      shards.push({
        ox: (Math.random() - 0.5) * 10,
        oy: (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 10,
        size: 5 + Math.random() * 9,
        life: 0.55 + Math.random() * 0.35,
      });
    }
    return {
      x,
      y,
      layer,
      color,
      life: 0.95,
      maxLife: 0.95,
      vy: 55 + Math.random() * 30,
      rot: (Math.random() - 0.5) * 1.2,
      spin: (Math.random() - 0.5) * 5.5,
      size,
      shards,
    };
  },

  tickFalling(falling: FallingHexAnim[], dt: number) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.life -= dt;
      f.vy += 560 * dt;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;
      for (const s of f.shards) {
        s.life -= dt;
        s.ox += s.vx * dt;
        s.oy += s.vy * dt;
        s.vy += 420 * dt;
        s.rot += s.spin * dt;
      }
      if (f.life <= 0) falling.splice(i, 1);
    }
  },

  drawSky(bg: Phaser.GameObjects.Graphics, w: number, h: number, time: number) {
    const g = bg;
    // Bright mockup sky bands
    g.fillStyle(0x7ed6ff, 1);
    g.fillRect(0, 0, w, h * 0.22);
    g.fillStyle(0x5ec8ff, 1);
    g.fillRect(0, h * 0.22, w, h * 0.26);
    g.fillStyle(0x4bb8f5, 1);
    g.fillRect(0, h * 0.48, w, h * 0.28);
    g.fillStyle(0x3aa4e8, 1);
    g.fillRect(0, h * 0.76, w, h * 0.24);

    // Warm sun from top-right (matches tile rim lighting)
    g.fillStyle(0xfff6c8, 0.28);
    g.fillCircle(w * 0.78, h * 0.1, 78);
    g.fillStyle(0xffe86a, 0.14);
    g.fillCircle(w * 0.78, h * 0.1, 130);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(w * 0.78, h * 0.1, 28);

    // Far clouds
    const far = [
      { x: 0.05, y: 0.09, s: 1.3 },
      { x: 0.32, y: 0.05, s: 1.0 },
      { x: 0.55, y: 0.11, s: 1.2 },
      { x: 0.8, y: 0.07, s: 1.05 },
      { x: 0.95, y: 0.14, s: 0.85 },
    ];
    for (const c of far) {
      const cx = ((c.x * w + time * 5.5) % (w + 140)) - 70;
      drawCloud(g, cx, c.y * h, c.s, 0.5);
    }

    // Mid clouds
    const mid = [
      { x: 0.14, y: 0.2, s: 0.9 },
      { x: 0.42, y: 0.16, s: 1.1 },
      { x: 0.7, y: 0.22, s: 0.95 },
      { x: 0.02, y: 0.3, s: 0.72 },
      { x: 0.9, y: 0.28, s: 0.78 },
    ];
    for (const c of mid) {
      const cx = c.x * w + Math.sin(time * 0.32 + c.x * 8) * 16;
      drawCloud(g, cx, c.y * h, c.s, 0.9);
    }

    // Floating grass islands
    const bob = Math.sin(time * 0.65) * 5;
    drawIsland(g, w * 0.1, h * 0.38 + bob, 0.95);
    drawIsland(g, w * 0.92, h * 0.34 - bob * 0.7, 1.1);
    drawIsland(g, w * 0.76, h * 0.5 + bob * 0.45, 0.68);
    drawIsland(g, w * 0.24, h * 0.54 - bob * 0.35, 0.55);
    drawIsland(g, w * 0.48, h * 0.62 + bob * 0.25, 0.42);

    // Soft near haze
    g.fillStyle(0xffffff, 0.1);
    g.fillEllipse(w * 0.5, h * 0.94, w * 0.78, h * 0.2);
  },

  draw(args: HexFallDrawArgs) {
    const { g, fx, cx, cy, time, layerCount, hexRadius, tiles, falling, occupiedKeys } = args;
    const ws = HexFallWorld.worldScale(hexRadius);

    drawArena(g, cx, cy, layerCount, hexRadius, time);

    // Bottom → top so upper rungs occlude
    for (let layer = layerCount - 1; layer >= 0; layer--) {
      const view = HexFallWorld.layerView(layer, layerCount);
      drawLayerRail(g, cx, cy, layer, layerCount, hexRadius, view.scale, view.yOff, view.alpha, time);

      // Soft layer shadow onto the rung below
      if (layer < layerCount - 1) {
        const below = HexFallWorld.layerView(layer + 1, layerCount);
        g.fillStyle(0x1a0a3a, 0.1 * view.alpha);
        g.fillEllipse(cx, cy + below.yOff - 8 * ws, 220 * ws * below.scale, 70 * ws * below.scale);
      }

      const layerTiles: HexFallTile[] = [];
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        if (t.solid && (t.layer ?? 0) === layer) layerTiles.push(t);
      }
      layerTiles.sort((a, b) => a.y - b.y);

      for (let i = 0; i < layerTiles.length; i++) {
        const t = layerTiles[i];
        const warn = !!t.fallingAt;
        const occupied = occupiedKeys?.has(t.key) ?? false;
        const drop = warn ? Math.sin(time * 26) * 3.2 : 0;
        const p = HexFallWorld.project(cx, cy, t.x, t.y + drop / ws, layer, hexRadius, layerCount);
        const base = HexFallWorld.palette(t.layer ?? 0);
        const pulse = warn ? 0.55 + Math.sin(time * 18) * 0.4 : occupied ? 0.25 : 0;
        const pop = warn ? 0.55 + Math.sin(time * 20) * 0.45 : 0;
        const alpha = (warn ? 0.72 + Math.sin(time * 15) * 0.22 : 1) * p.alpha;
        const face = warn ? lighten(base, 22) : occupied ? lighten(base, 18) : base;
        // Near edge-to-edge fill (~HEX_TILE_FILL 1.0)
        const hexSize = 38 * p.scale;
        drawPremiumHex(g, p.x, p.y, hexSize, face, alpha, pop, pulse, warn, layer === layerCount - 1, time);
        if (warn) drawWarnFx(fx, p.x, p.y, hexSize, pulse, time);
      }
    }

    drawFallingDebris(g, fx, cx, cy, hexRadius, layerCount, falling, time);
  },

  drawPlayerMotion(
    fx: Phaser.GameObjects.Graphics,
    ip: HexFallTrailPlayer,
    cx: number,
    cy: number,
    hexRadius: number,
    layerCount = HEX_LAYER_COUNT
  ) {
    drawTrailsProjected(fx, ip, cx, cy, hexRadius, layerCount);
    drawMotionSwoosh(fx, ip, cx, cy, hexRadius, layerCount);
  },
};

function drawCloud(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s: number, alpha: number) {
  g.fillStyle(0xffffff, alpha);
  g.fillCircle(cx, cy, 17 * s);
  g.fillCircle(cx + 22 * s, cy + 2, 24 * s);
  g.fillCircle(cx + 46 * s, cy, 16 * s);
  g.fillCircle(cx + 14 * s, cy - 12 * s, 15 * s);
  g.fillCircle(cx + 32 * s, cy - 9 * s, 13 * s);
  g.fillStyle(0xd4eefc, alpha * 0.35);
  g.fillEllipse(cx + 22 * s, cy + 11 * s, 42 * s, 9 * s);
}

function drawIsland(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number) {
  const s = scale;
  g.fillStyle(0x6a5040, 0.7);
  g.fillTriangle(x - 12 * s, y + 8 * s, x - 4 * s, y + 42 * s, x + 8 * s, y + 10 * s);
  g.fillTriangle(x + 6 * s, y + 10 * s, x + 16 * s, y + 36 * s, x + 22 * s, y + 8 * s);
  g.fillStyle(0x8b7355, 0.92);
  g.fillEllipse(x, y + 12 * s, 68 * s, 22 * s);
  g.fillStyle(0xa88868, 0.95);
  g.fillEllipse(x, y + 3 * s, 60 * s, 18 * s);
  g.fillStyle(0x3ddc78, 1);
  g.fillEllipse(x, y - 7 * s, 58 * s, 15 * s);
  g.fillStyle(0x5aee94, 0.75);
  g.fillEllipse(x - 8 * s, y - 11 * s, 30 * s, 8 * s);
  g.fillStyle(0x2a9c4a, 1);
  g.fillTriangle(x - 20 * s, y - 8 * s, x - 12 * s, y - 36 * s, x - 4 * s, y - 8 * s);
  g.fillTriangle(x + 4 * s, y - 6 * s, x + 12 * s, y - 32 * s, x + 20 * s, y - 6 * s);
  g.fillStyle(0x1e7a38, 1);
  g.fillTriangle(x - 8 * s, y - 8 * s, x - 1 * s, y - 28 * s, x + 6 * s, y - 8 * s);
  // Tiny purple pillar on island
  g.fillStyle(0x7a4aaa, 1);
  g.fillRoundedRect(x + 16 * s, y - 30 * s, 11 * s, 30 * s, 3);
  g.fillStyle(0xffd200, 1);
  g.fillRoundedRect(x + 13 * s, y - 34 * s, 17 * s, 7 * s, 3);
}

function drawArena(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  layerCount: number,
  hexRadius: number,
  time: number
) {
  const ws = HexFallWorld.worldScale(hexRadius);
  const bottom = HexFallWorld.layerView(layerCount - 1, layerCount);
  const top = HexFallWorld.layerView(0, layerCount);

  // Soft cloud void under the stack
  g.fillStyle(0x2f8fd0, 0.28);
  g.fillCircle(cx, cy + bottom.yOff + 55 * ws, 270 * ws);
  g.fillStyle(0xffffff, 0.1);
  g.fillEllipse(cx, cy + bottom.yOff + 62 * ws, 320 * ws, 110 * ws);
  g.fillStyle(0x1a5a90, 0.12);
  g.fillEllipse(cx, cy + bottom.yOff + 90 * ws, 240 * ws, 50 * ws);

  // Thick purple support pillars descending into clouds
  const deepPillars = [
    { x: -0.55, y: 0.15 },
    { x: 0.55, y: 0.15 },
    { x: -0.28, y: 0.35 },
    { x: 0.28, y: 0.35 },
  ];
  for (const dp of deepPillars) {
    const px = cx + dp.x * 420 * ws;
    const py = cy + bottom.yOff + 20 * ws;
    const ph = 120 * ws + (bottom.yOff - top.yOff) * 0.55;
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(px - 16 * ws + 4, py - 40 * ws + 6, 32 * ws, ph, 10 * ws);
    g.fillStyle(0x5a2a8a, 1);
    g.fillRoundedRect(px - 16 * ws, py - 40 * ws, 32 * ws, ph, 10 * ws);
    g.lineStyle(3, 0x111111, 0.85);
    g.strokeRoundedRect(px - 16 * ws, py - 40 * ws, 32 * ws, ph, 10 * ws);
    g.fillStyle(0x8e2de2, 0.85);
    g.fillRoundedRect(px - 10 * ws, py - 34 * ws, 10 * ws, ph - 16 * ws, 5 * ws);
    g.fillStyle(0xc9a0ff, 0.35);
    g.fillRoundedRect(px - 8 * ws, py - 32 * ws, 5 * ws, ph * 0.45, 3 * ws);
  }

  // Rear stone arch (far end of arena)
  const archY = cy + top.yOff;
  g.fillStyle(0x4a2a6a, 1);
  g.fillRoundedRect(cx - 78 * ws, archY - 210 * ws, 42 * ws, 140 * ws, 12 * ws);
  g.fillRoundedRect(cx + 36 * ws, archY - 210 * ws, 42 * ws, 140 * ws, 12 * ws);
  g.fillStyle(0x7a54a0, 1);
  g.fillRoundedRect(cx - 72 * ws, archY - 204 * ws, 16 * ws, 126 * ws, 7 * ws);
  g.fillRoundedRect(cx + 54 * ws, archY - 204 * ws, 16 * ws, 126 * ws, 7 * ws);
  g.lineStyle(3.5, 0x111111, 1);
  g.strokeRoundedRect(cx - 78 * ws, archY - 210 * ws, 42 * ws, 140 * ws, 12 * ws);
  g.strokeRoundedRect(cx + 36 * ws, archY - 210 * ws, 42 * ws, 140 * ws, 12 * ws);

  // Arch lintel with gold trim
  g.fillStyle(0x8e2de2, 1);
  g.fillRoundedRect(cx - 88 * ws, archY - 232 * ws, 176 * ws, 42 * ws, 16 * ws);
  g.lineStyle(4, 0x111111, 1);
  g.strokeRoundedRect(cx - 88 * ws, archY - 232 * ws, 176 * ws, 42 * ws, 16 * ws);
  g.fillStyle(0xffd200, 0.9);
  g.fillRoundedRect(cx - 82 * ws, archY - 228 * ws, 164 * ws, 8 * ws, 4 * ws);
  g.fillStyle(0xffffff, 0.25);
  g.fillRoundedRect(cx - 74 * ws, archY - 226 * ws, 148 * ws, 5 * ws, 3 * ws);
  g.fillStyle(0x5a2a8a, 1);
  g.fillRoundedRect(cx - 52 * ws, archY - 208 * ws, 104 * ws, 16 * ws, 7 * ws);

  // Glowing golden crown
  const bob = Math.sin(time * 2.1) * 7;
  g.fillStyle(0xffe86a, 0.22);
  g.fillCircle(cx, archY - 268 * ws + bob, 46 * ws);
  g.fillStyle(0xffd200, 0.12);
  g.fillCircle(cx, archY - 268 * ws + bob, 68 * ws);
  drawCrown(g, cx, archY - 262 * ws + bob, 1.35 * ws);

  // Outer frame pillars + banners
  const pillars = [
    { x: cx - 300 * ws, y: cy + top.yOff + 8 },
    { x: cx + 300 * ws, y: cy + top.yOff + 8 },
    { x: cx - 260 * ws, y: cy + bottom.yOff + 36 * ws },
    { x: cx + 260 * ws, y: cy + bottom.yOff + 36 * ws },
  ];
  for (const p of pillars) {
    const ph = 160 * ws + (bottom.yOff - top.yOff) * 0.38;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(p.x - 15 * ws + 3, p.y - 95 * ws + 5, 30 * ws, ph, 8 * ws);
    g.fillStyle(0x6b3a9a, 1);
    g.lineStyle(3.2, 0x111111, 1);
    g.fillRoundedRect(p.x - 15 * ws, p.y - 95 * ws, 30 * ws, ph, 8 * ws);
    g.strokeRoundedRect(p.x - 15 * ws, p.y - 95 * ws, 30 * ws, ph, 8 * ws);
    g.fillStyle(0xa070d0, 1);
    g.fillRoundedRect(p.x - 10 * ws, p.y - 90 * ws, 10 * ws, ph - 12 * ws, 5 * ws);
    g.fillStyle(0xffd200, 1);
    g.fillRoundedRect(p.x - 24 * ws, p.y - 106 * ws, 48 * ws, 16 * ws, 6 * ws);
    g.strokeRoundedRect(p.x - 24 * ws, p.y - 106 * ws, 48 * ws, 16 * ws, 6 * ws);

    // Purple banner + crown
    g.fillStyle(0x8e2de2, 1);
    g.fillRoundedRect(p.x - 2 * ws, p.y - 74 * ws, 26 * ws, 54 * ws, 6 * ws);
    g.lineStyle(2.8, 0x111111, 1);
    g.strokeRoundedRect(p.x - 2 * ws, p.y - 74 * ws, 26 * ws, 54 * ws, 6 * ws);
    g.fillStyle(0x5a1aa8, 1);
    g.fillTriangle(
      p.x - 2 * ws,
      p.y - 20 * ws,
      p.x + 11 * ws,
      p.y - 6 * ws,
      p.x + 24 * ws,
      p.y - 20 * ws
    );
    g.fillStyle(0xffd200, 1);
    g.fillTriangle(
      p.x + 11 * ws,
      p.y - 66 * ws,
      p.x + 5 * ws,
      p.y - 52 * ws,
      p.x + 17 * ws,
      p.y - 52 * ws
    );
    g.fillRect(p.x + 6 * ws, p.y - 52 * ws, 10 * ws, 8 * ws);
    g.fillStyle(0xff8c00, 1);
    g.fillCircle(p.x + 11 * ws, p.y - 66 * ws, 2.4 * ws);
  }
}

function drawLayerRail(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  layer: number,
  layerCount: number,
  hexRadius: number,
  scale: number,
  yOff: number,
  alpha: number,
  time: number
) {
  const ws = HexFallWorld.worldScale(hexRadius);
  const s = ws * scale;
  const ox = cx;
  const oy = cy + yOff;
  const rw = 275 * s;
  const rh = 195 * s;

  // Soft platform plate shadow
  g.fillStyle(0x1a0840, 0.12 * alpha);
  g.fillEllipse(ox, oy + 18 * s, rw * 1.85, rh * 1.35);

  // Golden outer rail
  g.lineStyle(12 * s, 0x111111, 0.2 * alpha);
  g.strokeRoundedRect(ox - rw, oy - rh * 0.92, rw * 2, rh * 1.84, 48 * s);
  g.lineStyle(9 * s, 0xffd200, 0.95 * alpha);
  g.strokeRoundedRect(ox - rw + 3 * s, oy - rh * 0.92 + 3 * s, rw * 2 - 6 * s, rh * 1.84 - 6 * s, 46 * s);
  g.lineStyle(3.5 * s, 0xfff0a0, 0.55 * alpha);
  g.strokeRoundedRect(ox - rw + 8 * s, oy - rh * 0.92 + 8 * s, rw * 2 - 16 * s, rh * 1.84 - 16 * s, 42 * s);

  // Inner purple rail
  g.lineStyle(5.5 * s, 0x8e2de2, 0.92 * alpha);
  g.strokeRoundedRect(ox - rw + 16 * s, oy - rh * 0.92 + 16 * s, rw * 2 - 32 * s, rh * 1.84 - 32 * s, 36 * s);

  // Purple posts along the rail
  const posts = [-0.85, -0.55, -0.25, 0.25, 0.55, 0.85];
  for (const px of posts) {
    const x = ox + rw * px;
    const topY = oy - rh * 0.92;
    const botY = oy + rh * 0.92;
    g.fillStyle(0x6b2aaa, alpha);
    g.fillRoundedRect(x - 5 * s, topY - 4 * s, 10 * s, 18 * s, 3 * s);
    g.fillRoundedRect(x - 5 * s, botY - 14 * s, 10 * s, 18 * s, 3 * s);
    g.fillStyle(0xffd200, alpha);
    g.fillCircle(x, topY + 4 * s, 4.2 * s);
    g.fillCircle(x, botY - 6 * s, 4.2 * s);
  }

  // Connecting shafts to rung above
  if (layer > 0) {
    const above = HexFallWorld.layerView(layer - 1, layerCount);
    const topY = cy + above.yOff + rh * 0.5;
    const botY = oy - rh * 0.5;
    const shafts = [-0.7, -0.28, 0.28, 0.7];
    for (const px of shafts) {
      const x = ox + rw * px * 0.9;
      g.fillStyle(0x5a2a8a, 0.6 * alpha);
      g.fillRect(x - 6 * s, topY, 12 * s, Math.max(8, botY - topY));
      g.fillStyle(0xa070d0, 0.4 * alpha);
      g.fillRect(x - 3 * s, topY, 5 * s, Math.max(8, botY - topY));
    }
  }

  // Subtle rail shimmer
  const shimmer = 0.08 + Math.sin(time * 1.4 + layer) * 0.04;
  g.lineStyle(2 * s, 0xffffff, shimmer * alpha);
  g.strokeRoundedRect(ox - rw + 22 * s, oy - rh * 0.92 + 22 * s, rw * 2 - 44 * s, rh * 1.84 - 44 * s, 30 * s);
}

/**
 * Thick bevelled glossy plastic hex with rim light + optional support pillar.
 */
function drawPremiumHex(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  color: number,
  alpha: number,
  pop: number,
  glow: number,
  warn: boolean,
  withPillar: boolean,
  time: number
) {
  const s = size * (1 + pop * 0.12);
  const depth = Math.max(7, s * 0.32);

  // Support pillar into clouds (bottom rung only)
  if (withPillar && alpha > 0.45) {
    g.fillStyle(0x5a2a8a, 0.5 * alpha);
    g.fillRoundedRect(x - 6, y + s * 0.5, 12, 58, 4);
    g.fillStyle(0xa070d0, 0.35 * alpha);
    g.fillRoundedRect(x - 3.5, y + s * 0.5, 5, 58, 3);
  }

  // Soft ambient shadow
  g.fillStyle(0x000000, alpha * 0.3);
  fillHexPts(x + 2, y + depth + 5, s * 1.02);
  fillHexPath(g);

  // Deep underside slab
  const deep = darken(color, 48);
  fillHexPts(x, y + depth, s);
  g.fillStyle(deep, alpha);
  fillHexPath(g);

  // Side facets (extruded walls) — left darker, right mid
  const mid = darken(color, 22);
  const sideL = darken(color, 38);
  const sideR = darken(color, 14);
  fillHexPts(x, y, s);
  // SE / SW walls
  drawSideWall(g, 1, 2, depth, sideR, alpha);
  drawSideWall(g, 2, 3, depth, sideL, alpha);
  drawSideWall(g, 3, 4, depth, mid, alpha);

  // Mid bevel strip
  fillHexPts(x, y + depth * 0.42, s);
  g.fillStyle(mid, alpha);
  fillHexPath(g);

  // Top face
  fillHexPts(x, y, s);
  g.fillStyle(color, alpha);
  fillHexPath(g);
  g.lineStyle(3.6, 0x111111, alpha);
  strokeHexPath(g);
  g.strokePath();

  // Inner rounded inset (plastic "jelly" edge)
  if (alpha > 0.35) {
    fillHexPts(x, y, s * 0.86);
    g.fillStyle(lighten(color, 8), alpha * 0.35);
    fillHexPath(g);
  }

  // Bright rim light on NW–NE edges (sun from top-right)
  if (alpha > 0.4) {
    fillHexPts(x, y, s);
    const bright = lighten(color, 32);
    g.lineStyle(2.8, bright, 0.7 * alpha);
    g.beginPath();
    g.moveTo(HEX_PTS[5].x, HEX_PTS[5].y);
    g.lineTo(HEX_PTS[0].x, HEX_PTS[0].y);
    g.lineTo(HEX_PTS[1].x, HEX_PTS[1].y);
    g.strokePath();
    g.lineStyle(1.6, 0xffffff, 0.4 * alpha);
    g.beginPath();
    g.moveTo(HEX_PTS[0].x, HEX_PTS[0].y - 0.5);
    g.lineTo(HEX_PTS[1].x, HEX_PTS[1].y - 0.5);
    g.strokePath();
  }

  // Warning / occupied glow wash
  if (glow > 0 && alpha > 0.25) {
    fillHexPts(x, y, s);
    g.lineStyle(5.5, 0xffe86a, glow * alpha);
    strokeHexPath(g);
    g.strokePath();
    g.fillStyle(0xffe86a, 0.14 * glow * alpha);
    fillHexPath(g);
  }

  // Dual glossy sheen
  if (alpha > 0.4) {
    g.fillStyle(0xffffff, 0.38 * alpha);
    g.fillEllipse(x - s * 0.16, y - s * 0.3, s * 0.62, s * 0.28);
    g.fillStyle(0xffffff, 0.16 * alpha);
    g.fillCircle(x + s * 0.24, y + s * 0.14, s * 0.16);
    g.fillStyle(0xffffff, 0.08 * alpha);
    g.fillEllipse(x, y + s * 0.05, s * 0.7, s * 0.2);
  }

  // Crack marks when warning
  if (warn && alpha > 0.4) {
    const crackA = 0.45 + Math.sin(time * 22) * 0.25;
    g.lineStyle(2.2, 0x111111, crackA * alpha);
    g.lineBetween(x - s * 0.35, y - s * 0.1, x + s * 0.1, y + s * 0.25);
    g.lineBetween(x + s * 0.05, y - s * 0.3, x + s * 0.32, y + s * 0.05);
    g.lineBetween(x - s * 0.15, y + s * 0.05, x - s * 0.4, y + s * 0.28);
    g.lineStyle(1.4, 0xffe86a, crackA * 0.7 * alpha);
    g.lineBetween(x - s * 0.32, y - s * 0.08, x + s * 0.06, y + s * 0.2);
  }
}

function drawSideWall(
  g: Phaser.GameObjects.Graphics,
  i0: number,
  i1: number,
  depth: number,
  color: number,
  alpha: number
) {
  HEX_SIDE[0].x = HEX_PTS[i0].x;
  HEX_SIDE[0].y = HEX_PTS[i0].y;
  HEX_SIDE[1].x = HEX_PTS[i1].x;
  HEX_SIDE[1].y = HEX_PTS[i1].y;
  HEX_SIDE[2].x = HEX_PTS[i1].x;
  HEX_SIDE[2].y = HEX_PTS[i1].y + depth;
  HEX_SIDE[3].x = HEX_PTS[i0].x;
  HEX_SIDE[3].y = HEX_PTS[i0].y + depth;
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(HEX_SIDE[0].x, HEX_SIDE[0].y);
  g.lineTo(HEX_SIDE[1].x, HEX_SIDE[1].y);
  g.lineTo(HEX_SIDE[2].x, HEX_SIDE[2].y);
  g.lineTo(HEX_SIDE[3].x, HEX_SIDE[3].y);
  g.closePath();
  g.fillPath();
}

function drawWarnFx(
  fx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  pulse: number,
  time: number
) {
  // Radiating speed-line ticks
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + time * 3;
    const r0 = size * (1.05 + pulse * 0.15);
    const r1 = size * (1.35 + pulse * 0.35);
    fx.lineStyle(2.4, 0xffe86a, 0.35 + pulse * 0.35);
    fx.lineBetween(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.75, x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.75);
  }
  fx.fillStyle(0xff8c00, 0.08 + pulse * 0.08);
  fx.fillCircle(x, y, size * 1.15);
}

function drawFallingDebris(
  g: Phaser.GameObjects.Graphics,
  fx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  hexRadius: number,
  layerCount: number,
  falling: FallingHexAnim[],
  _time: number
) {
  for (let i = 0; i < falling.length; i++) {
    const f = falling[i];
    const a = Math.max(0, f.life / f.maxLife);
    const p = HexFallWorld.project(cx, cy, f.x, f.y, f.layer, hexRadius, layerCount);
    const fallExtra = (f.maxLife - f.life) * 85;
    const sx = p.x;
    const sy = p.y + fallExtra;

    // Main tumbling hex
    drawPremiumHex(
      g,
      sx,
      sy,
      f.size * p.scale * (0.65 + a * 0.35),
      f.color,
      a * 0.92 * p.alpha,
      0,
      0,
      false,
      false,
      0
    );
    // Fake rotation via offset sheen streaks
    fx.lineStyle(2.5 * p.scale, 0xffffff, a * 0.4 * p.alpha);
    const ang = f.rot;
    fx.lineBetween(
      sx + Math.cos(ang) * 8 * p.scale,
      sy + Math.sin(ang) * 5 * p.scale,
      sx + Math.cos(ang + 0.8) * 16 * p.scale,
      sy + Math.sin(ang + 0.8) * 10 * p.scale
    );

    // Shard particles
    for (let j = 0; j < f.shards.length; j++) {
      const sh = f.shards[j];
      if (sh.life <= 0) continue;
      const sa = Math.max(0, sh.life / 0.7);
      const px = sx + sh.ox * p.scale;
      const py = sy + sh.oy * p.scale;
      g.fillStyle(f.color, sa * 0.9 * p.alpha);
      g.fillTriangle(
        px + Math.cos(sh.rot) * sh.size * p.scale,
        py + Math.sin(sh.rot) * sh.size * 0.6 * p.scale,
        px + Math.cos(sh.rot + 2.2) * sh.size * 0.7 * p.scale,
        py + Math.sin(sh.rot + 2.2) * sh.size * 0.5 * p.scale,
        px + Math.cos(sh.rot + 4.1) * sh.size * 0.6 * p.scale,
        py + Math.sin(sh.rot + 4.1) * sh.size * 0.45 * p.scale
      );
      g.fillStyle(0xffe86a, sa * 0.35 * p.alpha);
      g.fillCircle(px, py, 2.2 * p.scale);
    }

    // Dust puff trail
    fx.fillStyle(0xffffff, a * 0.15 * p.alpha);
    fx.fillCircle(sx, sy - 10 * p.scale, 10 * p.scale * a);
    fx.fillStyle(lighten(f.color, 20), a * 0.2 * p.alpha);
    fx.fillCircle(sx + 6 * p.scale, sy + 14 * p.scale, 6 * p.scale);
  }
}

function drawCrown(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number) {
  const s = scale;
  g.fillStyle(0xffd200, 1);
  g.lineStyle(3.2, 0x111111, 1);
  const pts = [
    { x: x - 24 * s, y: y + 12 * s },
    { x: x - 17 * s, y: y - 10 * s },
    { x: x - 7 * s, y: y + 2 * s },
    { x: x, y: y - 16 * s },
    { x: x + 7 * s, y: y + 2 * s },
    { x: x + 17 * s, y: y - 10 * s },
    { x: x + 24 * s, y: y + 12 * s },
  ];
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
  g.fillPath();
  g.strokePath();
  g.fillStyle(0xfff0a0, 0.55);
  g.fillEllipse(x, y + 2 * s, 28 * s, 8 * s);
  g.fillStyle(0xff8c00, 1);
  g.fillCircle(x - 17 * s, y - 10 * s, 3.4 * s);
  g.fillCircle(x, y - 16 * s, 3.8 * s);
  g.fillCircle(x + 17 * s, y - 10 * s, 3.4 * s);
  g.fillStyle(0xffe86a, 0.3);
  g.fillCircle(x, y, 30 * s);
}

function drawTrailsProjected(
  fx: Phaser.GameObjects.Graphics,
  ip: HexFallTrailPlayer,
  cx: number,
  cy: number,
  hexRadius: number,
  layerCount: number
) {
  if (ip.trail.length < 2) return;
  const col = hexColor(ip.color);
  for (let i = 0; i < ip.trail.length; i++) {
    const t = ip.trail[i];
    const a = (i / ip.trail.length) * 0.4;
    const p = HexFallWorld.project(cx, cy, t.x, t.y, ip.renderLayer, hexRadius, layerCount);
    fx.fillStyle(col, a * p.alpha);
    fx.fillCircle(p.x, p.y, (4.5 + i * 0.45) * p.scale);
  }
}

function drawMotionSwoosh(
  fx: Phaser.GameObjects.Graphics,
  ip: HexFallTrailPlayer,
  cx: number,
  cy: number,
  hexRadius: number,
  layerCount: number
) {
  const dx = ip.target.x - ip.prev.x;
  const dy = ip.target.y - ip.prev.y;
  const speed = Math.hypot(dx, dy);
  if (speed < 3 || ip.trail.length < 3) return;
  const n = Math.min(7, ip.trail.length);
  const ang = Math.atan2(dy, dx) + Math.PI;
  for (let i = 0; i < n; i++) {
    const t = ip.trail[ip.trail.length - 1 - i];
    if (!t) continue;
    const a = 0.62 - i * 0.08;
    const p = HexFallWorld.project(cx, cy, t.x, t.y, ip.renderLayer, hexRadius, layerCount);
    const len = (16 + i * 4.5) * p.scale;
    const sx = p.x + Math.cos(ang) * (8 + i * 5.5) * p.scale;
    const sy = p.y + 13 * p.scale + Math.sin(ang) * 2 * p.scale;
    fx.lineStyle((4.6 - i * 0.45) * p.scale, 0xffffff, a * p.alpha);
    fx.lineBetween(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len * 0.35);
    fx.lineStyle(2.4 * p.scale, 0xffffff, a * 0.5 * p.alpha);
    fx.lineBetween(
      sx + Math.sin(ang) * 5.5 * p.scale,
      sy - 4 * p.scale,
      sx + Math.cos(ang) * (len * 0.72) + Math.sin(ang) * 5.5 * p.scale,
      sy - 4 * p.scale + Math.sin(ang) * len * 0.22
    );
  }
}
