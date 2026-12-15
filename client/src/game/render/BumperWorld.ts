import Phaser from 'phaser';

type Vec = { x: number; y: number };

type BumperPlayer = {
  id: string;
  displayName: string;
  color: string;
  alive: boolean;
  render: Vec;
  target: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
  angle: number;
};

export type BumperDrawContext = {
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
  players: BumperPlayer[];
  localIds: Set<string>;
  impacts: Array<{ x: number; y: number; power: number }>;
  winnerId?: string | null;
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  drawTrails: (ip: BumperPlayer, ox: number, oy: number) => void;
  burst: (x: number, y: number, color: number, n: number) => void;
};

type FallAnim = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  color: string;
  life: number;
};

type Confetti = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
  size: number;
};

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

/** Amusement-park bumper arena, glossy cars, fall FX, winner confetti. */
export class BumperWorld {
  private falls: FallAnim[] = [];
  private confetti: Confetti[] = [];
  private knownAlive = new Map<string, boolean>();
  private celebratedWinner: string | null = null;

  reset() {
    this.falls = [];
    this.confetti = [];
    this.knownAlive.clear();
    this.celebratedWinner = null;
  }

  onElim(id: string, x: number, y: number, color: string, angle: number) {
    this.falls.push({
      id,
      x,
      y,
      vx: x * 0.35,
      vy: y * 0.35 + 40,
      angle,
      color,
      life: 1.1,
    });
  }

  celebrate(cx: number, cy: number) {
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 220;
      this.confetti.push({
        x: cx,
        y: cy - 40,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        life: 1.2 + Math.random() * 0.8,
        color: [0xffd200, 0xff3b3b, 0x0095ff, 0x2ed33c, 0xff6bcb, 0xffffff][i % 6],
        size: 4 + Math.random() * 5,
      });
    }
  }

  draw(ctx: BumperDrawContext) {
    const { graphics: g, fx, bg, cx, cy, arenaRadius: radius, time, dt } = ctx;

    // sky + carnival ground
    bg.fillStyle(0x5ec8ff, 1);
    bg.fillRect(0, 0, ctx.width, ctx.height);
    bg.fillStyle(0x9ad8ff, 0.7);
    bg.fillEllipse(ctx.width * 0.5, ctx.height * 0.18, ctx.width * 1.1, ctx.height * 0.4);
    bg.fillStyle(0xff9f1a, 0.4);
    bg.fillRect(0, ctx.height * 0.58, ctx.width, ctx.height * 0.42);
    bg.fillStyle(0xffb84a, 0.25);
    bg.fillEllipse(ctx.width * 0.5, ctx.height * 0.72, ctx.width * 0.9, 80);

    // fixed carnival skyline (not orbiting blobs)
    const skyline = [
      { x: cx - radius - 95, y: cy - 10, kind: 'tent' as const, scale: 1.15 },
      { x: cx + radius + 90, y: cy - 20, kind: 'wheel' as const, scale: 1.2 },
      { x: cx - radius - 40, y: cy + radius * 0.55, kind: 'booth' as const, scale: 1 },
      { x: cx + radius + 35, y: cy + radius * 0.5, kind: 'tent' as const, scale: 0.95 },
      { x: cx - 20, y: cy - radius - 70, kind: 'booth' as const, scale: 0.85 },
      { x: cx + 70, y: cy - radius - 55, kind: 'tent' as const, scale: 0.8 },
    ];
    for (const p of skyline) {
      const x = p.x + Math.sin(time * 0.3 + p.x * 0.01) * 2;
      const y = p.y;
      const s = p.scale;
      if (p.kind === 'tent') {
        bg.fillStyle(0x000000, 0.2);
        bg.fillEllipse(x, y + 12 * s, 36 * s, 8 * s);
        bg.fillStyle(0xff3b3b, 1);
        bg.fillTriangle(x, y - 44 * s, x - 28 * s, y + 10 * s, x + 28 * s, y + 10 * s);
        bg.fillStyle(0xffffff, 1);
        bg.fillTriangle(x, y - 44 * s, x - 10 * s, y + 10 * s, x + 10 * s, y + 10 * s);
        bg.fillStyle(0xffd200, 1);
        bg.fillTriangle(x, y - 44 * s, x - 4 * s, y + 10 * s, x + 4 * s, y + 10 * s);
        bg.lineStyle(2.5, 0x111111, 0.85);
        bg.lineBetween(x, y - 44 * s, x - 28 * s, y + 10 * s);
        bg.lineBetween(x, y - 44 * s, x + 28 * s, y + 10 * s);
      } else if (p.kind === 'wheel') {
        const wy = y - 8 * s;
        bg.fillStyle(0x000000, 0.2);
        bg.fillEllipse(x, y + 18 * s, 30 * s, 8 * s);
        bg.lineStyle(4, 0x111111, 0.9);
        bg.strokeCircle(x, wy, 26 * s);
        bg.lineStyle(3, 0xffd200, 0.95);
        bg.strokeCircle(x, wy, 18 * s);
        bg.lineStyle(2, 0xff3b3b, 0.8);
        bg.strokeCircle(x, wy, 10 * s);
        const spin = time * 1.2;
        for (let i = 0; i < 8; i++) {
          const a = spin + (i / 8) * Math.PI * 2;
          bg.lineStyle(2, 0x111111, 0.7);
          bg.lineBetween(x, wy, x + Math.cos(a) * 24 * s, wy + Math.sin(a) * 24 * s);
          bg.fillStyle(0xff6bcb, 1);
          bg.fillCircle(x + Math.cos(a) * 24 * s, wy + Math.sin(a) * 24 * s, 3.5 * s);
        }
        bg.fillStyle(0xffe86a, 1);
        bg.fillCircle(x, wy, 5 * s);
      } else {
        bg.fillStyle(0x8e2de2, 1);
        bg.fillRoundedRect(x - 20 * s, y - 22 * s, 40 * s, 34 * s, 6);
        bg.fillStyle(0xffe86a, 1);
        bg.fillRect(x - 12 * s, y - 12 * s, 24 * s, 12 * s);
        bg.lineStyle(2.5, 0x111111, 0.85);
        bg.strokeRoundedRect(x - 20 * s, y - 22 * s, 40 * s, 34 * s, 6);
        // string lights
        for (let i = 0; i < 5; i++) {
          bg.fillStyle([0xff3b3b, 0xffd200, 0x2ed33c, 0x0095ff, 0xff6bcb][i], 0.9);
          bg.fillCircle(x - 14 * s + i * 7 * s, y - 26 * s, 2.5 * s);
        }
      }
    }

    // oily carnival platform
    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(cx, cy + 18, radius * 2.05, radius * 0.35);
    g.fillStyle(0xffd200, 0.6);
    g.fillCircle(cx, cy, radius + 12);
    g.lineStyle(10, 0x111111, 1);
    g.strokeCircle(cx, cy, radius + 12);
    g.fillStyle(0xfff3a0, 0.95);
    g.fillCircle(cx, cy, radius);
    // oily sheen wedges
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + time * 0.08;
      const a1 = a0 + Math.PI / 10;
      g.fillStyle(0xffffff, i % 2 === 0 ? 0.08 : 0.04);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, radius - 8, a0, a1, false);
      g.closePath();
      g.fillPath();
    }
    // chevron danger band
    g.lineStyle(10, 0xff3b3b, 0.55);
    g.strokeCircle(cx, cy, radius - 2);
    g.lineStyle(5, 0xff6a3b, 0.85);
    g.strokeCircle(cx, cy, radius - 2);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      if (i % 2 === 0) {
        g.lineStyle(3, 0xffffff, 0.35);
        const r0 = radius - 10;
        const r1 = radius + 2;
        g.lineBetween(
          cx + Math.cos(a) * r0,
          cy + Math.sin(a) * r0,
          cx + Math.cos(a) * r1,
          cy + Math.sin(a) * r1
        );
      }
    }
    g.lineStyle(4, 0x8e2de2, 0.7);
    g.strokeCircle(cx, cy, radius - 20);
    g.lineStyle(2.5, 0x111111, 0.25);
    g.strokeCircle(cx, cy, radius - 52);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + time * 0.12;
      g.fillStyle(0x8e2de2, 0.2);
      g.fillCircle(cx + Math.cos(a) * radius * 0.38, cy + Math.sin(a) * radius * 0.38, 3.5);
    }

    for (const hit of ctx.impacts) {
      const power = Math.max(0.4, hit.power);
      ctx.burst(hit.x, hit.y, 0xffe86a, 12 + Math.floor(power * 14));
      fx.fillStyle(0xffffff, 0.45 * power);
      fx.fillCircle(cx + hit.x, cy + hit.y, 14 + power * 22);
      fx.fillStyle(0xffd200, 0.3 * power);
      fx.fillCircle(cx + hit.x, cy + hit.y, 8 + power * 12);
      // impact lines
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time;
        fx.lineStyle(3, 0xffffff, 0.5 * power);
        fx.lineBetween(
          cx + hit.x + Math.cos(a) * 10,
          cy + hit.y + Math.sin(a) * 10,
          cx + hit.x + Math.cos(a) * (22 + power * 10),
          cy + hit.y + Math.sin(a) * (22 + power * 10)
        );
      }
    }

    // track elims → fall anims
    for (const ip of ctx.players) {
      const was = this.knownAlive.get(ip.id);
      if (was === true && !ip.alive) {
        this.onElim(ip.id, ip.render.x, ip.render.y, ip.color, ip.angle);
      }
      this.knownAlive.set(ip.id, ip.alive);
    }

    const alivePlayers = ctx.players.filter((p) => p.alive);
    if (alivePlayers.length === 1 && ctx.players.length > 1) {
      const w = alivePlayers[0];
      if (this.celebratedWinner !== w.id) {
        this.celebratedWinner = w.id;
        this.celebrate(cx + w.render.x, cy + w.render.y);
      }
    }

    const active = new Set<string>();
    for (const ip of ctx.players) {
      if (!ip.alive) continue;
      const x = cx + ip.render.x;
      const y = cy + ip.render.y;
      ctx.drawTrails(ip, cx, cy);
      const speed = Math.hypot(ip.target.x - ip.render.x, ip.target.y - ip.render.y);
      const tilt = Phaser.Math.Clamp(speed * 0.08, -0.35, 0.35);
      this.drawCar(g, x, y, ip.color, ip.angle, ip.squash, ip.hitFlash > 0, tilt);
      this.drawRider(g, x, y, ip.color, ip.angle, ctx.localIds.has(ip.id), ip.squash, ip.hitFlash);
      ctx.ensureLabel(ip.id, ip.displayName, x, y - 46);
      active.add(ip.id);
    }

    // falling eliminated cars
    for (const f of this.falls) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 420 * dt;
      f.angle += 4 * dt;
      const t = Math.max(0, f.life);
      const scale = 0.55 + t * 0.45;
      g.save?.();
      this.drawCar(
        g,
        cx + f.x,
        cy + f.y,
        f.color,
        f.angle,
        scale,
        false,
        0.4,
        Math.min(1, t)
      );
    }
    this.falls = this.falls.filter((f) => f.life > 0);

    for (const c of this.confetti) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 260 * dt;
      fx.fillStyle(c.color, Math.max(0, c.life));
      fx.fillRect(c.x, c.y, c.size, c.size * 0.7);
    }
    this.confetti = this.confetti.filter((c) => c.life > 0);

    ctx.hideUnusedLabels(active);
  }

  private drawCar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: string,
    angle: number,
    squash: number,
    flash: boolean,
    tilt = 0,
    alpha = 1
  ) {
    const col = flash ? 0xffffff : hexColor(color);
    const rx = 26 * (2 - squash);
    const ry = 18 * squash;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // shadow
    g.fillStyle(0x000000, 0.25 * alpha);
    g.fillEllipse(x + 2, y + 10, rx * 1.15, ry * 0.5);

    const corner = (lx: number, ly: number) => ({
      x: x + lx * cos - (ly + tilt * 10) * sin,
      y: y + lx * sin + (ly + tilt * 10) * cos,
    });

    // chunky bumper body from corner points
    const bodyPts = [
      corner(-rx, -ry * 0.55),
      corner(rx * 0.15, -ry * 0.75),
      corner(rx, -ry * 0.35),
      corner(rx, ry * 0.45),
      corner(-rx * 0.2, ry * 0.7),
      corner(-rx, ry * 0.4),
    ];
    g.fillStyle(col, alpha);
    g.beginPath();
    g.moveTo(bodyPts[0].x, bodyPts[0].y);
    for (let i = 1; i < bodyPts.length; i++) g.lineTo(bodyPts[i].x, bodyPts[i].y);
    g.closePath();
    g.fillPath();
    g.lineStyle(3.2, 0x111111, alpha);
    g.strokePath();

    // gloss stripe
    const g1 = corner(-rx * 0.4, -ry * 0.35);
    const g2 = corner(rx * 0.35, -ry * 0.45);
    g.lineStyle(4, 0xffffff, 0.35 * alpha);
    g.lineBetween(g1.x, g1.y, g2.x, g2.y);

    // windshield
    const w1 = corner(-rx * 0.15, -ry * 0.25);
    g.fillStyle(0xffffff, 0.55 * alpha);
    g.fillCircle(w1.x, w1.y, ry * 0.36);
    g.lineStyle(2, 0x111111, alpha);
    g.strokeCircle(w1.x, w1.y, ry * 0.36);

    // gold bumpers
    const b1 = corner(-rx + 1, 0);
    const b2 = corner(rx - 1, -2);
    g.fillStyle(0xffd200, alpha);
    g.fillCircle(b1.x, b1.y, 6.5);
    g.fillCircle(b2.x, b2.y, 6.5);
    g.lineStyle(2.2, 0x111111, alpha);
    g.strokeCircle(b1.x, b1.y, 6.5);
    g.strokeCircle(b2.x, b2.y, 6.5);
  }

  private drawRider(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: string,
    angle: number,
    highlight: boolean,
    squash: number,
    flash: number
  ) {
    const col = flash > 0 ? 0xffffff : hexColor(color);
    const ox = Math.cos(angle) * -2;
    const oy = Math.sin(angle) * -2;
    const px = x + ox;
    const py = y + oy - 10 * squash;
    // mini stick torso
    g.lineStyle(5, col, 1);
    g.lineBetween(px, py + 2, px - Math.cos(angle) * 2, py + 12);
    g.lineStyle(3, 0x111111, 0.85);
    g.lineBetween(px, py + 2, px - Math.cos(angle) * 2, py + 12);
    g.fillStyle(0x111111, 1);
    g.fillCircle(px, py, 9);
    g.fillStyle(col, 1);
    g.fillCircle(px, py, 7.2);
    g.fillStyle(0xffffff, 0.4);
    g.fillCircle(px - 2.2, py - 2.2, 2.4);
    if (highlight) {
      g.lineStyle(2.5, 0xffd200, 0.9);
      g.strokeCircle(px, py + 6, 24);
    }
  }
}
