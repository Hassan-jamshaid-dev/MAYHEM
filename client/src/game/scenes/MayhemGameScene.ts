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

    // hex fall vanish FX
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
        if (t.fallingAt && !this.lastFalling.has(t.key)) {
          this.lastFalling.add(t.key);
          this.burst(t.x, t.y, 0xff8c00, 8);
          Sfx.pop();
        }
        if (!t.solid && this.lastFalling.has(t.key)) {
          // already tracked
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
    this.hud.setText(
      `${this.state.gameId.replace('_', ' ').toUpperCase()}  •  ${Math.ceil(this.state.timeLeft)}s`
    );
  }

  private skyFor(id: string) {
    switch (id) {
      case 'hex_fall':
        return '#6B3CFF';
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
    const top = Phaser.Display.Color.HexStringToColor(this.skyFor(this.state!.gameId));
    g.fillStyle(top.color, 1);
    g.fillRect(0, 0, w, h);
    // soft clouds / blobs
    for (const d of this.bgDecor) {
      g.fillStyle(d.c, d.a);
      g.fillCircle(d.x * w + Math.sin(this.timeAcc + d.x * 8) * 6, d.y * h, d.r);
    }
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

    // soft shadow
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(x, y + r * 1.15, r * 1.1 * sx, r * 0.35);

    // legs
    g.lineStyle(r * 0.55, col, 1);
    g.lineBetween(x, y + r * 0.35 * sy, x - r * 0.55 * sx, y + r * 1.15 * sy);
    g.lineBetween(x, y + r * 0.35 * sy, x + r * 0.55 * sx, y + r * 1.15 * sy);
    // arms
    g.lineBetween(x, y - r * 0.15 * sy, x - r * 0.75 * sx, y + r * 0.35 * sy);
    g.lineBetween(x, y - r * 0.15 * sy, x + r * 0.75 * sx, y + r * 0.35 * sy);
    // body
    g.lineBetween(x, y - r * 0.35 * sy, x, y + r * 0.4 * sy);
    // head
    g.fillStyle(col, 1);
    g.fillCircle(x, y - r * 0.85 * sy, r * 0.68 * Math.max(sx, sy) * 0.95);
    g.lineStyle(3, 0x111111, 1);
    g.strokeCircle(x, y - r * 0.85 * sy, r * 0.68 * Math.max(sx, sy) * 0.95);
    // highlight
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(x - r * 0.22, y - r * 1.05 * sy, r * 0.2);

    if (highlight) {
      g.lineStyle(3, 0xffd200, 0.95);
      g.strokeCircle(x, y - r * 0.2, r * 1.55);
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

  private drawHex(x: number, y: number, size: number, color: number, alpha: number, pop = 0) {
    const g = this.graphics;
    const s = size * (1 + pop * 0.12);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push({ x: x + s * Math.cos(angle), y: y + s * Math.sin(angle) });
    }
    // layered thickness
    g.fillStyle(0x111111, alpha * 0.35);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y + 6);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y + 6);
    g.closePath();
    g.fillPath();

    g.fillStyle(color, alpha);
    g.lineStyle(3.5, 0x111111, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // top sheen
    if (alpha > 0.4) {
      g.fillStyle(0xffffff, 0.22 * alpha);
      g.fillCircle(x - s * 0.15, y - s * 0.2, s * 0.28);
    }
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

    // deep void under platform
    this.bg.fillStyle(0x2a0f6b, 0.45);
    this.bg.fillCircle(cx, cy + 40, 260);

    for (const t of tiles) {
      const x = cx + t.x;
      const y = cy + t.y + (t.fallingAt ? Math.min(40, (1 - (t.fallingAt || 0)) * 50) : 0);
      const warn = !!t.fallingAt;
      const color = t.solid ? (warn ? 0xff8c00 : 0xb24bff) : 0x222033;
      const alpha = t.solid ? (warn ? 0.75 + Math.sin(this.timeAcc * 14) * 0.2 : 1) : 0.12;
      const pop = warn ? Math.sin(this.timeAcc * 18) * 0.5 + 0.5 : 0;
      this.drawHex(x, y, 38, color, alpha, pop);
      if (t.solid && !warn) {
        // yellow accent ring
        this.drawHex(x, y, 22, 0xffd200, 0.55, 0);
      }
    }

    const active = new Set<string>();
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      const x = cx + ip.render.x;
      const y = cy + ip.render.y;
      this.drawTrails(ip, cx, cy);
      this.drawStick(x, y, ip.color, 14, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      this.ensureLabel(ip.id, ip.displayName, x, y - 38);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);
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
