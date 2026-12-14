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

    // sky + carnival backdrop outside playable rim
    bg.fillStyle(0x5ec8ff, 1);
    bg.fillRect(0, 0, ctx.width, ctx.height);
    bg.fillStyle(0xff9f1a, 0.35);
    bg.fillRect(0, ctx.height * 0.55, ctx.width, ctx.height * 0.45);

    // amusement props outside the arena
    const props = [
      { a: 0.2, d: radius + 70, kind: 'tent' },
      { a: 1.1, d: radius + 78, kind: 'wheel' },
      { a: 2.3, d: radius + 66, kind: 'booth' },
      { a: 3.6, d: radius + 74, kind: 'tent' },
      { a: 4.8, d: radius + 70, kind: 'booth' },
      { a: 5.6, d: radius + 82, kind: 'wheel' },
    ];
    for (const p of props) {
      const x = cx + Math.cos(p.a + time * 0.02) * p.d;
      const y = cy + Math.sin(p.a + time * 0.02) * p.d * 0.92;
      if (p.kind === 'tent') {
        bg.fillStyle(0xff3b3b, 0.85);
        bg.fillTriangle(x, y - 36, x - 22, y + 8, x + 22, y + 8);
        bg.fillStyle(0xffffff, 0.9);
        bg.fillTriangle(x, y - 36, x - 8, y + 8, x + 8, y + 8);
      } else if (p.kind === 'wheel') {
        bg.lineStyle(3, 0x111111, 0.7);
        bg.strokeCircle(x, y - 10, 22);
        bg.lineStyle(2, 0xffd200, 0.8);
        bg.strokeCircle(x, y - 10, 14);
      } else {
        bg.fillStyle(0x8e2de2, 0.8);
        bg.fillRoundedRect(x - 16, y - 18, 32, 28, 6);
        bg.fillStyle(0xffe86a, 0.7);
        bg.fillRect(x - 10, y - 10, 20, 10);
      }
    }

    // platform
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(cx, cy + 18, radius * 2.05, radius * 0.35);
    g.fillStyle(0xffd200, 0.55);
    g.fillCircle(cx, cy, radius + 10);
    g.lineStyle(9, 0x111111, 1);
    g.strokeCircle(cx, cy, radius + 10);
    g.fillStyle(0xfff3a0, 0.92);
    g.fillCircle(cx, cy, radius);
    // clear danger rim
    g.lineStyle(7, 0xff3b3b, 0.9);
    g.strokeCircle(cx, cy, radius - 3);
    g.lineStyle(4, 0x8e2de2, 0.75);
    g.strokeCircle(cx, cy, radius - 18);
    g.lineStyle(2.5, 0x111111, 0.3);
    g.strokeCircle(cx, cy, radius - 48);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + time * 0.12;
      g.fillStyle(0x8e2de2, 0.22);
      g.fillCircle(cx + Math.cos(a) * radius * 0.38, cy + Math.sin(a) * radius * 0.38, 3.5);
    }

    for (const hit of ctx.impacts) {
      ctx.burst(hit.x, hit.y, 0xffe86a, 8 + Math.floor(hit.power * 8));
      fx.fillStyle(0xffffff, 0.35 * hit.power);
      fx.fillCircle(cx + hit.x, cy + hit.y, 10 + hit.power * 16);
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

    // body as rounded capsule via ellipses + rect approximation
    const bodyPts = [
      corner(-rx, -ry * 0.55),
      corner(rx, -ry * 0.55),
      corner(rx, ry * 0.55),
      corner(-rx, ry * 0.55),
    ];
    g.fillStyle(col, alpha);
    g.lineStyle(3, 0x111111, alpha);
    // fill using circle ends + middle
    const fl = corner(-rx * 0.55, 0);
    const fr = corner(rx * 0.55, 0);
    g.fillCircle(fl.x, fl.y, ry * 0.85);
    g.fillCircle(fr.x, fr.y, ry * 0.85);
    // mid slab
    const m1 = corner(-rx * 0.55, -ry * 0.75);
    const m2 = corner(rx * 0.55, -ry * 0.75);
    const m3 = corner(rx * 0.55, ry * 0.75);
    const m4 = corner(-rx * 0.55, ry * 0.75);
    g.fillTriangle(m1.x, m1.y, m2.x, m2.y, m3.x, m3.y);
    g.fillTriangle(m1.x, m1.y, m3.x, m3.y, m4.x, m4.y);

    // windshield
    const w1 = corner(-rx * 0.25, -ry * 0.35);
    g.fillStyle(0xffffff, 0.5 * alpha);
    g.fillCircle(w1.x, w1.y, ry * 0.32);

    // bumpers
    const b1 = corner(-rx + 2, 0);
    const b2 = corner(rx - 2, 0);
    g.fillStyle(0xffd200, alpha);
    g.fillCircle(b1.x, b1.y, 5);
    g.fillCircle(b2.x, b2.y, 5);
    g.lineStyle(2, 0x111111, alpha);
    g.strokeCircle(b1.x, b1.y, 5);
    g.strokeCircle(b2.x, b2.y, 5);

    // outline rings
    g.lineStyle(2.5, 0x111111, alpha);
    g.strokeCircle(fl.x, fl.y, ry * 0.85);
    g.strokeCircle(fr.x, fr.y, ry * 0.85);

    void bodyPts;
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
    const py = y + oy - 8 * squash;
    g.fillStyle(0x111111, 1);
    g.fillCircle(px, py, 8);
    g.fillStyle(col, 1);
    g.fillCircle(px, py, 6.5);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(px - 2, py - 2, 2);
    if (highlight) {
      g.lineStyle(2.5, 0xffd200, 0.9);
      g.strokeCircle(px, py + 4, 22);
    }
  }
}
