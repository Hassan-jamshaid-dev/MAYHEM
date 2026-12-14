import Phaser from 'phaser';

type Vec = { x: number; y: number };

export type KothPlayerView = {
  id: string;
  displayName: string;
  color: string;
  alive: boolean;
  render: Vec;
  target: Vec;
  prev: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
  angle: number;
  role?: string;
  cooldown?: number;
};

export type KothDrawContext = {
  graphics: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  time: number;
  dt: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  arenaRadius: number;
  hillRadius: number;
  playerRadius: number;
  players: KothPlayerView[];
  localIds: Set<string>;
  onHill: Set<string>;
  impacts: Array<{ x: number; y: number; power: number; kind?: string }>;
  spawnPads: Vec[];
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  drawStick: (
    x: number,
    y: number,
    color: string,
    radius: number,
    highlight: boolean,
    squash?: number,
    flash?: number
  ) => void;
  burst: (x: number, y: number, color: number, n: number) => void;
};

type DustPuff = { x: number; y: number; life: number; max: number; r: number };
type FallAnim = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
};
type ImpactMark = { x: number; y: number; life: number };

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

function octagonPoints(cx: number, cy: number, r: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return pts;
}

/** Floating stone sky-castle King of the Hill arena. */
export class KingOfTheHillWorld {
  private dust: DustPuff[] = [];
  private falls: FallAnim[] = [];
  private marks: ImpactMark[] = [];
  private lastDash = new Map<string, boolean>();

  reset() {
    this.dust = [];
    this.falls = [];
    this.marks = [];
    this.lastDash.clear();
  }

  onFall(x: number, y: number, color: string) {
    this.falls.push({
      x,
      y,
      vx: x * 0.2,
      vy: y * 0.2 + 60,
      color,
      life: 0.85,
    });
  }

  onBump(x: number, y: number) {
    this.marks.push({ x, y, life: 0.35 });
  }

  draw(ctx: KothDrawContext) {
    const { bg, graphics: g, fx, cx, cy, time, dt, arenaRadius: R, hillRadius: H } = ctx;

    this.drawSky(bg, ctx.width, ctx.height, time);
    this.drawDistantIslands(bg, cx, cy, R, time);

    // platform shadow
    g.fillStyle(0x000000, 0.22);
    this.fillPoly(g, octagonPoints(cx, cy + 16, R * 1.02));

    // stone octagon body
    const rim = octagonPoints(cx, cy, R + 8);
    g.fillStyle(0x6a6578, 1);
    this.fillPoly(g, rim);
    g.lineStyle(4, 0x111111, 1);
    this.strokePoly(g, rim);

    const floor = octagonPoints(cx, cy, R);
    g.fillStyle(0x8b8796, 1);
    this.fillPoly(g, floor);

    // brick hatch
    g.lineStyle(1.2, 0x5c5868, 0.35);
    for (let row = -R; row < R; row += 22) {
      g.lineBetween(cx - R * 0.85, cy + row, cx + R * 0.85, cy + row);
    }
    for (let col = -R; col < R; col += 28) {
      g.lineBetween(cx + col, cy - R * 0.85, cx + col, cy + R * 0.85);
    }

    // lighter inner stone
    const inner = octagonPoints(cx, cy, R * 0.92);
    g.fillStyle(0x9a96a6, 0.55);
    this.fillPoly(g, inner);

    this.drawRails(g, cx, cy, R);
    this.drawBanners(g, cx, cy, R, time);
    this.drawSpawnPads(g, cx, cy, ctx.spawnPads, time);
    this.drawProps(g, cx, cy, R, time);
    this.drawHill(g, fx, cx, cy, H, time, ctx.onHill.size > 0);

    // fall anims
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 420 * dt;
      if (f.life <= 0) {
        this.falls.splice(i, 1);
        continue;
      }
      const a = Math.max(0, f.life / 0.85);
      g.fillStyle(hexColor(f.color), a);
      g.fillCircle(cx + f.x, cy + f.y, 10 * a);
    }

    // impact bang marks
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.marks.splice(i, 1);
        continue;
      }
      const a = m.life / 0.35;
      fx.lineStyle(2.5, 0xffffff, a);
      const s = 10 + (1 - a) * 8;
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.4;
        fx.lineBetween(
          cx + m.x + Math.cos(ang) * 4,
          cy + m.y + Math.sin(ang) * 4 - 18,
          cx + m.x + Math.cos(ang) * s,
          cy + m.y + Math.sin(ang) * s - 18
        );
      }
    }

    // players
    const active = new Set<string>();
    const sorted = [...ctx.players].sort((a, b) => a.render.y - b.render.y);
    for (const ip of sorted) {
      if (ip.role === 'respawning') continue;
      const px = cx + ip.render.x;
      const py = cy + ip.render.y;
      const speed = Math.hypot(ip.target.x - ip.prev.x, ip.target.y - ip.prev.y);
      const dashing = (ip.cooldown ?? 0) > 0.95 || speed > 14;

      if (dashing && !this.lastDash.get(ip.id)) {
        this.dust.push({ x: ip.render.x, y: ip.render.y, life: 0.4, max: 0.4, r: 12 });
      }
      this.lastDash.set(ip.id, dashing);

      if (speed > 4) {
        this.drawMotionLines(fx, ip, cx, cy);
      }
      if (speed > 2.5) {
        this.dust.push({
          x: ip.render.x - Math.cos(ip.angle) * 8,
          y: ip.render.y - Math.sin(ip.angle) * 8 + 10,
          life: 0.28,
          max: 0.28,
          r: 6 + Math.random() * 4,
        });
      }

      const onHill = ctx.onHill.has(ip.id);
      if (onHill) {
        fx.fillStyle(0xffd200, 0.2 + Math.sin(time * 8) * 0.08);
        fx.fillCircle(px, py + 4, ctx.playerRadius * 1.8);
      }

      ctx.drawStick(
        px,
        py,
        ip.color,
        ctx.playerRadius,
        ctx.localIds.has(ip.id),
        ip.squash,
        ip.hitFlash
      );
      ctx.ensureLabel(ip.id, ip.displayName, px, py - 36);
      active.add(ip.id);
    }
    ctx.hideUnusedLabels(active);

    // dust
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.dust.splice(i, 1);
        continue;
      }
      const a = (d.life / d.max) * 0.55;
      fx.fillStyle(0xffffff, a);
      fx.fillCircle(cx + d.x, cy + d.y, d.r * (1.2 - d.life / d.max));
    }

    // consume impacts for juice
    for (const hit of ctx.impacts) {
      if (hit.kind === 'fall') continue;
      this.onBump(hit.x, hit.y);
      ctx.burst(hit.x, hit.y, 0xffe86a, 6 + Math.floor((hit.power || 1) * 5));
    }
  }

  private fillPoly(g: Phaser.GameObjects.Graphics, pts: number[]) {
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fillPath();
  }

  private strokePoly(g: Phaser.GameObjects.Graphics, pts: number[]) {
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.strokePath();
  }

  private drawSky(bg: Phaser.GameObjects.Graphics, w: number, h: number, time: number) {
    bg.fillStyle(0x6ec8ff, 1);
    bg.fillRect(0, 0, w, h);
    bg.fillStyle(0x9ad8ff, 1);
    bg.fillEllipse(w * 0.5, h * 0.15, w * 1.2, h * 0.45);

    // cloud bank under arena
    bg.fillStyle(0xffffff, 0.92);
    const baseY = h * 0.72;
    for (let i = 0; i < 7; i++) {
      const x = (i / 6) * w + Math.sin(time * 0.15 + i) * 12;
      const y = baseY + Math.sin(time * 0.2 + i * 1.3) * 8;
      bg.fillEllipse(x, y, 140 + (i % 3) * 40, 48 + (i % 2) * 14);
    }
    bg.fillStyle(0xe8f4ff, 0.7);
    bg.fillEllipse(w * 0.3, baseY + 30, 200, 40);
    bg.fillEllipse(w * 0.7, baseY + 24, 220, 44);
  }

  private drawDistantIslands(
    bg: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    R: number,
    time: number
  ) {
    const islands = [
      { x: -R - 110, y: -40, s: 0.85 },
      { x: R + 100, y: -70, s: 0.7 },
      { x: -R - 40, y: 90, s: 0.55 },
      { x: R + 50, y: 100, s: 0.6 },
    ];
    for (const isl of islands) {
      const x = cx + isl.x + Math.sin(time * 0.12 + isl.x) * 3;
      const y = cy + isl.y;
      const s = isl.s;
      bg.fillStyle(0x000000, 0.15);
      bg.fillEllipse(x, y + 28 * s, 70 * s, 14 * s);
      // rock
      bg.fillStyle(0x7a7688, 1);
      bg.fillEllipse(x, y + 8 * s, 55 * s, 18 * s);
      bg.fillStyle(0x5a8f4a, 1);
      bg.fillEllipse(x, y, 48 * s, 16 * s);
      // castle keep
      bg.fillStyle(0x8a8696, 1);
      bg.fillRoundedRect(x - 14 * s, y - 36 * s, 28 * s, 36 * s, 3);
      bg.fillStyle(0x6a6578, 1);
      bg.fillRect(x - 18 * s, y - 44 * s, 10 * s, 14 * s);
      bg.fillRect(x + 8 * s, y - 48 * s, 10 * s, 18 * s);
      bg.fillStyle(0x4a8a3a, 1);
      bg.fillCircle(x - 22 * s, y - 6 * s, 8 * s);
      bg.fillCircle(x + 24 * s, y - 2 * s, 7 * s);
    }
  }

  private drawRails(g: Phaser.GameObjects.Graphics, cx: number, cy: number, R: number) {
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 - Math.PI / 8;
      const a1 = ((i + 1) / 8) * Math.PI * 2 - Math.PI / 8;
      // skip mid-edge gaps for banners (even edges)
      if (i % 2 === 0) continue;
      const x0 = cx + Math.cos(a0) * (R - 4);
      const y0 = cy + Math.sin(a0) * (R - 4);
      const x1 = cx + Math.cos(a1) * (R - 4);
      const y1 = cy + Math.sin(a1) * (R - 4);
      g.lineStyle(5, 0x5c4030, 1);
      g.lineBetween(x0, y0, x1, y1);
      g.lineStyle(2.5, 0x8b6914, 0.9);
      g.lineBetween(x0, y0 - 5, x1, y1 - 5);
      // posts
      for (let t = 0; t <= 1; t += 0.33) {
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t;
        g.fillStyle(0x4a3828, 1);
        g.fillRect(px - 2.5, py - 10, 5, 12);
      }
    }
  }

  private drawBanners(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    R: number,
    time: number
  ) {
    const colors = [0xff3b3b, 0x0095ff, 0x2ed33c, 0xffd200];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * (R + 2);
      const y = cy + Math.sin(a) * (R + 2);
      const sway = Math.sin(time * 3 + i) * 4;
      g.fillStyle(0x3a2a1a, 1);
      g.fillRect(x - 2, y - 4, 4, 10);
      g.fillStyle(colors[i], 1);
      g.fillTriangle(x, y + 6, x - 10 + sway, y + 28, x + 10 + sway * 0.5, y + 28);
      g.lineStyle(1.5, 0x111111, 0.7);
      g.strokeTriangle(x, y + 6, x - 10 + sway, y + 28, x + 10 + sway * 0.5, y + 28);
    }
  }

  private drawSpawnPads(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    pads: Vec[],
    time: number
  ) {
    for (const p of pads) {
      const x = cx + p.x;
      const y = cy + p.y;
      g.fillStyle(0x6a6578, 1);
      g.fillCircle(x, y, 28);
      g.fillStyle(0x7a7688, 1);
      g.fillCircle(x, y, 22);
      g.lineStyle(2.5, 0x4a4656, 0.9);
      g.strokeCircle(x, y, 22);
      g.fillStyle(0xffd200, 0.12 + Math.sin(time * 2) * 0.04);
      g.fillCircle(x, y, 14);
    }
  }

  private drawProps(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    R: number,
    time: number
  ) {
    const props = [
      { a: 0.55, d: R * 0.72, kind: 'crate' },
      { a: 2.0, d: R * 0.7, kind: 'barrel' },
      { a: 3.7, d: R * 0.74, kind: 'crate' },
      { a: 5.2, d: R * 0.71, kind: 'barrel' },
    ];
    for (const p of props) {
      const x = cx + Math.cos(p.a) * p.d;
      const y = cy + Math.sin(p.a) * p.d;
      if (p.kind === 'crate') {
        g.fillStyle(0x8b5a2b, 1);
        g.fillRoundedRect(x - 12, y - 10, 24, 20, 3);
        g.lineStyle(2, 0x111111, 0.8);
        g.strokeRoundedRect(x - 12, y - 10, 24, 20, 3);
        g.lineStyle(1.5, 0x5a3a18, 0.7);
        g.lineBetween(x - 12, y, x + 12, y);
      } else {
        g.fillStyle(0x6b4423, 1);
        g.fillEllipse(x, y + 6, 18, 10);
        g.fillRect(x - 9, y - 8, 18, 14);
        g.fillEllipse(x, y - 8, 18, 10);
        g.lineStyle(1.5, 0x111111, 0.7);
        g.strokeEllipse(x, y - 8, 18, 10);
      }
    }

    // corner torches
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = cx + Math.cos(a) * (R * 0.88);
      const y = cy + Math.sin(a) * (R * 0.88);
      g.fillStyle(0x6a6578, 1);
      g.fillRoundedRect(x - 6, y - 4, 12, 16, 2);
      g.fillStyle(0x4a4656, 1);
      g.fillRect(x - 3, y - 18, 6, 16);
      const flicker = 0.85 + Math.sin(time * 14 + i * 2) * 0.15;
      g.fillStyle(0xff8c00, 0.55 * flicker);
      g.fillCircle(x, y - 22, 10 * flicker);
      g.fillStyle(0xffd200, 0.9 * flicker);
      g.fillCircle(x, y - 24, 5 * flicker);
      g.fillStyle(0xffffff, 0.5);
      g.fillCircle(x - 1, y - 26, 2);
    }
  }

  private drawHill(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    H: number,
    time: number,
    contested: boolean
  ) {
    // raised pedestal
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(cx, cy + 10, H * 2.1, H * 0.55);
    g.fillStyle(0x6a6578, 1);
    g.fillCircle(cx, cy + 4, H + 10);
    g.fillStyle(0x8b8796, 1);
    g.fillCircle(cx, cy, H + 4);
    g.lineStyle(3, 0x111111, 0.85);
    g.strokeCircle(cx, cy, H + 4);

    // glowing crown ring
    const pulse = 0.55 + Math.sin(time * 4) * 0.2;
    fx.fillStyle(0xffd200, 0.18 + pulse * 0.12);
    fx.fillCircle(cx, cy, H * 1.15);
    g.lineStyle(5, 0xffd200, 0.85 + pulse * 0.15);
    g.strokeCircle(cx, cy, H * 0.78);
    g.lineStyle(2.5, 0xffe86a, 0.7);
    g.strokeCircle(cx, cy, H * 0.92);

    // crown icon
    const crownY = cy - 4;
    g.fillStyle(0xffd200, 1);
    g.fillTriangle(cx - 16, crownY + 10, cx - 10, crownY - 8, cx - 4, crownY + 10);
    g.fillTriangle(cx - 6, crownY + 10, cx, crownY - 14, cx + 6, crownY + 10);
    g.fillTriangle(cx + 4, crownY + 10, cx + 10, crownY - 8, cx + 16, crownY + 10);
    g.fillRect(cx - 16, crownY + 8, 32, 8);
    g.lineStyle(2, 0x111111, 0.9);
    g.strokeRect(cx - 16, crownY + 8, 32, 8);
    g.fillStyle(0xff3b3b, 1);
    g.fillCircle(cx, crownY - 14, 3.5);
    g.fillStyle(0x0095ff, 1);
    g.fillCircle(cx - 10, crownY - 6, 2.5);
    g.fillCircle(cx + 10, crownY - 6, 2.5);

    if (contested) {
      fx.fillStyle(0xffe86a, 0.12 + Math.sin(time * 10) * 0.06);
      fx.fillCircle(cx, cy, H * 1.35);
    }
  }

  private drawMotionLines(
    fx: Phaser.GameObjects.Graphics,
    ip: KothPlayerView,
    cx: number,
    cy: number
  ) {
    const dx = ip.target.x - ip.prev.x;
    const dy = ip.target.y - ip.prev.y;
    const ang = Math.atan2(dy, dx) + Math.PI;
    for (let i = 0; i < 4; i++) {
      const a = 0.45 - i * 0.09;
      fx.lineStyle(3.5 - i * 0.5, 0xffffff, a);
      const ox = cx + ip.render.x + Math.cos(ang) * (6 + i * 6);
      const oy = cy + ip.render.y + 8 + Math.sin(ang) * 2 + (i - 1.5) * 3;
      fx.lineBetween(ox, oy, ox + Math.cos(ang) * (12 + i * 3), oy + Math.sin(ang) * 4);
    }
  }
}
