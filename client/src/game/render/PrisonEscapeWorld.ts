import Phaser from 'phaser';
import {
  PE_BARS,
  PE_CELL,
  PE_CRATE,
  PE_EXIT,
  PE_VAULT_PAD,
  PE_WALL,
  PE_ZONE_GUARD,
  PE_ZONE_PRISONER,
  peKeyHandOffset,
} from '@mayhem/shared';

type Vec = { x: number; y: number };

type PePlayer = {
  id: string;
  displayName: string;
  color: string;
  role?: string;
  alive: boolean;
  render: Vec;
  target?: Vec;
  prev?: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
  angle?: number;
};

export type PrisonEscapeDrawContext = {
  graphics: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  overlay: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  time: number;
  dt: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  grid: number[][];
  keys: Array<{ id: string; x: number; y: number; state: string; carrierId?: string }>;
  vault: { x: number; y: number; inserted: number; unlocked: boolean };
  exits: Array<{ x: number; y: number; r: number }>;
  beams: Array<{
    guardId: string;
    x: number;
    y: number;
    angle: number;
    length: number;
    halfWidth: number;
  }>;
  captures: Array<{ prisonerId: string; guardId: string; progress: number }>;
  players: PePlayer[];
  localIds: Set<string>;
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  drawTrails: (ip: PePlayer, ox: number, oy: number) => void;
};

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
  size: number;
};

type RelocateRing = { x: number; y: number; life: number };
type SlotPulse = { slot: number; life: number };

const WALL_H = 12;

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

/**
 * Mockup-faithful stone prison: elevated 2.5D walls, vault, keys, scan beams,
 * oversized stickmen, and arcade juice (unlock / relocate / escape).
 */
export class PrisonEscapeWorld {
  private sparks: Spark[] = [];
  private relocateRings: RelocateRing[] = [];
  private slotPulses: SlotPulse[] = [];
  private unlockLife = 0;
  private escapeLife = 0;

  reset() {
    this.sparks = [];
    this.relocateRings = [];
    this.slotPulses = [];
    this.unlockLife = 0;
    this.escapeLife = 0;
  }

  onKeyPickup(x: number, y: number) {
    this.burstSparks(x, y, 0xffd200, 14);
  }

  onKeyInsert(inserted: number, vaultX: number, vaultY: number) {
    this.slotPulses.push({ slot: Math.max(0, inserted - 1), life: 0.85 });
    this.burstSparks(vaultX, vaultY - 18, 0xffe86a, 18);
  }

  onVaultUnlock(vaultX: number, vaultY: number) {
    this.unlockLife = 1.6;
    this.burstSparks(vaultX, vaultY, 0x3dff7a, 28);
    this.burstSparks(vaultX, vaultY, 0xffd200, 16);
  }

  onKeysRelocated(keys: Array<{ x: number; y: number; state: string }>) {
    for (const k of keys) {
      if (k.state !== 'ground') continue;
      this.relocateRings.push({ x: k.x, y: k.y, life: 1.1 });
      this.burstSparks(k.x, k.y, 0xffd200, 10);
    }
  }

  onEscape(x: number, y: number) {
    this.escapeLife = 2.2;
    this.burstSparks(x, y, 0x3dff7a, 32);
    this.burstSparks(x, y, 0xffe86a, 20);
  }

  onCapture(x: number, y: number) {
    this.burstSparks(x, y, 0xff3b3b, 16);
  }

  private burstSparks(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 160;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0.35 + Math.random() * 0.4,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }

  drawSky(bg: Phaser.GameObjects.Graphics, w: number, h: number, time: number) {
    bg.fillStyle(0x12101a, 1);
    bg.fillRect(0, 0, w, h);
    bg.fillStyle(0x2a2238, 0.75);
    bg.fillEllipse(w * 0.5, h * 0.52, w * 0.92, h * 0.76);
    const lamps = [
      [0.18, 0.22],
      [0.82, 0.24],
      [0.5, 0.14],
      [0.28, 0.72],
      [0.72, 0.7],
    ];
    for (let i = 0; i < lamps.length; i++) {
      const [lx, ly] = lamps[i];
      const pulse = 0.06 + Math.sin(time * 1.8 + i) * 0.018;
      bg.fillStyle(0xffb84a, pulse);
      bg.fillCircle(w * lx, h * ly, 110 + i * 8);
    }
    // vignette — dim edges so the stone room reads as a cell
    bg.fillStyle(0x05040a, 0.45);
    bg.fillRect(0, 0, w, h * 0.1);
    bg.fillRect(0, h * 0.88, w, h * 0.12);
    bg.fillRect(0, 0, w * 0.08, h);
    bg.fillRect(w * 0.92, 0, w * 0.08, h);
  }

  draw(ctx: PrisonEscapeDrawContext) {
    const { graphics: g, fx, overlay, grid, cx, cy, dt } = ctx;
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const mapW = cols * PE_CELL;
    const mapH = rows * PE_CELL;
    const ox = cx - mapW / 2;
    const oy = cy - mapH / 2 - 6;

    this.tickFx(dt);

    // Outer stone plinth
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(ox - 14, oy + mapH + 2, mapW + 28, 18, 8);
    g.fillStyle(0x2e2a3a, 1);
    g.fillRoundedRect(ox - 14, oy - 14 - WALL_H, mapW + 28, mapH + 28 + WALL_H, 12);
    g.lineStyle(3.5, 0x111111, 1);
    g.strokeRoundedRect(ox - 14, oy - 14 - WALL_H, mapW + 28, mapH + 28 + WALL_H, 12);
    g.lineStyle(2, 0x6a6480, 0.35);
    g.strokeRoundedRect(ox - 10, oy - 10 - WALL_H, mapW + 20, mapH + 20 + WALL_H, 10);

    // Floors
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        if (cell === PE_WALL || cell === PE_BARS) continue;
        this.drawFloor(g, ox + c * PE_CELL, oy + r * PE_CELL, cell, r, c);
      }
    }

    this.drawSpawnGlows(fx, grid, ox, oy, ctx.time);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === PE_CRATE) this.drawCrate(g, ox + c * PE_CELL, oy + r * PE_CELL);
      }
    }

    this.drawVault(g, fx, ox + ctx.vault.x, oy + ctx.vault.y, ctx.vault, ctx.time);

    for (const ex of ctx.exits) {
      this.drawExit(g, fx, ox + ex.x, oy + ex.y, ex.r, ctx.vault.unlocked, ctx.time);
    }

    // Elevated walls / bars (painter's algorithm by row)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        const x = ox + c * PE_CELL;
        const y = oy + r * PE_CELL;
        if (cell === PE_WALL) this.drawWallBrick(g, x, y, r, c);
        else if (cell === PE_BARS) this.drawBars(g, x, y, r, c);
      }
    }

    this.drawLamps(g, fx, grid, ox, oy, ctx.time);

    // Scan beams AFTER walls/crates so laser visually penetrates solids (no LOS clip).
    for (const beam of ctx.beams) {
      const prog =
        ctx.captures.find((c) => c.guardId === beam.guardId)?.progress ??
        ctx.captures.find((c) => {
          const guard = ctx.players.find((p) => p.id === beam.guardId);
          if (!guard) return false;
          const pr = ctx.players.find((p) => p.id === c.prisonerId);
          return !!pr && Math.hypot(pr.render.x - beam.x, pr.render.y - beam.y) < beam.length;
        })?.progress ??
        0;
      this.drawBeam(
        overlay,
        ox + beam.x,
        oy + beam.y,
        beam.angle,
        beam.length,
        beam.halfWidth,
        ctx.time,
        prog
      );
    }

    for (const ring of this.relocateRings) {
      const t = ring.life;
      const rad = 10 + (1 - t) * 28;
      fx.lineStyle(3, 0xffd200, Math.max(0, t * 0.85));
      fx.strokeCircle(ox + ring.x, oy + ring.y, rad);
      fx.fillStyle(0xffe86a, t * 0.2);
      fx.fillCircle(ox + ring.x, oy + ring.y, rad * 0.45);
    }

    // Ground keys only — carried keys are drawn in the prisoner's hand
    for (const key of ctx.keys) {
      if (key.state !== 'ground') continue;
      const bob = Math.sin(ctx.time * 4.2 + key.x * 0.02) * 3.5;
      this.drawKey(g, fx, ox + key.x, oy + key.y + bob, ctx.time, false);
    }

    // Capture charge bar while charging (1.3s continuous in beam).
    for (const cap of ctx.captures) {
      if (cap.progress <= 0 || cap.progress >= 1) continue;
      const ip = ctx.players.find((p) => p.id === cap.prisonerId);
      if (!ip) continue;
      this.drawCaptureBar(overlay, ox + ip.render.x, oy + ip.render.y - 36, cap.progress);
    }

    const active = new Set<string>();
    const ordered = [...ctx.players].filter((p) => p.alive).sort((a, b) => a.render.y - b.render.y);
    for (const ip of ordered) {
      const x = ox + ip.render.x;
      const y = oy + ip.render.y;
      this.drawMotionLines(fx, ip, ox, oy);
      ctx.drawTrails(ip, ox, oy);
      const isGuard = ip.role === 'guard';
      const carrying = !isGuard && ctx.keys.some((k) => k.state === 'carried' && k.carrierId === ip.id);
      this.drawStick(
        g,
        x,
        y,
        isGuard ? ip.color || '#1B3A6B' : ip.color || '#FF8C00',
        13,
        ctx.localIds.has(ip.id),
        ip.squash,
        ip.hitFlash,
        isGuard,
        ip.angle ?? 0,
        carrying
      );
      ctx.ensureLabel(ip.id, ip.displayName, x, y - 38);
      active.add(ip.id);
    }
    ctx.hideUnusedLabels(active);

    for (const s of this.sparks) {
      const a = Math.max(0, s.life / 0.7);
      fx.fillStyle(s.color, a);
      fx.fillCircle(ox + s.x, oy + s.y, s.size * a);
    }

    if (this.unlockLife > 0) {
      const u = this.unlockLife;
      const vx = ox + ctx.vault.x;
      const vy = oy + ctx.vault.y;
      overlay.lineStyle(4, 0x3dff7a, Math.min(1, u) * 0.9);
      overlay.strokeCircle(vx, vy, 36 + (1.6 - u) * 40);
      overlay.fillStyle(0x3dff7a, u * 0.12);
      overlay.fillCircle(vx, vy, 50 + (1.6 - u) * 20);
    }

    if (this.escapeLife > 0) {
      const e = this.escapeLife;
      overlay.fillStyle(0x3dff7a, Math.min(0.18, e * 0.08));
      overlay.fillRect(0, 0, ctx.width, ctx.height);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + ctx.time * 2;
        const rr = 40 + (2.2 - e) * 80;
        overlay.fillStyle(0xffe86a, e * 0.45);
        overlay.fillCircle(
          ctx.cx + Math.cos(ang) * rr,
          ctx.cy + Math.sin(ang) * rr * 0.7,
          5 + e * 3
        );
      }
    }
  }

  private tickFx(dt: number) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 220 * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.relocateRings.length - 1; i >= 0; i--) {
      this.relocateRings[i].life -= dt;
      if (this.relocateRings[i].life <= 0) this.relocateRings.splice(i, 1);
    }
    for (let i = this.slotPulses.length - 1; i >= 0; i--) {
      this.slotPulses[i].life -= dt;
      if (this.slotPulses[i].life <= 0) this.slotPulses.splice(i, 1);
    }
    if (this.unlockLife > 0) this.unlockLife = Math.max(0, this.unlockLife - dt);
    if (this.escapeLife > 0) this.escapeLife = Math.max(0, this.escapeLife - dt);
  }

  private drawFloor(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    r: number,
    c: number
  ) {
    const checker = (r + c) % 2 === 0;
    let floor = checker ? 0x3c3a48 : 0x343240;
    if (cell === PE_ZONE_PRISONER) floor = checker ? 0x7a4820 : 0x6a3a16;
    if (cell === PE_ZONE_GUARD) floor = checker ? 0x2c4570 : 0x243858;
    if (cell === PE_VAULT_PAD) floor = checker ? 0x4a4860 : 0x3e3c52;
    if (cell === PE_EXIT) floor = checker ? 0x2a5540 : 0x234838;

    g.fillStyle(floor, 1);
    g.fillRect(x, y, PE_CELL, PE_CELL);
    g.fillStyle(0x000000, 0.08);
    g.fillRect(x, y + PE_CELL - 2, PE_CELL, 2);
    g.fillRect(x + PE_CELL - 2, y, 2, PE_CELL);

    if ((r * 3 + c * 5) % 7 === 0 && cell !== PE_ZONE_PRISONER && cell !== PE_ZONE_GUARD) {
      g.fillStyle(0x1c1a24, 0.55);
      g.fillRoundedRect(x + 8, y + 8, PE_CELL - 16, PE_CELL - 16, 2);
      g.lineStyle(1.2, 0x5a5868, 0.55);
      g.strokeRoundedRect(x + 8, y + 8, PE_CELL - 16, PE_CELL - 16, 2);
      g.lineStyle(1, 0x2a2834, 0.7);
      g.lineBetween(x + 8, y + PE_CELL / 2, x + PE_CELL - 8, y + PE_CELL / 2);
      g.lineBetween(x + PE_CELL / 2, y + 8, x + PE_CELL / 2, y + PE_CELL - 8);
      g.lineBetween(x + 8, y + PE_CELL / 2 - 6, x + PE_CELL - 8, y + PE_CELL / 2 - 6);
      g.lineBetween(x + 8, y + PE_CELL / 2 + 6, x + PE_CELL - 8, y + PE_CELL / 2 + 6);
    }

    if (cell === PE_ZONE_PRISONER) {
      g.fillStyle(0xffb040, 0.7);
      g.fillTriangle(x + 10, y + 14, x + 10, y + 28, x + 30, y + 21);
      g.lineStyle(1.5, 0x111111, 0.6);
      g.strokeTriangle(x + 10, y + 14, x + 10, y + 28, x + 30, y + 21);
    }
    if (cell === PE_ZONE_GUARD) {
      g.fillStyle(0x6aa0ff, 0.7);
      g.fillTriangle(x + 30, y + 14, x + 30, y + 28, x + 10, y + 21);
      g.lineStyle(1.5, 0x111111, 0.6);
      g.strokeTriangle(x + 30, y + 14, x + 30, y + 28, x + 10, y + 21);
    }
  }

  private drawSpawnGlows(
    fx: Phaser.GameObjects.Graphics,
    grid: number[][],
    ox: number,
    oy: number,
    time: number
  ) {
    const pulse = 0.18 + Math.sin(time * 2.4) * 0.04;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        const cell = grid[r][c];
        if (cell !== PE_ZONE_PRISONER && cell !== PE_ZONE_GUARD) continue;
        const x = ox + c * PE_CELL + PE_CELL / 2;
        const y = oy + r * PE_CELL + PE_CELL / 2;
        fx.fillStyle(cell === PE_ZONE_PRISONER ? 0xff8c00 : 0x3d6bb3, pulse);
        fx.fillCircle(x, y, 22);
      }
    }
  }

  private drawWallBrick(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, c: number) {
    const checker = (r + c) % 2 === 0;
    const top = checker ? 0x6a6678 : 0x5c5868;
    const face = checker ? 0x4a4658 : 0x3e3a4c;
    const dark = 0x2a2834;

    g.fillStyle(top, 1);
    g.fillRect(x + 1, y + 1 - WALL_H, PE_CELL - 2, PE_CELL - 2);
    g.lineStyle(1, dark, 0.55);
    g.lineBetween(x + 2, y + PE_CELL / 2 - WALL_H, x + PE_CELL - 2, y + PE_CELL / 2 - WALL_H);
    if (checker) {
      g.lineBetween(x + PE_CELL / 2, y + 2 - WALL_H, x + PE_CELL / 2, y + PE_CELL / 2 - WALL_H);
    } else {
      g.lineBetween(x + PE_CELL / 2, y + PE_CELL / 2 - WALL_H, x + PE_CELL / 2, y + PE_CELL - 2 - WALL_H);
    }
    g.fillStyle(0xffffff, 0.07);
    g.fillRect(x + 4, y + 3 - WALL_H, PE_CELL * 0.28, 3);
    g.fillStyle(0x000000, 0.12);
    g.fillRect(x + PE_CELL - 14, y + PE_CELL - 10 - WALL_H, 6, 4);

    g.fillStyle(face, 1);
    g.fillRect(x + 1, y + PE_CELL - 2 - WALL_H, PE_CELL - 2, WALL_H + 1);
    g.lineStyle(1, dark, 0.7);
    g.lineBetween(x + 2, y + PE_CELL - 2 - WALL_H / 2, x + PE_CELL - 2, y + PE_CELL - 2 - WALL_H / 2);

    g.lineStyle(2, 0x111111, 0.9);
    g.strokeRect(x + 1, y + 1 - WALL_H, PE_CELL - 2, PE_CELL - 2 + WALL_H);
  }

  private drawBars(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, c: number) {
    const checker = (r + c) % 2 === 0;
    g.fillStyle(checker ? 0x323044 : 0x2a2838, 1);
    g.fillRect(x, y - WALL_H * 0.4, PE_CELL, PE_CELL + WALL_H * 0.4);
    for (let i = 0; i < 4; i++) {
      const bx = x + 7 + i * 8;
      g.lineStyle(4, 0x111111, 1);
      g.lineBetween(bx, y + 3 - WALL_H * 0.35, bx, y + PE_CELL - 3);
      g.lineStyle(3, 0x9aa0a8, 1);
      g.lineBetween(bx, y + 3 - WALL_H * 0.35, bx, y + PE_CELL - 3);
      g.lineStyle(1, 0xffffff, 0.25);
      g.lineBetween(bx - 1, y + 5 - WALL_H * 0.35, bx - 1, y + PE_CELL - 6);
    }
    g.lineStyle(3, 0x6a7078, 1);
    g.lineBetween(x + 4, y + 8 - WALL_H * 0.2, x + PE_CELL - 4, y + 8 - WALL_H * 0.2);
    g.lineBetween(x + 4, y + PE_CELL - 10, x + PE_CELL - 4, y + PE_CELL - 10);
    g.lineStyle(2, 0x111111, 0.85);
    g.strokeRect(x + 2, y + 2 - WALL_H * 0.35, PE_CELL - 4, PE_CELL - 4 + WALL_H * 0.35);
  }

  private drawCrate(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(x + PE_CELL / 2, y + PE_CELL - 4, PE_CELL - 10, 8);
    g.fillStyle(0x8b5a2b, 1);
    g.fillRoundedRect(x + 6, y + 6, PE_CELL - 12, PE_CELL - 12, 3);
    g.fillStyle(0xa8723a, 1);
    g.fillRoundedRect(x + 8, y + 8, PE_CELL - 16, 8, 2);
    g.lineStyle(2.2, 0x111111, 1);
    g.strokeRoundedRect(x + 6, y + 6, PE_CELL - 12, PE_CELL - 12, 3);
    g.lineStyle(1.6, 0x111111, 0.75);
    g.lineBetween(x + 6, y + PE_CELL / 2, x + PE_CELL - 6, y + PE_CELL / 2);
    g.lineBetween(x + PE_CELL / 2, y + 6, x + PE_CELL / 2, y + PE_CELL - 6);
    g.fillStyle(0xffffff, 0.18);
    g.fillRect(x + 9, y + 9, 9, 3);
  }

  private drawLamps(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    grid: number[][],
    ox: number,
    oy: number,
    time: number
  ) {
    const lampCells = [
      [2, 2],
      [18, 2],
      [2, 12],
      [18, 12],
      [10, 1],
      [10, 13],
      [5, 6],
      [15, 6],
      [1, 6],
      [19, 6],
    ];
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    for (const [c, r] of lampCells) {
      if (r >= rows || c >= cols) continue;
      const x = ox + c * PE_CELL + PE_CELL / 2;
      const y = oy + r * PE_CELL + 6 - (grid[r][c] === PE_WALL ? WALL_H * 0.55 : 0);
      const pulse = 0.55 + Math.sin(time * 2.2 + c + r) * 0.1;
      fx.fillStyle(0xffc45a, 0.14 * pulse);
      fx.fillCircle(x, y + 14, 34);
      fx.fillStyle(0xffb020, 0.08 * pulse);
      fx.fillCircle(x, y + 18, 48);
      // sconce plate
      g.fillStyle(0x3a3648, 1);
      g.fillRoundedRect(x - 6, y - 4, 12, 8, 2);
      g.lineStyle(1.5, 0x111111, 0.8);
      g.strokeRoundedRect(x - 6, y - 4, 12, 8, 2);
      g.fillStyle(0xffe08a, 1);
      g.fillCircle(x, y + 2, 5.5);
      g.fillStyle(0xffb020, 0.9);
      g.fillCircle(x, y + 2, 3.2);
      g.lineStyle(1.5, 0x111111, 0.75);
      g.strokeCircle(x, y + 2, 5.5);
    }
  }

  private drawBeam(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angle: number,
    length: number,
    halfWidth: number,
    time: number,
    captureProgress = 0
  ) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const px = -s;
    const py = c;
    const start = 12;
    const x0 = x + c * start;
    const y0 = y + s * start;
    const x1 = x + c * length;
    const y1 = y + s * length;
    const hot = 0.22 + captureProgress * 0.55;
    const flicker = hot + Math.sin(time * 9 + x * 0.01) * 0.04;

    // floor pool under beam tip
    g.fillStyle(0xff2a2a, flicker * 0.22);
    g.fillEllipse(x1, y1 + 4, halfWidth * 1.6, halfWidth * 0.55);

    // soft outer glow cone
    g.fillStyle(0xff1a1a, flicker * 0.5);
    g.beginPath();
    g.moveTo(x0 + px * halfWidth * 1.25, y0 + py * halfWidth * 1.25);
    g.lineTo(x1 + px * halfWidth * 0.7, y1 + py * halfWidth * 0.7);
    g.lineTo(x1 - px * halfWidth * 0.7, y1 - py * halfWidth * 0.7);
    g.lineTo(x0 - px * halfWidth * 1.25, y0 - py * halfWidth * 1.25);
    g.closePath();
    g.fillPath();

    // bright core
    g.fillStyle(0xff4444, Math.min(0.85, flicker + 0.12));
    g.beginPath();
    g.moveTo(x0 + px * halfWidth * 0.7, y0 + py * halfWidth * 0.7);
    g.lineTo(x1 + px * halfWidth * 0.28, y1 + py * halfWidth * 0.28);
    g.lineTo(x1 - px * halfWidth * 0.28, y1 - py * halfWidth * 0.28);
    g.lineTo(x0 - px * halfWidth * 0.7, y0 - py * halfWidth * 0.7);
    g.closePath();
    g.fillPath();

    // hot center line
    g.lineStyle(2.5, 0xffaaaa, 0.55 + captureProgress * 0.35);
    g.lineBetween(x0, y0, x1, y1);
    g.lineStyle(1.4, 0xff7777, 0.45);
    g.beginPath();
    g.moveTo(x0 + px * halfWidth, y0 + py * halfWidth);
    g.lineTo(x1 + px * halfWidth * 0.35, y1 + py * halfWidth * 0.35);
    g.lineTo(x1 - px * halfWidth * 0.35, y1 - py * halfWidth * 0.35);
    g.lineTo(x0 - px * halfWidth, y0 - py * halfWidth);
    g.closePath();
    g.strokePath();
  }

  private drawVault(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    vault: { inserted: number; unlocked: boolean },
    time: number
  ) {
    const pulse = vault.unlocked ? 0.55 + Math.sin(time * 4) * 0.2 : 0.18 + Math.sin(time * 2) * 0.04;
    fx.fillStyle(vault.unlocked ? 0x3dff7a : 0xffc45a, pulse * 0.4);
    fx.fillCircle(x, y, 48);

    // reinforced body
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(x, y + 34, 70, 16);
    g.fillStyle(0x2a303c, 1);
    g.fillRoundedRect(x - 38, y - 42, 76, 78, 10);
    g.fillStyle(0x3a4454, 1);
    g.fillRoundedRect(x - 34, y - 38, 68, 70, 8);
    g.lineStyle(3.5, 0x111111, 1);
    g.strokeRoundedRect(x - 38, y - 42, 76, 78, 10);
    // rivets
    for (const [rx, ry] of [
      [-30, -34],
      [30, -34],
      [-30, 28],
      [30, 28],
    ] as const) {
      g.fillStyle(0x8a929e, 1);
      g.fillCircle(x + rx, y + ry, 2.5);
      g.lineStyle(1, 0x111111, 0.7);
      g.strokeCircle(x + rx, y + ry, 2.5);
    }

    // Three key slots (top)
    for (let i = 0; i < 3; i++) {
      const kx = x - 20 + i * 20;
      const ky = y - 26;
      const filled = i < vault.inserted;
      const pulseSlot = this.slotPulses.find((p) => p.slot === i);
      g.fillStyle(0x1a1e28, 1);
      g.fillRoundedRect(kx - 9, ky - 9, 18, 22, 4);
      g.lineStyle(2, filled ? 0xffd200 : 0x6a7280, 1);
      g.strokeRoundedRect(kx - 9, ky - 9, 18, 22, 4);
      g.fillStyle(filled ? 0xffd200 : 0x0a0c10, 1);
      g.fillCircle(kx, ky - 1, 5);
      g.fillRect(kx - 1.8, ky - 1, 3.6, 9);
      if (filled) {
        g.fillStyle(0xffe86a, 0.55);
        g.fillCircle(kx, ky, 10);
      }
      if (pulseSlot) {
        fx.fillStyle(0xffe86a, pulseSlot.life * 0.55);
        fx.fillCircle(kx, ky, 14 + (1 - pulseSlot.life) * 10);
      }
    }

    // Hand-crank wheel
    const wheelY = y + 14;
    g.fillStyle(0x5a6270, 1);
    g.fillCircle(x, wheelY, 18);
    g.lineStyle(3, 0x111111, 1);
    g.strokeCircle(x, wheelY, 18);
    g.lineStyle(2.5, 0x8a929e, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + (vault.unlocked ? time * 3 : 0);
      g.lineBetween(x, wheelY, x + Math.cos(a) * 15, wheelY + Math.sin(a) * 15);
    }
    g.fillStyle(0x9aa2ae, 1);
    g.fillCircle(x, wheelY, 6);
    g.lineStyle(2, 0x111111, 1);
    g.strokeCircle(x, wheelY, 6);

    if (vault.unlocked) {
      g.lineStyle(3, 0x3dff7a, 0.95);
      g.strokeRoundedRect(x - 38, y - 42, 76, 78, 10);
    }
  }

  private drawExit(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    unlocked: boolean,
    time: number
  ) {
    const glow = unlocked ? 0.45 + Math.sin(time * 4) * 0.12 : 0.2 + Math.sin(time * 2) * 0.05;
    fx.fillStyle(0x3dff7a, glow * 0.35);
    fx.fillCircle(x, y, r * 0.95);

    // EXIT sign board with readable lettering
    const ink = unlocked ? 0x88ffaa : 0x4aaa70;
    g.fillStyle(0x0d2a18, 0.95);
    g.fillRoundedRect(x - 26, y - 14, 52, 28, 5);
    g.lineStyle(3, unlocked ? 0x3dff7a : 0x2a8050, 0.95);
    g.strokeRoundedRect(x - 26, y - 14, 52, 28, 5);
    g.fillStyle(ink, 1);
    // E
    g.fillRect(x - 20, y - 8, 3, 16);
    g.fillRect(x - 20, y - 8, 9, 3);
    g.fillRect(x - 20, y - 1, 7, 2.5);
    g.fillRect(x - 20, y + 5, 9, 3);
    // X
    g.lineStyle(3, ink, 1);
    g.lineBetween(x - 6, y - 7, x + 4, y + 7);
    g.lineBetween(x + 4, y - 7, x - 6, y + 7);
    // I
    g.fillStyle(ink, 1);
    g.fillRect(x + 7, y - 8, 3.5, 16);
    // T
    g.fillRect(x + 13, y - 8, 11, 3);
    g.fillRect(x + 16.5, y - 8, 3.5, 16);
    if (unlocked) {
      g.lineStyle(2, 0xffffff, 0.35 + Math.sin(time * 5) * 0.1);
      g.strokeRoundedRect(x - 26, y - 14, 52, 28, 5);
    }
  }

  private drawKey(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    time: number,
    carried: boolean
  ) {
    const glow = 0.4 + Math.sin(time * 5) * 0.15;
    fx.fillStyle(0xffd200, glow * (carried ? 0.4 : 0.65));
    fx.fillCircle(x, y, carried ? 14 : 20);
    fx.fillStyle(0xffe86a, glow * 0.25);
    fx.fillCircle(x, y, carried ? 22 : 30);

    // gold key silhouette
    g.fillStyle(0xffd200, 1);
    g.fillCircle(x - 5, y, 8);
    g.fillStyle(0x111111, 1);
    g.fillCircle(x - 5, y, 3);
    g.fillStyle(0xffd200, 1);
    g.fillRect(x + 1, y - 2.5, 16, 5);
    g.fillRect(x + 11, y + 2, 3.5, 6);
    g.fillRect(x + 15.5, y + 2, 3.5, 8);
    g.lineStyle(2, 0x111111, 0.9);
    g.strokeCircle(x - 5, y, 8);
    g.lineStyle(1.5, 0xffffff, 0.35);
    g.strokeCircle(x - 7, y - 3, 2.5);
  }

  private drawCaptureBar(g: Phaser.GameObjects.Graphics, x: number, y: number, progress: number) {
    const w = 36;
    const h = 7;
    g.fillStyle(0x111111, 0.85);
    g.fillRoundedRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2, 4);
    g.fillStyle(0x2a1520, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    g.fillStyle(0xff3b3b, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, Math.max(2, w * progress), h, 3);
    g.lineStyle(1.5, 0xff8888, 0.7);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3);
  }

  private drawMotionLines(
    fx: Phaser.GameObjects.Graphics,
    ip: PePlayer,
    ox: number,
    oy: number
  ) {
    const dx = (ip.target?.x ?? ip.render.x) - (ip.prev?.x ?? ip.render.x);
    const dy = (ip.target?.y ?? ip.render.y) - (ip.prev?.y ?? ip.render.y);
    const speed = Math.hypot(dx, dy);
    if (speed < 2.5 || ip.trail.length < 2) return;
    const ang = Math.atan2(dy, dx) + Math.PI;
    const n = Math.min(5, ip.trail.length);
    for (let i = 0; i < n; i++) {
      const t = ip.trail[ip.trail.length - 1 - i];
      if (!t) continue;
      const a = 0.55 - i * 0.09;
      const len = 12 + i * 5;
      const sx = ox + t.x + Math.cos(ang) * (6 + i * 4);
      const sy = oy + t.y + 10;
      fx.lineStyle(3.8 - i * 0.4, 0xffffff, a);
      fx.lineBetween(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len * 0.3);
    }
  }

  private drawStick(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: string,
    radius: number,
    highlight: boolean,
    squash = 1,
    flash = 0,
    isGuard = false,
    angle = 0,
    carryingKey = false
  ) {
    const sy = squash;
    const sx = 2 - squash;
    const col = flash > 0 ? 0xffffff : hexColor(color);
    const r = radius;
    const limb = Math.max(5.5, r * 0.65);

    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(x, y + r * 1.25, r * 1.35 * sx, r * 0.4);

    const drawLimb = (x1: number, y1: number, x2: number, y2: number) => {
      g.lineStyle(limb + 3.4, 0x111111, 1);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(limb, col, 1);
      g.lineBetween(x1, y1, x2, y2);
    };

    drawLimb(x, y + r * 0.32 * sy, x - r * 0.62 * sx, y + r * 1.22 * sy);
    drawLimb(x, y + r * 0.32 * sy, x + r * 0.62 * sx, y + r * 1.22 * sy);
    const armSwing = (1.15 - squash) * r * 0.4;
    // back arm
    drawLimb(x, y - r * 0.08 * sy, x - r * 0.9 * sx, y + r * 0.3 * sy - armSwing);
    // forward arm — guards: flashlight; prisoners with key: reach toward facing
    const hand = peKeyHandOffset(angle);
    const fxArm = x + hand.x * (r / 13);
    const fyArm = y + hand.y * (r / 13) + r * 0.08;
    if (isGuard || carryingKey) {
      drawLimb(x, y - r * 0.08 * sy, fxArm, fyArm);
    } else {
      drawLimb(x, y - r * 0.08 * sy, x + r * 0.9 * sx, y + r * 0.3 * sy + armSwing);
    }
    drawLimb(x, y - r * 0.42 * sy, x, y + r * 0.45 * sy);

    // Oversized head
    const hr = r * 0.88 * Math.max(sx, sy);
    const hy = y - r * 0.95 * sy;
    g.fillStyle(0x111111, 1);
    g.fillCircle(x, hy, hr + 2.4);
    g.fillStyle(col, 1);
    g.fillCircle(x, hy, hr);
    g.fillStyle(0xffffff, 0.38);
    g.fillCircle(x - hr * 0.32, hy - hr * 0.3, hr * 0.24);

    if (isGuard) {
      // Navy cap
      g.fillStyle(0x0a1a30, 1);
      g.fillEllipse(x, hy - hr * 0.55, hr * 1.2, hr * 0.48);
      g.fillRect(x - hr * 1.0, hy - hr * 0.55, hr * 2.0, hr * 0.38);
      g.fillStyle(0x1a3a6b, 1);
      g.fillRect(x - hr * 0.95, hy - hr * 0.5, hr * 1.9, hr * 0.24);
      g.lineStyle(1.5, 0x111111, 0.8);
      g.strokeEllipse(x, hy - hr * 0.55, hr * 1.2, hr * 0.48);
      // Flashlight body
      g.fillStyle(0x2a2e38, 1);
      g.fillRoundedRect(fxArm - 3, fyArm - 3, 14, 6, 2);
      g.fillStyle(0xffe86a, 0.95);
      g.fillCircle(fxArm + 11, fyArm, 3);
      g.lineStyle(1.2, 0x111111, 0.8);
      g.strokeRoundedRect(fxArm - 3, fyArm - 3, 14, 6, 2);
    } else if (carryingKey) {
      // Gold key held in forward hand
      this.drawHeldKey(g, fxArm, fyArm, angle);
    }

    if (highlight) {
      g.lineStyle(3.5, 0xffd200, 0.95);
      g.strokeCircle(x, y - r * 0.2, r * 1.75);
      g.lineStyle(2, 0xffe86a, 0.4);
      g.strokeCircle(x, y - r * 0.2, r * 1.95);
    }
  }

  /** Compact key silhouette gripped in the prisoner's forward hand. */
  private drawHeldKey(
    g: Phaser.GameObjects.Graphics,
    hx: number,
    hy: number,
    angle: number
  ) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    // Key lies along facing, ring near palm
    const kx = hx + c * 2;
    const ky = hy + s * 1.2;
    g.fillStyle(0xffd200, 0.35);
    g.fillCircle(kx, ky, 11);
    g.fillStyle(0xffd200, 1);
    g.fillCircle(kx - c * 3, ky - s * 3, 5.5);
    g.fillStyle(0x111111, 1);
    g.fillCircle(kx - c * 3, ky - s * 3, 2.2);
    g.fillStyle(0xffd200, 1);
    // Shaft + teeth along facing
    const tipX = kx + c * 12;
    const tipY = ky + s * 12;
    g.lineStyle(4.2, 0x111111, 1);
    g.lineBetween(kx, ky, tipX, tipY);
    g.lineStyle(3.2, 0xffd200, 1);
    g.lineBetween(kx, ky, tipX, tipY);
    const px = -s;
    const py = c;
    g.fillStyle(0xffd200, 1);
    g.fillRect(tipX - 2 + px * 2, tipY - 2 + py * 2, 4, 5);
    g.fillRect(tipX - 2 + px * 5, tipY - 2 + py * 5, 4, 6);
    g.lineStyle(1.5, 0xffffff, 0.35);
    g.strokeCircle(kx - c * 4 - px, ky - s * 4 - py, 2);
  }
}
