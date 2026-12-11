import Phaser from 'phaser';
import {
  HIDEOUT_CELL,
  type GameStateSnapshot,
} from '@mayhem/shared';
import { Sfx } from '../sfx';

type Vec = { x: number; y: number };

type InterpPlayer = {
  id: string;
  displayName: string;
  color: string;
  role?: string;
  score: number;
  cooldown?: number;
  alive: boolean;
  target: Vec;
  render: Vec;
  prev: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
};

/**
 * Arcade-juiced Phaser renderer for all four mini-games.
 * Smooth position interpolation, squash/stretch stickmen, particles, subtle shake.
 */
export class MayhemGameScene extends Phaser.Scene {
  private state: GameStateSnapshot | null = null;
  private localIds = new Set<string>();
  private bg!: Phaser.GameObjects.Graphics;
  private graphics!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private hud!: Phaser.GameObjects.Text;
  private players = new Map<string, InterpPlayer>();
  private particles: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    color: number;
    size: number;
  }> = [];
  private shake = 0;
  private lastGameId = '';
  private lastAlive = new Map<string, boolean>();
  private lastFalling = new Set<string>();
  private lastScores = new Map<string, number>();
  private timeAcc = 0;
  private bgDecor: Array<{ x: number; y: number; r: number; c: number; a: number }> = [];
  /** Visual-only falling hex debris after a tile collapses. */
  private fallingAnims: Array<{
    x: number;
    y: number;
    color: number;
    life: number;
    vy: number;
    rot: number;
    size: number;
  }> = [];
  private knownSolid = new Set<string>();

  constructor() {
    super('MayhemGame');
  }

  create() {
    this.bg = this.add.graphics().setDepth(0);
    this.graphics = this.add.graphics().setDepth(2);
    this.fx = this.add.graphics().setDepth(8);
    this.overlay = this.add.graphics().setDepth(6);
    this.hud = this.add
      .text(14, 12, '', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '20px',
        color: '#ffffff',
        stroke: '#111111',
        strokeThickness: 5,
        fontStyle: 'bold',
      })
      .setDepth(30);
    this.cameras.main.setBackgroundColor('#5EC8FF');
    this.rebuildDecor();
  }

  private rebuildDecor() {
    this.bgDecor = [];
    for (let i = 0; i < 18; i++) {
      this.bgDecor.push({
        x: Math.random(),
        y: Math.random() * 0.55,
        r: 8 + Math.random() * 22,
        c: [0xffffff, 0xffe86a, 0xc9a0ff, 0x7ad4ff][i % 4],
        a: 0.12 + Math.random() * 0.18,
      });
    }
  }

  applyState(state: GameStateSnapshot, localPlayerIds: string[]) {
    if (state.gameId !== this.lastGameId) {
      this.lastGameId = state.gameId;
      this.players.clear();
      this.particles = [];
      this.fallingAnims = [];
      this.knownSolid.clear();
      this.lastAlive.clear();
      this.lastFalling.clear();
      this.lastScores.clear();
      this.rebuildDecor();
      this.cameras.main.setBackgroundColor(this.skyFor(state.gameId));
    }

    this.state = state;
    this.localIds = new Set(localPlayerIds);

    for (const p of state.players) {
      let ip = this.players.get(p.id);
      if (!ip) {
        ip = {
          id: p.id,
          displayName: p.displayName,
          color: p.color,
          role: p.role,
          score: p.score,
          cooldown: p.cooldown,
          alive: p.alive,
          target: { x: p.x, y: p.y },
          render: { x: p.x, y: p.y },
          prev: { x: p.x, y: p.y },
          squash: 1,
          hitFlash: 0,
          trail: [],
        };
        this.players.set(p.id, ip);
      } else {
        const dx = p.x - ip.target.x;
        const dy = p.y - ip.target.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          ip.squash = Math.min(1.18, 0.92 + dist * 0.004);
        }
        // impact detection
        if (ip.alive && p.alive && dist > 40 && state.gameId === 'bumper_brawl') {
          ip.hitFlash = 0.25;
          this.shake = Math.max(this.shake, 0.22);
          this.burst(p.x, p.y, Phaser.Display.Color.HexStringToColor(p.color).color, 10);
          Sfx.hit();
        }
        ip.prev = { ...ip.target };
        ip.target = { x: p.x, y: p.y };
        ip.displayName = p.displayName;
        ip.color = p.color;
        ip.role = p.role;
        ip.cooldown = p.cooldown;
        if (p.score > (this.lastScores.get(p.id) || 0) && state.gameId === 'body_swap') {
          this.burst(p.x, p.y, 0xffd200, 14);
          Sfx.collect();
        }
        this.lastScores.set(p.id, p.score);
        ip.score = p.score;

        if (this.lastAlive.get(p.id) && !p.alive) {
          this.burst(ip.render.x, ip.render.y, 0xff3b3b, 16);
          this.shake = Math.max(this.shake, 0.28);
          Sfx.vanish();
        }
        this.lastAlive.set(p.id, p.alive);
        ip.alive = p.alive;
      }
    }

    // hex fall warn + vanish FX
    if (state.gameId === 'hex_fall') {
      const tiles =
        (state.entities.tiles as Array<{
          key: string;
          solid: boolean;
          fallingAt: number | null;
          x: number;
          y: number;
        }>) || [];
      for (const t of tiles) {
        if (t.solid) this.knownSolid.add(t.key);
        if (t.fallingAt && !this.lastFalling.has(t.key)) {
          this.lastFalling.add(t.key);
          this.burst(t.x, t.y, 0xffd200, 10);
          Sfx.pop();
        }
        if (!t.solid && (this.lastFalling.has(t.key) || this.knownSolid.has(t.key))) {
          const col = this.hexTilePalette(t.key);
          this.burst(t.x, t.y, 0xb24bff, 16);
          this.burst(t.x, t.y, 0xff8c00, 10);
          this.burst(t.x, t.y, col, 8);
          this.fallingAnims.push({
            x: t.x,
            y: t.y,
            color: col,
            life: 0.85,
            vy: 40,
            rot: (Math.random() - 0.5) * 2,
            size: 40,
          });
          this.lastFalling.delete(t.key);
          this.knownSolid.delete(t.key);
          this.shake = Math.max(this.shake, 0.16);
        }
      }
    }
  }

  update(_t: number, dtMs: number) {
    const dt = Math.min(0.05, dtMs / 1000);
    this.timeAcc += dt;
    if (!this.state) return;

    this.bg.clear();
    this.graphics.clear();
    this.fx.clear();
    this.overlay.clear();

    // interpolate players
    for (const ip of this.players.values()) {
      const k = 1 - Math.pow(0.001, dt); // smooth exponential
      ip.render.x += (ip.target.x - ip.render.x) * Math.min(1, k * 14);
      ip.render.y += (ip.target.y - ip.render.y) * Math.min(1, k * 14);
      ip.squash += (1 - ip.squash) * Math.min(1, dt * 8);
      if (ip.hitFlash > 0) ip.hitFlash = Math.max(0, ip.hitFlash - dt);
      if (ip.alive) {
        ip.trail.push({ x: ip.render.x, y: ip.render.y });
        if (ip.trail.length > 8) ip.trail.shift();
      }
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // falling hex anims
    for (let i = this.fallingAnims.length - 1; i >= 0; i--) {
      const f = this.fallingAnims[i];
      f.life -= dt;
      f.vy += 520 * dt;
      f.y += f.vy * dt;
      f.rot += dt * 3;
      if (f.life <= 0) this.fallingAnims.splice(i, 1);
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shake * 14,
        (Math.random() - 0.5) * this.shake * 14
      );
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    const w = this.scale.width;
    const h = this.scale.height;
    const cx = w / 2;
    const cy = h / 2;

    this.drawSky(w, h);

    switch (this.state.gameId) {
      case 'hex_fall':
        this.drawHexFall(cx, cy);
        break;
      case 'bumper_brawl':
        this.drawBumper(cx, cy);
        break;
      case 'hideout':
        this.drawHideout(cx, cy);
        break;
      case 'body_swap':
        this.drawBodySwap(cx, cy);
        break;
    }

    this.drawParticles(cx, cy);
    if (this.state.gameId === 'hex_fall') {
      this.hud.setText('');
      this.hud.setVisible(false);
    } else {
      this.hud.setVisible(true);
      this.hud.setText(
        `${this.state.gameId.replace('_', ' ').toUpperCase()}  •  ${Math.ceil(this.state.timeLeft)}s`
      );
    }
  }

  private skyFor(id: string) {
    switch (id) {
      case 'hex_fall':
        return '#5EC8FF';
      case 'bumper_brawl':
        return '#FF9F1A';
      case 'hideout':
        return '#1A2A6C';
      case 'body_swap':
        return '#2ECC71';
      default:
        return '#5EC8FF';
    }
  }

  private drawSky(w: number, h: number) {
    const g = this.bg;
    if (this.state!.gameId === 'hex_fall') {
      this.drawHexFallSky(w, h);
      return;
    }
    const top = Phaser.Display.Color.HexStringToColor(this.skyFor(this.state!.gameId));
    g.fillStyle(top.color, 1);
    g.fillRect(0, 0, w, h);
    // soft clouds / blobs
    for (const d of this.bgDecor) {
      g.fillStyle(d.c, d.a);
      g.fillCircle(d.x * w + Math.sin(this.timeAcc + d.x * 8) * 6, d.y * h, d.r);
    }
  }

  /** Bright layered parallax sky-kingdom backdrop for Hex Fall. */
  private drawHexFallSky(w: number, h: number) {
    const g = this.bg;
    // deep → bright sky bands
    g.fillStyle(0x8ad8ff, 1);
    g.fillRect(0, 0, w, h * 0.28);
    g.fillStyle(0x6ecfff, 1);
    g.fillRect(0, h * 0.28, w, h * 0.28);
    g.fillStyle(0x56c0f8, 1);
    g.fillRect(0, h * 0.56, w, h * 0.24);
    g.fillStyle(0x4ab0ef, 1);
    g.fillRect(0, h * 0.8, w, h * 0.2);

    // soft sun glow
    g.fillStyle(0xfff4c0, 0.22);
    g.fillCircle(w * 0.72, h * 0.12, 70);
    g.fillStyle(0xffe86a, 0.12);
    g.fillCircle(w * 0.72, h * 0.12, 120);

    // far cloud layer (slow parallax)
    const far = [
      { x: 0.08, y: 0.1, s: 1.25 },
      { x: 0.34, y: 0.06, s: 0.95 },
      { x: 0.58, y: 0.12, s: 1.15 },
      { x: 0.84, y: 0.08, s: 1.0 },
    ];
    for (const c of far) {
      const cx = ((c.x * w + this.timeAcc * 6) % (w + 120)) - 60;
      this.drawFluffyCloud(cx, c.y * h, c.s, 0.55);
    }

    // mid cloud layer
    const mid = [
      { x: 0.18, y: 0.22, s: 0.85 },
      { x: 0.48, y: 0.18, s: 1.05 },
      { x: 0.78, y: 0.24, s: 0.9 },
      { x: 0.05, y: 0.32, s: 0.7 },
      { x: 0.92, y: 0.3, s: 0.75 },
    ];
    for (const c of mid) {
      const cx = c.x * w + Math.sin(this.timeAcc * 0.35 + c.x * 7) * 14;
      this.drawFluffyCloud(cx, c.y * h, c.s, 0.88);
    }

    // distant floating islands (parallax bob)
    const bob = Math.sin(this.timeAcc * 0.7) * 4;
    this.drawFloatingIsland(w * 0.12, h * 0.4 + bob, 0.85);
    this.drawFloatingIsland(w * 0.9, h * 0.36 - bob * 0.6, 1.0);
    this.drawFloatingIsland(w * 0.74, h * 0.52 + bob * 0.4, 0.62);
    this.drawFloatingIsland(w * 0.28, h * 0.56 - bob * 0.3, 0.5);

    // near soft haze
    g.fillStyle(0xffffff, 0.08);
    g.fillEllipse(w * 0.5, h * 0.92, w * 0.7, h * 0.18);
  }

  private drawFluffyCloud(cx: number, cy: number, s: number, alpha: number) {
    const g = this.bg;
    g.fillStyle(0xffffff, alpha);
    g.fillCircle(cx, cy, 16 * s);
    g.fillCircle(cx + 20 * s, cy + 2, 22 * s);
    g.fillCircle(cx + 42 * s, cy, 15 * s);
    g.fillCircle(cx + 12 * s, cy - 11 * s, 14 * s);
    g.fillCircle(cx + 30 * s, cy - 8 * s, 12 * s);
    // soft underside
    g.fillStyle(0xd8eefc, alpha * 0.35);
    g.fillEllipse(cx + 20 * s, cy + 10 * s, 38 * s, 8 * s);
  }

  private drawFloatingIsland(x: number, y: number, scale: number) {
    const g = this.bg;
    const s = scale;
    // hanging rock roots
    g.fillStyle(0x7a6248, 0.75);
    g.fillTriangle(x - 10 * s, y + 6 * s, x - 4 * s, y + 38 * s, x + 6 * s, y + 8 * s);
    g.fillTriangle(x + 8 * s, y + 8 * s, x + 14 * s, y + 32 * s, x + 20 * s, y + 6 * s);
    // rock mass
    g.fillStyle(0x8b7355, 0.9);
    g.fillEllipse(x, y + 10 * s, 62 * s, 20 * s);
    g.fillStyle(0xa88868, 0.95);
    g.fillEllipse(x, y + 2 * s, 56 * s, 18 * s);
    // grass top
    g.fillStyle(0x3ddc78, 1);
    g.fillEllipse(x, y - 6 * s, 54 * s, 14 * s);
    g.fillStyle(0x5aee94, 0.7);
    g.fillEllipse(x - 6 * s, y - 10 * s, 28 * s, 7 * s);
    // trees
    g.fillStyle(0x2a9c4a, 1);
    g.fillTriangle(x - 18 * s, y - 8 * s, x - 10 * s, y - 34 * s, x - 2 * s, y - 8 * s);
    g.fillTriangle(x + 2 * s, y - 6 * s, x + 10 * s, y - 30 * s, x + 18 * s, y - 6 * s);
    g.fillStyle(0x1e7a38, 1);
    g.fillTriangle(x - 8 * s, y - 8 * s, x - 2 * s, y - 26 * s, x + 4 * s, y - 8 * s);
    // stone pillar
    g.fillStyle(0xb8a090, 1);
    g.fillRoundedRect(x + 16 * s, y - 28 * s, 10 * s, 28 * s, 3);
    g.fillStyle(0xd4c4b0, 1);
    g.fillRoundedRect(x + 13 * s, y - 32 * s, 16 * s, 7 * s, 3);
    g.lineStyle(2, 0x111111, 0.35);
    g.strokeRoundedRect(x + 16 * s, y - 28 * s, 10 * s, 28 * s, 3);
  }

  private burst(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
        color,
        size: 3 + Math.random() * 5,
      });
    }
  }

  private drawParticles(cx: number, cy: number) {
    const { ox, oy } = this.worldOrigin(cx, cy);
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 0.7));
      this.fx.fillStyle(p.color, a);
      this.fx.fillRect(ox + p.x - p.size / 2, oy + p.y - p.size / 2, p.size, p.size);
    }
  }

  private worldOrigin(cx: number, cy: number) {
    if (!this.state) return { ox: cx, oy: cy };
    if (this.state.gameId === 'hex_fall' || this.state.gameId === 'bumper_brawl') {
      return { ox: cx, oy: cy };
    }
    if (this.state.gameId === 'hideout') {
      const grid = (this.state.entities.grid as number[][]) || [];
      const rows = grid.length;
      const cols = grid[0]?.length || 0;
      return {
        ox: cx - (cols * HIDEOUT_CELL) / 2,
        oy: cy - (rows * HIDEOUT_CELL) / 2,
      };
    }
    if (this.state.gameId === 'body_swap') {
      const arena = this.state.entities.arena as { w: number; h: number };
      return { ox: cx - arena.w / 2, oy: cy - arena.h / 2 };
    }
    return { ox: cx, oy: cy };
  }

  private hexColor(c: string) {
    return Phaser.Display.Color.HexStringToColor(c).color;
  }

  private drawStick(
    x: number,
    y: number,
    color: string,
    radius: number,
    highlight: boolean,
    squash = 1,
    flash = 0
  ) {
    const g = this.graphics;
    const sy = squash;
    const sx = 2 - squash;
    const col = flash > 0 ? 0xffffff : this.hexColor(color);
    const r = radius;
    const limb = Math.max(5, r * 0.62);

    // soft diffuse shadow
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(x, y + r * 1.2, r * 1.25 * sx, r * 0.38);

    // thick limbs (fill + outline)
    const drawLimb = (x1: number, y1: number, x2: number, y2: number) => {
      g.lineStyle(limb + 3.2, 0x111111, 1);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(limb, col, 1);
      g.lineBetween(x1, y1, x2, y2);
    };

    // legs
    drawLimb(x, y + r * 0.32 * sy, x - r * 0.6 * sx, y + r * 1.2 * sy);
    drawLimb(x, y + r * 0.32 * sy, x + r * 0.6 * sx, y + r * 1.2 * sy);
    // arms — slight run pose from squash
    const armSwing = (1.15 - squash) * r * 0.35;
    drawLimb(x, y - r * 0.1 * sy, x - r * 0.85 * sx, y + r * 0.28 * sy - armSwing);
    drawLimb(x, y - r * 0.1 * sy, x + r * 0.85 * sx, y + r * 0.28 * sy + armSwing);
    // body
    drawLimb(x, y - r * 0.4 * sy, x, y + r * 0.42 * sy);

    // head
    const hr = r * 0.72 * Math.max(sx, sy) * 0.95;
    const hy = y - r * 0.88 * sy;
    g.fillStyle(0x111111, 1);
    g.fillCircle(x, hy, hr + 2.2);
    g.fillStyle(col, 1);
    g.fillCircle(x, hy, hr);
    // glossy highlight
    g.fillStyle(0xffffff, 0.4);
    g.fillCircle(x - hr * 0.32, hy - hr * 0.28, hr * 0.28);
    g.fillStyle(0xffffff, 0.15);
    g.fillCircle(x + hr * 0.2, hy + hr * 0.15, hr * 0.14);

    if (highlight) {
      g.lineStyle(3.5, 0xffd200, 0.95);
      g.strokeCircle(x, y - r * 0.15, r * 1.65);
      g.lineStyle(2, 0xffe86a, 0.45);
      g.strokeCircle(x, y - r * 0.15, r * 1.85);
    }
  }

  private drawTrails(ip: InterpPlayer, ox: number, oy: number) {
    if (ip.trail.length < 2) return;
    for (let i = 0; i < ip.trail.length; i++) {
      const t = ip.trail[i];
      const a = (i / ip.trail.length) * 0.35;
      this.fx.fillStyle(this.hexColor(ip.color), a);
      this.fx.fillCircle(ox + t.x, oy + t.y, 4 + i * 0.4);
    }
  }

  private ensureLabel(id: string, name: string, x: number, y: number) {
    let t = this.labels.get(id);
    if (!t) {
      t = this.add
        .text(x, y, name, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '13px',
          color: '#ffffff',
          stroke: '#111111',
          strokeThickness: 4,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(15);
      this.labels.set(id, t);
    }
    t.setText(name);
    t.setPosition(x, y);
    t.setVisible(true);
  }

  private hideUnusedLabels(active: Set<string>) {
    for (const [id, t] of this.labels) {
      if (!active.has(id)) t.setVisible(false);
    }
  }

  private drawHex(
    x: number,
    y: number,
    size: number,
    color: number,
    alpha: number,
    pop = 0,
    glow = 0,
    withPillar = false
  ) {
    const g = this.graphics;
    const s = size * (1 + pop * 0.1);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push({ x: x + s * Math.cos(angle), y: y + s * Math.sin(angle) });
    }

    // stone support pillar into the clouds
    if (withPillar && alpha > 0.5) {
      g.fillStyle(0x9a8874, 0.55 * alpha);
      g.fillRect(x - 5, y + s * 0.55, 10, 55);
      g.fillStyle(0xb8a898, 0.4 * alpha);
      g.fillRect(x - 3, y + s * 0.55, 4, 55);
    }

    // deep shadow slab
    g.fillStyle(0x000000, alpha * 0.28);
    g.beginPath();
    g.moveTo(pts[0].x + 2, pts[0].y + 12);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x + 2, pts[i].y + 12);
    g.closePath();
    g.fillPath();

    // thick beveled underside
    const dark = Phaser.Display.Color.IntegerToColor(color);
    dark.darken(42);
    g.fillStyle(dark.color, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y + 9);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y + 9);
    g.closePath();
    g.fillPath();

    // mid bevel / rim light strip
    const mid = Phaser.Display.Color.IntegerToColor(color);
    mid.darken(18);
    g.fillStyle(mid.color, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y + 4);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y + 4);
    g.closePath();
    g.fillPath();

    // face
    g.fillStyle(color, alpha);
    g.lineStyle(3.8, 0x111111, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // bright rim light on upper edges
    if (alpha > 0.45) {
      const bright = Phaser.Display.Color.IntegerToColor(color);
      bright.lighten(28);
      g.lineStyle(2.4, bright.color, 0.55 * alpha);
      g.beginPath();
      g.moveTo(pts[5].x, pts[5].y);
      g.lineTo(pts[0].x, pts[0].y);
      g.lineTo(pts[1].x, pts[1].y);
      g.strokePath();
    }

    // glowing edge when warning
    if (glow > 0 && alpha > 0.3) {
      g.lineStyle(5, 0xffe86a, glow * alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
      g.strokePath();
      g.fillStyle(0xffe86a, 0.12 * glow * alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
      g.fillPath();
    }

    // glossy dual sheen
    if (alpha > 0.4) {
      g.fillStyle(0xffffff, 0.32 * alpha);
      g.fillEllipse(x - s * 0.14, y - s * 0.28, s * 0.58, s * 0.26);
      g.fillStyle(0xffffff, 0.14 * alpha);
      g.fillCircle(x + s * 0.22, y + s * 0.12, s * 0.15);
    }
  }

  private hexTilePalette(key: string): number {
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    const palette = [0x9b4dff, 0xffd200, 0x00aeff, 0xb24bff, 0xffe86a, 0x3dbfff];
    return palette[Math.abs(h) % palette.length];
  }

  private drawHexFall(cx: number, cy: number) {
    const tiles =
      (this.state!.entities.tiles as Array<{
        x: number;
        y: number;
        solid: boolean;
        fallingAt: number | null;
        key: string;
      }>) || [];

    // arena architecture behind / around the grid
    this.drawHexFallArena(cx, cy);

    // sort tiles back-to-front for depth
    const sorted = [...tiles].filter((t) => t.solid).sort((a, b) => a.y - b.y);

    for (const t of sorted) {
      const warn = !!t.fallingAt;
      const drop = warn ? Math.sin(this.timeAcc * 24) * 3.2 : 0;
      const x = cx + t.x;
      const y = cy + t.y + drop;
      const base = this.hexTilePalette(t.key);
      const color = warn ? 0xff8c00 : base;
      const pulse = warn ? 0.6 + Math.sin(this.timeAcc * 16) * 0.35 : 0;
      const alpha = warn ? 0.76 + Math.sin(this.timeAcc * 14) * 0.2 : 1;
      const pop = warn ? Math.sin(this.timeAcc * 18) * 0.5 + 0.5 : 0;
      this.drawHex(x, y, 40, color, alpha, pop, pulse, true);
    }

    // collapsing hex debris
    for (const f of this.fallingAnims) {
      const a = Math.max(0, f.life / 0.85);
      this.drawHex(cx + f.x, cy + f.y, f.size * (0.7 + a * 0.3), f.color, a * 0.9, 0, 0, false);
    }

    const active = new Set<string>();
    // draw players sorted by y for correct overlap
    const living = [...this.players.values()].filter((p) => p.alive).sort((a, b) => a.render.y - b.render.y);
    for (const ip of living) {
      const x = cx + ip.render.x;
      const y = cy + ip.render.y;
      this.drawMotionSwoosh(ip, cx, cy);
      this.drawTrails(ip, cx, cy);
      this.drawStick(x, y, ip.color, 16, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      this.ensureLabel(ip.id, ip.displayName, x, y - 44);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);
  }

  /** Stone pillars, yellow/purple railing, crown banners, arch + floating crown. */
  private drawHexFallArena(cx: number, cy: number) {
    const g = this.graphics;
    const ox = cx;
    const oy = cy;

    // soft void under the platform
    g.fillStyle(0x3a9ad8, 0.25);
    g.fillCircle(ox, oy + 30, 230);
    g.fillStyle(0xffffff, 0.08);
    g.fillEllipse(ox, oy + 40, 280, 90);

    // rear stone arch (chunky)
    g.fillStyle(0x5a3a78, 1);
    g.fillRoundedRect(ox - 78, oy - 218, 42, 145, 10);
    g.fillRoundedRect(ox + 36, oy - 218, 42, 145, 10);
    g.fillStyle(0x7a54a0, 1);
    g.fillRoundedRect(ox - 74, oy - 214, 16, 130, 6);
    g.fillRoundedRect(ox + 56, oy - 214, 16, 130, 6);

    // arch lintel
    g.fillStyle(0x8e2de2, 1);
    g.lineStyle(4, 0x111111, 1);
    g.fillRoundedRect(ox - 88, oy - 242, 176, 42, 16);
    g.strokeRoundedRect(ox - 88, oy - 242, 176, 42, 16);
    g.fillStyle(0xffffff, 0.22);
    g.fillRoundedRect(ox - 78, oy - 236, 156, 12, 8);
    g.fillStyle(0x5a2a8a, 1);
    g.fillRoundedRect(ox - 54, oy - 218, 108, 16, 6);

    // floating golden crown above arch
    const bob = Math.sin(this.timeAcc * 2.2) * 6;
    g.fillStyle(0xffe86a, 0.2);
    g.fillCircle(ox, oy - 272 + bob, 42);
    this.drawGoldCrown(ox, oy - 268 + bob, 1.35);

    // side pillars + purple crown banners
    const pillars = [
      { x: ox - 250, y: oy - 30 },
      { x: ox + 250, y: oy - 30 },
      { x: ox - 210, y: oy + 130 },
      { x: ox + 210, y: oy + 130 },
    ];
    for (const p of pillars) {
      // pillar shaft
      g.fillStyle(0x8a7864, 1);
      g.lineStyle(3, 0x111111, 1);
      g.fillRoundedRect(p.x - 16, p.y - 100, 32, 150, 7);
      g.strokeRoundedRect(p.x - 16, p.y - 100, 32, 150, 7);
      g.fillStyle(0xc4b09a, 1);
      g.fillRoundedRect(p.x - 12, p.y - 96, 10, 140, 4);
      // capital
      g.fillStyle(0xd4c4b0, 1);
      g.fillRoundedRect(p.x - 24, p.y - 110, 48, 16, 5);
      g.strokeRoundedRect(p.x - 24, p.y - 110, 48, 16, 5);
      // purple banner with crown
      g.fillStyle(0x8e2de2, 1);
      g.fillRoundedRect(p.x - 2, p.y - 78, 26, 56, 5);
      g.lineStyle(2.8, 0x111111, 1);
      g.strokeRoundedRect(p.x - 2, p.y - 78, 26, 56, 5);
      g.fillStyle(0x6b1fc0, 1);
      g.fillTriangle(p.x - 2, p.y - 22, p.x + 11, p.y - 10, p.x + 24, p.y - 22);
      g.fillStyle(0xffd200, 1);
      g.fillTriangle(p.x + 11, p.y - 68, p.x + 5, p.y - 56, p.x + 17, p.y - 56);
      g.fillRect(p.x + 6, p.y - 56, 10, 8);
      g.fillStyle(0xff8c00, 1);
      g.fillCircle(p.x + 11, p.y - 68, 2.4);
    }

    // chunky yellow outer rail + purple inner rail
    g.lineStyle(14, 0x111111, 0.2);
    g.strokeRoundedRect(ox - 262, oy - 172, 524, 354, 48);
    g.lineStyle(11, 0xffd200, 1);
    g.strokeRoundedRect(ox - 258, oy - 168, 516, 346, 46);
    g.lineStyle(6, 0xffe86a, 0.55);
    g.strokeRoundedRect(ox - 254, oy - 164, 508, 338, 44);
    g.lineStyle(7, 0x8e2de2, 0.95);
    g.strokeRoundedRect(ox - 246, oy - 156, 492, 322, 40);

    // rail posts / rivets
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const px = ox + Math.cos(a) * 250;
      const py = oy + Math.sin(a) * 160;
      g.fillStyle(0x8e2de2, 1);
      g.fillCircle(px, py, 8);
      g.lineStyle(2.4, 0x111111, 1);
      g.strokeCircle(px, py, 8);
      g.fillStyle(0xffd200, 1);
      g.fillCircle(px, py, 3.2);
    }
  }

  private drawGoldCrown(x: number, y: number, scale = 1) {
    const g = this.graphics;
    const s = scale;
    g.fillStyle(0xffd200, 1);
    g.lineStyle(3, 0x111111, 1);
    // crown body
    const pts = [
      { x: x - 22 * s, y: y + 10 * s },
      { x: x - 16 * s, y: y - 8 * s },
      { x: x - 6 * s, y: y + 2 * s },
      { x: x, y: y - 14 * s },
      { x: x + 6 * s, y: y + 2 * s },
      { x: x + 16 * s, y: y - 8 * s },
      { x: x + 22 * s, y: y + 10 * s },
    ];
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.fillStyle(0xff8c00, 1);
    g.fillCircle(x - 16 * s, y - 8 * s, 3.2 * s);
    g.fillCircle(x, y - 14 * s, 3.5 * s);
    g.fillCircle(x + 16 * s, y - 8 * s, 3.2 * s);
    // glow
    g.fillStyle(0xffe86a, 0.25);
    g.fillCircle(x, y, 28 * s);
  }

  private drawMotionSwoosh(ip: InterpPlayer, ox: number, oy: number) {
    const dx = ip.target.x - ip.prev.x;
    const dy = ip.target.y - ip.prev.y;
    const speed = Math.hypot(dx, dy);
    if (speed < 3 || ip.trail.length < 3) return;
    const g = this.fx;
    const n = Math.min(6, ip.trail.length);
    const ang = Math.atan2(dy, dx) + Math.PI;
    for (let i = 0; i < n; i++) {
      const t = ip.trail[ip.trail.length - 1 - i];
      if (!t) continue;
      const a = 0.55 - i * 0.08;
      g.lineStyle(4.2 - i * 0.45, 0xffffff, a);
      const len = 14 + i * 4;
      const sx = ox + t.x + Math.cos(ang) * (8 + i * 5);
      const sy = oy + t.y + 12 + Math.sin(ang) * 2;
      g.lineBetween(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len * 0.35);
      // secondary soft streak
      g.lineStyle(2.2, 0xffffff, a * 0.45);
      g.lineBetween(
        sx + Math.sin(ang) * 5,
        sy - 4,
        sx + Math.cos(ang) * (len * 0.7) + Math.sin(ang) * 5,
        sy - 4 + Math.sin(ang) * len * 0.2
      );
    }
  }

  private drawBumper(cx: number, cy: number) {
    const radius = (this.state!.entities.arenaRadius as number) || 280;

    // glossy arena
    this.graphics.fillStyle(0xffd200, 0.4);
    this.graphics.fillCircle(cx, cy, radius + 8);
    this.graphics.lineStyle(8, 0x111111, 1);
    this.graphics.strokeCircle(cx, cy, radius + 8);

    this.graphics.fillStyle(0xfff3a0, 0.55);
    this.graphics.fillCircle(cx, cy, radius);
    this.graphics.lineStyle(5, 0x8e2de2, 0.85);
    this.graphics.strokeCircle(cx, cy, radius - 16);
    this.graphics.lineStyle(3, 0x111111, 0.35);
    this.graphics.strokeCircle(cx, cy, radius - 40);

    // lane dashes
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + this.timeAcc * 0.15;
      const x1 = cx + Math.cos(a) * (radius * 0.35);
      const y1 = cy + Math.sin(a) * (radius * 0.35);
      this.graphics.fillStyle(0x8e2de2, 0.25);
      this.graphics.fillCircle(x1, y1, 4);
    }

    const active = new Set<string>();
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      const x = cx + ip.render.x;
      const y = cy + ip.render.y;
      this.drawTrails(ip, cx, cy);
      this.drawCar(x, y, ip.color, ip.squash, ip.hitFlash > 0);
      this.drawStick(x, y - 6, ip.color, 9, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      this.ensureLabel(ip.id, ip.displayName, x, y - 44);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);
  }

  private drawCar(x: number, y: number, color: string, squash: number, flash: boolean) {
    const g = this.graphics;
    const col = flash ? 0xffffff : this.hexColor(color);
    const rx = 24 * (2 - squash);
    const ry = 18 * squash;
    // body
    g.fillStyle(0x111111, 0.25);
    g.fillEllipse(x, y + 8, rx, ry * 0.45);
    g.fillStyle(col, 1);
    g.lineStyle(3, 0x111111, 1);
    g.fillRoundedRect(x - rx, y - ry * 0.6, rx * 2, ry * 1.2, 10);
    g.strokeRoundedRect(x - rx, y - ry * 0.6, rx * 2, ry * 1.2, 10);
    // windshield gloss
    g.fillStyle(0xffffff, 0.45);
    g.fillRoundedRect(x - rx * 0.45, y - ry * 0.45, rx * 0.9, ry * 0.4, 6);
    // bumpers
    g.fillStyle(0xffd200, 1);
    g.fillCircle(x - rx + 4, y, 5);
    g.fillCircle(x + rx - 4, y, 5);
    g.lineStyle(2, 0x111111, 1);
    g.strokeCircle(x - rx + 4, y, 5);
    g.strokeCircle(x + rx - 4, y, 5);
  }

  private drawHideout(cx: number, cy: number) {
    const grid = (this.state!.entities.grid as number[][]) || [];
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const mapW = cols * HIDEOUT_CELL;
    const mapH = rows * HIDEOUT_CELL;
    const ox = cx - mapW / 2;
    const oy = cy - mapH / 2;

    // floor
    this.graphics.fillStyle(0x243a8c, 0.55);
    this.graphics.fillRoundedRect(ox - 8, oy - 8, mapW + 16, mapH + 16, 12);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ox + c * HIDEOUT_CELL;
        const y = oy + r * HIDEOUT_CELL;
        if (grid[r][c] === 1) {
          // glossy maze wall
          this.graphics.fillStyle(0x6b2fff, 1);
          this.graphics.fillRoundedRect(x + 2, y + 2, HIDEOUT_CELL - 4, HIDEOUT_CELL - 4, 6);
          this.graphics.lineStyle(2.5, 0x111111, 1);
          this.graphics.strokeRoundedRect(x + 2, y + 2, HIDEOUT_CELL - 4, HIDEOUT_CELL - 4, 6);
          this.graphics.fillStyle(0xffffff, 0.18);
          this.graphics.fillRoundedRect(x + 5, y + 5, HIDEOUT_CELL * 0.4, 6, 3);
        } else {
          const checker = (r + c) % 2 === 0;
          this.graphics.fillStyle(checker ? 0x1e3278 : 0x182a66, 0.55);
          this.graphics.fillRect(x, y, HIDEOUT_CELL, HIDEOUT_CELL);
        }
      }
    }

    const vision = this.state!.entities.vision as { runner: number; seeker: number };
    const headstart = this.state!.entities.headstartLeft as number;
    const local =
      [...this.players.values()].find((p) => this.localIds.has(p.id)) ||
      [...this.players.values()][0];

    if (local) {
      const vr = local.role === 'seeker' ? vision.seeker : vision.runner;
      this.overlay.fillStyle(0x050816, 0.72);
      this.overlay.fillRect(0, 0, this.scale.width, this.scale.height);
      // vision glow
      this.graphics.fillStyle(0xffffff, 0.07);
      this.graphics.fillCircle(ox + local.render.x, oy + local.render.y, vr);
      this.graphics.lineStyle(2, 0xffd200, 0.35);
      this.graphics.strokeCircle(ox + local.render.x, oy + local.render.y, vr);
    }

    const ping = this.state!.entities.ping as {
      x: number;
      y: number;
      radius: number;
      t: number;
    } | null;
    if (ping) {
      this.graphics.lineStyle(3, 0xffd200, Math.min(1, ping.t));
      this.graphics.strokeCircle(ox + ping.x, oy + ping.y, ping.radius * (2 - ping.t));
    }

    const active = new Set<string>();
    const localP =
      this.state!.players.find((p) => this.localIds.has(p.id)) || this.state!.players[0];
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      const x = ox + ip.render.x;
      const y = oy + ip.render.y;
      const show =
        !localP ||
        ip.id === localP.id ||
        localP.role === 'seeker' ||
        Math.hypot(ip.render.x - (local?.render.x || 0), ip.render.y - (local?.render.y || 0)) <
          (localP.role === 'seeker' ? vision.seeker : vision.runner);
      if (!show) continue;
      this.drawTrails(ip, ox, oy);
      this.drawStick(x, y, ip.color, 12, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      const tag = ip.role === 'seeker' ? `${ip.displayName} ★` : ip.displayName;
      this.ensureLabel(ip.id, tag, x, y - 32);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);

    if (headstart > 0) {
      this.hud.setText(`HEAD START ${Math.ceil(headstart)}s  •  Hide!`);
    }
  }

  private drawBodySwap(cx: number, cy: number) {
    const arena = this.state!.entities.arena as { w: number; h: number };
    const ox = cx - arena.w / 2;
    const oy = cy - arena.h / 2;

    // grassy cartoon arena
    this.graphics.fillStyle(0x1f9a4a, 0.35);
    this.graphics.fillRoundedRect(ox - 10, oy - 10, arena.w + 20, arena.h + 20, 22);
    this.graphics.fillStyle(0x3ddc78, 0.55);
    this.graphics.lineStyle(5, 0x111111, 1);
    this.graphics.fillRoundedRect(ox, oy, arena.w, arena.h, 18);
    this.graphics.strokeRoundedRect(ox, oy, arena.w, arena.h, 18);

    // field stripes
    for (let i = 1; i < 4; i++) {
      const yy = oy + (arena.h / 4) * i;
      this.graphics.lineStyle(2, 0xffffff, 0.2);
      this.graphics.lineBetween(ox + 12, yy, ox + arena.w - 12, yy);
    }

    const obj = this.state!.entities.objective as {
      x: number;
      y: number;
      active: boolean;
    };
    if (obj?.active) {
      const pulse = 1 + Math.sin(this.timeAcc * 8) * 0.12;
      this.graphics.fillStyle(0xffd200, 0.35);
      this.graphics.fillCircle(ox + obj.x, oy + obj.y, 28 * pulse);
      this.graphics.fillStyle(0xffd200, 1);
      this.graphics.lineStyle(3.5, 0x111111, 1);
      this.graphics.fillCircle(ox + obj.x, oy + obj.y, 16 * pulse);
      this.graphics.strokeCircle(ox + obj.x, oy + obj.y, 16 * pulse);
      this.graphics.fillStyle(0xffffff, 0.85);
      this.graphics.fillCircle(ox + obj.x - 4, oy + obj.y - 5, 4);
      // sparkles
      for (let i = 0; i < 5; i++) {
        const a = this.timeAcc * 3 + i * 1.2;
        this.fx.fillStyle(0xffe86a, 0.8);
        this.fx.fillRect(
          ox + obj.x + Math.cos(a) * 26 - 2,
          oy + obj.y + Math.sin(a) * 26 - 2,
          4,
          4
        );
      }
    }

    const active = new Set<string>();
    for (const ip of this.players.values()) {
      const x = ox + ip.render.x;
      const y = oy + ip.render.y;
      this.drawTrails(ip, ox, oy);
      // swap flash ring when ability recently used
      if (ip.cooldown && ip.cooldown > 2.5) {
        this.graphics.lineStyle(3, 0xffffff, 0.7);
        this.graphics.strokeCircle(x, y, 26 + Math.sin(this.timeAcc * 20) * 4);
      }
      this.drawStick(x, y, ip.color, 14, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      const cd = ip.cooldown && ip.cooldown > 0 ? ` ${ip.cooldown.toFixed(1)}s` : '';
      this.ensureLabel(ip.id, `${ip.displayName} (${ip.score})${cd}`, x, y - 36);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);
  }
}
