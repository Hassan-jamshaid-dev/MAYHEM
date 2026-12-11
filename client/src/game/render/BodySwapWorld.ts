import Phaser from 'phaser';
import { drawLankyFighter, type FighterAnim } from './LankyFighter';

export type BodySwapPlayerView = {
  id: string;
  displayName: string;
  color: string;
  trueColor?: string;
  alive: boolean;
  render: { x: number; y: number };
  prev: { x: number; y: number };
  target: { x: number; y: number };
  squash: number;
  hitFlash: number;
  trail: { x: number; y: number }[];
  hp: number;
  maxHp: number;
  angle: number;
  cooldown?: number;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  size: number;
  kind: 'spark' | 'paint' | 'chip' | 'dust';
};

type SwordTrail = { x: number; y: number; life: number; color: number };

type HpVisual = { display: number; chip: number; pulse: number };

type FighterState = {
  anim: FighterAnim;
  deathT: number;
  wasAlive: boolean;
};

export type BodySwapDrawContext = {
  graphics: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  overlay: Phaser.GameObjects.Graphics;
  bg: Phaser.GameObjects.Graphics;
  time: number;
  dt: number;
  cx: number;
  cy: number;
  arena: { w: number; h: number };
  swordRange: number;
  players: BodySwapPlayerView[];
  localIds: Set<string>;
  shuffleBanner: number;
  shufflesDone: number;
  shufflesTotal: number;
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  onScreenPunch?: (amount: number) => void;
  burst?: (x: number, y: number, color: number, n: number) => void;
};

/**
 * Premium Body Swap world: theatrical arena, combat juice, shuffle VFX,
 * HP chip bars, articulated fighters. Mechanics stay in the sim.
 */
export class BodySwapWorld {
  private particles: Particle[] = [];
  private swordTrails: SwordTrail[] = [];
  private hpVis = new Map<string, HpVisual>();
  private fighterState = new Map<string, FighterState>();
  private clashCooldown = 0;

  reset() {
    this.particles = [];
    this.swordTrails = [];
    this.hpVis.clear();
    this.fighterState.clear();
    this.clashCooldown = 0;
  }

  onShuffle(players: BodySwapPlayerView[]) {
    for (const p of players) {
      this.spawnPaintBurst(p.render.x, p.render.y, this.hex(p.color), 22);
    }
  }

  onHpLoss(x: number, y: number, amount: number) {
    const n = Math.min(10, 3 + Math.floor(amount));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const sp = 40 + Math.random() * 90;
      this.particles.push({
        x,
        y: y - 20,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0.45 + Math.random() * 0.25,
        max: 0.7,
        color: 0xff3b3b,
        size: 3 + Math.random() * 4,
        kind: 'chip',
      });
    }
  }

  private hex(c: string) {
    return Phaser.Display.Color.HexStringToColor(c).color;
  }

  private spawnPaintBurst(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 50,
        life: 0.5 + Math.random() * 0.45,
        max: 0.95,
        color,
        size: 4 + Math.random() * 7,
        kind: 'paint',
      });
    }
  }

  private spawnSparks(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 260;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        life: 0.25 + Math.random() * 0.3,
        max: 0.55,
        color: i % 2 === 0 ? 0xffe86a : 0xffffff,
        size: 2 + Math.random() * 4,
        kind: 'spark',
      });
    }
  }

  updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'spark' ? 120 : 320) * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.swordTrails.length - 1; i >= 0; i--) {
      this.swordTrails[i].life -= dt;
      if (this.swordTrails[i].life <= 0) this.swordTrails.splice(i, 1);
    }
    if (this.clashCooldown > 0) this.clashCooldown = Math.max(0, this.clashCooldown - dt);
  }

  draw(ctx: BodySwapDrawContext) {
    const { graphics: g, fx, overlay, time, dt, cx, cy, arena, swordRange, players } = ctx;
    const ox = cx - arena.w / 2;
    const oy = cy - arena.h / 2;

    this.updateParticles(dt);

    this.drawArenaBackdrop(ctx.bg, cx, cy, arena, time);
    this.drawArenaFloor(g, ox, oy, arena, time);
    this.drawArenaProps(g, ox, oy, arena, time);

    // Clash detection + telegraphs
    const living = players.filter((p) => p.alive);
    for (let i = 0; i < living.length; i++) {
      for (let j = i + 1; j < living.length; j++) {
        const a = living[i];
        const b = living[j];
        const d = Math.hypot(a.render.x - b.render.x, a.render.y - b.render.y);
        if (d > swordRange) continue;
        this.drawClashTelegraph(fx, ox, oy, a, b, swordRange, time);
        if (this.clashCooldown <= 0) {
          const mx = (a.render.x + b.render.x) / 2;
          const my = (a.render.y + b.render.y) / 2;
          this.spawnSparks(mx, my, 10);
          ctx.onScreenPunch?.(0.22);
          this.clashCooldown = 0.12;
        }
      }
    }

    const active = new Set<string>();
    const sorted = [...players].sort((a, b) => a.render.y - b.render.y);

    for (const ip of sorted) {
      this.syncFighterState(ip, dt);
      const st = this.fighterState.get(ip.id)!;
      const x = ox + ip.render.x;
      const y = oy + ip.render.y;

      if (!ip.alive) {
        this.drawDeathMarker(g, x, y, ip.color, st.deathT);
        drawLankyFighter(g, {
          x,
          y,
          color: ip.color,
          angle: ip.angle || 0,
          highlight: false,
          squash: 0.92,
          hitFlash: 0,
          speed: 0,
          time,
          anim: 'dead',
          deathT: st.deathT,
        });
        ctx.ensureLabel(ip.id, `${ip.displayName} ✕`, x, y - 36);
        active.add(ip.id);
        continue;
      }

      this.drawMotionTrail(fx, ox, oy, ip);
      this.updateHpVisual(ip, dt);

      if (ip.cooldown && ip.cooldown > 4.5) {
        const pulse = 0.55 + Math.sin(time * 22) * 0.35;
        g.lineStyle(3.5, 0xffffff, pulse);
        g.strokeCircle(x, y, 32 + Math.sin(time * 18) * 6);
        g.lineStyle(2, 0xffd200, pulse * 0.7);
        g.strokeCircle(x, y, 40 + Math.sin(time * 18) * 4);
      }

      const speed = Math.hypot(ip.target.x - ip.prev.x, ip.target.y - ip.prev.y);
      const tip = { x: 0, y: 0 };
      const isLocal = ctx.localIds.has(ip.id);
      // On shared-screen offline every id is "local" — only show true-color cue
      // when a single local id is present (online / solo), else paint only.
      const showTrueCue = isLocal && ctx.localIds.size <= 1;
      drawLankyFighter(g, {
        x,
        y,
        color: ip.color,
        angle: ip.angle || 0,
        highlight: isLocal,
        squash: ip.squash,
        hitFlash: ip.hitFlash,
        speed,
        time,
        anim: st.anim,
        deathT: 0,
        trueColorCue: showTrueCue ? ip.trueColor || null : null,
        outSwordTip: tip,
      });

      // Blade trail
      this.swordTrails.push({
        x: tip.x - ox,
        y: tip.y - oy,
        life: 0.18,
        color: this.hex(ip.color),
      });

      this.drawHealthBar(g, x, y - 54, ip, this.hpVis.get(ip.id)!);
      const cd =
        ip.cooldown && ip.cooldown > 0 ? `  SWAP ${ip.cooldown.toFixed(1)}s` : '';
      ctx.ensureLabel(ip.id, `${ip.displayName}${cd}`, x, y - 70);
      active.add(ip.id);
    }

    this.drawSwordTrails(fx, ox, oy);
    this.drawLocalParticles(fx, ox, oy);

    if (ctx.shuffleBanner > 0) {
      this.drawShuffleSpectacle(overlay, fx, cx, cy, ctx.shuffleBanner, time);
      active.add('__shuffle__');
      ctx.ensureLabel(
        '__shuffle__',
        `COLORS SHUFFLED!  ${ctx.shufflesDone}/${ctx.shufflesTotal}`,
        cx,
        cy - 98
      );
    }

    ctx.hideUnusedLabels(active);
  }

  /** Style the shuffle label after draw (caller may tweak). */
  styleShuffleLabel(label: Phaser.GameObjects.Text | undefined, alpha: number) {
    if (!label) return;
    label.setFontSize(26);
    label.setFontFamily('"Luckiest Guy", Fredoka, sans-serif');
    label.setAlpha(alpha);
    label.setDepth(40);
  }

  private syncFighterState(ip: BodySwapPlayerView, dt: number) {
    let st = this.fighterState.get(ip.id);
    if (!st) {
      st = { anim: 'idle', deathT: ip.alive ? 0 : 1, wasAlive: ip.alive };
      this.fighterState.set(ip.id, st);
    }
    if (st.wasAlive && !ip.alive) {
      st.deathT = 0;
      st.anim = 'dead';
    }
    st.wasAlive = ip.alive;
    if (!ip.alive) {
      st.anim = 'dead';
      st.deathT = Math.min(1, st.deathT + dt * 2.4);
      return;
    }
    if (ip.hitFlash > 0.08) st.anim = 'hit';
    else {
      const speed = Math.hypot(ip.target.x - ip.prev.x, ip.target.y - ip.prev.y);
      st.anim = speed > 2.5 ? 'walk' : 'idle';
    }
  }

  private updateHpVisual(ip: BodySwapPlayerView, dt: number) {
    let v = this.hpVis.get(ip.id);
    if (!v) {
      v = { display: ip.hp, chip: ip.hp, pulse: 0 };
      this.hpVis.set(ip.id, v);
    }
    if (ip.hp < v.display - 0.2) {
      v.pulse = 1;
      this.onHpLoss(ip.render.x, ip.render.y, v.display - ip.hp);
    }
    v.display = ip.hp;
    // Chip lags behind for drain feel
    if (v.chip > v.display) {
      v.chip = Math.max(v.display, v.chip - (v.chip - v.display) * Math.min(1, dt * 3.2) - dt * 8);
    } else {
      v.chip = v.display;
    }
    if (v.pulse > 0) v.pulse = Math.max(0, v.pulse - dt * 2.5);
  }

  private drawArenaBackdrop(
    bg: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    arena: { w: number; h: number },
    time: number
  ) {
    const w = cx * 2;
    const h = cy * 2;
    // Warm duel sky → emerald haze (distinct from Hex Fall blue)
    bg.fillStyle(0x3ecf7a, 1);
    bg.fillRect(0, 0, w, h * 0.35);
    bg.fillStyle(0x2bb86a, 1);
    bg.fillRect(0, h * 0.35, w, h * 0.35);
    bg.fillStyle(0x1f9a58, 1);
    bg.fillRect(0, h * 0.7, w, h * 0.3);

    // Soft sun bloom behind arena
    bg.fillStyle(0xffe86a, 0.18);
    bg.fillCircle(cx + arena.w * 0.28, cy - arena.h * 0.42, 90);
    bg.fillStyle(0xffffff, 0.08);
    bg.fillCircle(cx - arena.w * 0.2, cy - arena.h * 0.35, 70);

    // Parallax canopy blobs
    for (let i = 0; i < 8; i++) {
      const px = ((i * 137 + time * 8) % (w + 80)) - 40;
      const py = 40 + (i % 4) * 28 + Math.sin(time * 0.6 + i) * 6;
      bg.fillStyle(0x148a48, 0.35);
      bg.fillEllipse(px, py, 70 + (i % 3) * 20, 22);
      bg.fillStyle(0x1db85c, 0.25);
      bg.fillEllipse(px + 18, py - 8, 40, 16);
    }

    // Distant stone ruins (parallax silhouettes)
    const ruins = [
      { x: cx - arena.w * 0.62, y: cy + 20, s: 1.1 },
      { x: cx + arena.w * 0.64, y: cy + 10, s: 0.95 },
      { x: cx - arena.w * 0.48, y: cy + arena.h * 0.35, s: 0.7 },
      { x: cx + arena.w * 0.5, y: cy + arena.h * 0.38, s: 0.75 },
    ];
    for (const r of ruins) {
      bg.fillStyle(0x0f5c34, 0.45);
      bg.fillRoundedRect(r.x - 18 * r.s, r.y - 70 * r.s, 36 * r.s, 90 * r.s, 6);
      bg.fillRoundedRect(r.x - 28 * r.s, r.y - 40 * r.s, 20 * r.s, 55 * r.s, 5);
      bg.fillStyle(0xffd200, 0.25);
      bg.fillCircle(r.x, r.y - 78 * r.s, 8 * r.s);
    }
  }

  private drawArenaFloor(
    g: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    arena: { w: number; h: number },
    time: number
  ) {
    // Outer ring / pit shadow
    g.fillStyle(0x1a0e06, 0.45);
    g.fillRoundedRect(ox - 18, oy - 14, arena.w + 36, arena.h + 36, 28);
    g.fillStyle(0x4a2a12, 0.7);
    g.fillRoundedRect(ox - 12, oy - 8, arena.w + 24, arena.h + 24, 24);

    // Glossy sand/stone floor
    g.fillStyle(0xc9a26b, 1);
    g.lineStyle(5.5, 0x111111, 1);
    g.fillRoundedRect(ox, oy, arena.w, arena.h, 20);
    g.strokeRoundedRect(ox, oy, arena.w, arena.h, 20);

    // Inner vignette board
    g.fillStyle(0xb8894f, 0.55);
    g.fillRoundedRect(ox + 14, oy + 14, arena.w - 28, arena.h - 28, 14);

    // Tile check pattern
    const cols = 8;
    const rows = 5;
    const tw = (arena.w - 40) / cols;
    const th = (arena.h - 40) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 !== 0) continue;
        g.fillStyle(0xa8743e, 0.28);
        g.fillRoundedRect(ox + 20 + c * tw, oy + 20 + r * th, tw - 3, th - 3, 6);
      }
    }

    // Center crest
    const mx = ox + arena.w / 2;
    const my = oy + arena.h / 2;
    g.lineStyle(4, 0x8b5e34, 0.55);
    g.strokeCircle(mx, my, 54);
    g.lineStyle(2.5, 0xffd200, 0.35 + Math.sin(time * 2) * 0.1);
    g.strokeCircle(mx, my, 42);
    g.fillStyle(0xffd200, 0.18);
    g.fillCircle(mx, my, 18);

    // Floor sheen
    g.fillStyle(0xffffff, 0.1);
    g.fillRoundedRect(ox + 24, oy + 18, arena.w - 48, 28, 10);
  }

  private drawArenaProps(
    g: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    arena: { w: number; h: number },
    time: number
  ) {
    const pillars = [
      { x: ox + 28, y: oy + 36 },
      { x: ox + arena.w - 28, y: oy + 36 },
      { x: ox + 28, y: oy + arena.h - 36 },
      { x: ox + arena.w - 28, y: oy + arena.h - 36 },
    ];
    for (const p of pillars) {
      g.fillStyle(0x6b4423, 1);
      g.lineStyle(3, 0x111111, 1);
      g.fillRoundedRect(p.x - 12, p.y - 34, 24, 52, 6);
      g.strokeRoundedRect(p.x - 12, p.y - 34, 24, 52, 6);
      g.fillStyle(0xa87848, 1);
      g.fillRoundedRect(p.x - 8, p.y - 30, 8, 42, 3);
      g.fillStyle(0xd4a574, 1);
      g.fillRoundedRect(p.x - 16, p.y - 40, 32, 12, 4);
      g.strokeRoundedRect(p.x - 16, p.y - 40, 32, 12, 4);
      // Banner
      const bob = Math.sin(time * 3 + p.x * 0.01) * 2;
      g.fillStyle(0x8e2de2, 1);
      g.fillRoundedRect(p.x + 4, p.y - 24 + bob, 16, 28, 3);
      g.lineStyle(2, 0x111111, 1);
      g.strokeRoundedRect(p.x + 4, p.y - 24 + bob, 16, 28, 3);
      g.fillStyle(0xffd200, 1);
      g.fillTriangle(p.x + 12, p.y - 18 + bob, p.x + 8, p.y - 10 + bob, p.x + 16, p.y - 10 + bob);
    }

    // Corner weapon racks / crates
    const crates = [
      { x: ox + 70, y: oy + arena.h - 28 },
      { x: ox + arena.w - 70, y: oy + arena.h - 28 },
    ];
    for (const c of crates) {
      g.fillStyle(0x8b5e34, 1);
      g.lineStyle(2.5, 0x111111, 1);
      g.fillRoundedRect(c.x - 18, c.y - 14, 36, 22, 5);
      g.strokeRoundedRect(c.x - 18, c.y - 14, 36, 22, 5);
      g.fillStyle(0xffffff, 0.15);
      g.fillRoundedRect(c.x - 14, c.y - 11, 28, 6, 3);
    }

    // Torches
    const torches = [
      { x: ox + arena.w * 0.25, y: oy + 10 },
      { x: ox + arena.w * 0.75, y: oy + 10 },
    ];
    for (const t of torches) {
      g.fillStyle(0x4a2a12, 1);
      g.fillRect(t.x - 3, t.y, 6, 18);
      const flicker = 0.7 + Math.sin(time * 14 + t.x) * 0.3;
      g.fillStyle(0xff8c00, 0.55 * flicker);
      g.fillCircle(t.x, t.y - 4, 10);
      g.fillStyle(0xffe86a, 0.9 * flicker);
      g.fillCircle(t.x, t.y - 6, 5);
    }
  }

  private drawClashTelegraph(
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    a: BodySwapPlayerView,
    b: BodySwapPlayerView,
    swordRange: number,
    time: number
  ) {
    const ax = ox + a.render.x;
    const ay = oy + a.render.y;
    const bx = ox + b.render.x;
    const by = oy + b.render.y;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const pulse = 0.4 + Math.sin(time * 20) * 0.25;

    // Range rings under each fighter while tick-damaging
    fx.lineStyle(2.5, 0xff3b3b, 0.35 + pulse * 0.35);
    fx.strokeCircle(ax, ay, swordRange * 0.55);
    fx.strokeCircle(bx, by, swordRange * 0.55);

    // Clash nexus
    fx.fillStyle(0xffe86a, pulse * 0.5);
    fx.fillCircle(mx, my, 12 + Math.sin(time * 26) * 4);
    fx.lineStyle(3, 0xffffff, pulse);
    fx.strokeCircle(mx, my, 18);
    fx.lineStyle(2, 0xffd200, pulse * 0.8);
    fx.lineBetween(ax, ay, bx, by);

    // Spark ticks along the clash line
    for (let i = 0; i < 3; i++) {
      const t = (Math.sin(time * 18 + i * 2) * 0.5 + 0.5 + i * 0.2) % 1;
      fx.fillStyle(0xffffff, 0.8);
      fx.fillCircle(ax + (bx - ax) * t, ay + (by - ay) * t, 2.5);
    }
  }

  private drawMotionTrail(
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    ip: BodySwapPlayerView
  ) {
    if (ip.trail.length < 2) return;
    for (let i = 0; i < ip.trail.length; i++) {
      const t = ip.trail[i];
      const a = (i / ip.trail.length) * 0.32;
      fx.fillStyle(this.hex(ip.color), a);
      fx.fillCircle(ox + t.x, oy + t.y, 3.5 + i * 0.45);
    }
  }

  private drawSwordTrails(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    for (let i = 0; i < this.swordTrails.length - 1; i++) {
      const a = this.swordTrails[i];
      const b = this.swordTrails[i + 1];
      if (a.life <= 0 || b.life <= 0) continue;
      const alpha = Math.min(a.life, b.life) / 0.18;
      fx.lineStyle(5, 0xffffff, alpha * 0.55);
      fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
      fx.lineStyle(2.5, a.color, alpha * 0.7);
      fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
    }
  }

  private drawLocalParticles(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 0.7));
      if (p.kind === 'spark') {
        fx.fillStyle(p.color, a);
        fx.fillCircle(ox + p.x, oy + p.y, p.size * a);
      } else if (p.kind === 'paint') {
        fx.fillStyle(p.color, a * 0.9);
        fx.fillCircle(ox + p.x, oy + p.y, p.size * (0.6 + a * 0.5));
      } else {
        fx.fillStyle(p.color, a);
        fx.fillRect(ox + p.x - p.size / 2, oy + p.y - p.size / 2, p.size, p.size * 1.2);
      }
    }
  }

  private drawHealthBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    ip: BodySwapPlayerView,
    vis: HpVisual
  ) {
    const w = 48;
    const h = 9;
    const max = Math.max(1, ip.maxHp);
    const t = Phaser.Math.Clamp(vis.display / max, 0, 1);
    const chip = Phaser.Math.Clamp(vis.chip / max, 0, 1);

    // Chrome frame
    g.fillStyle(0x111111, 1);
    g.fillRoundedRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, 5);
    g.fillStyle(0x2a2118, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);

    // Chip (lagging damage)
    if (chip > t) {
      g.fillStyle(0xfff0a0, 0.85);
      g.fillRoundedRect(x - w / 2, y - h / 2, Math.max(2, w * chip), h, 3);
    }

    const fill = t > 0.45 ? this.hex(ip.color) : t > 0.2 ? 0xffd200 : 0xff3b3b;
    if (t > 0) {
      g.fillStyle(fill, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, Math.max(3, w * t), h, 3);
      g.fillStyle(0xffffff, 0.4 + vis.pulse * 0.35);
      g.fillRoundedRect(x - w / 2 + 1, y - h / 2 + 1, Math.max(1, w * t - 2), 3, 2);
    }

    if (vis.pulse > 0) {
      g.lineStyle(2.5, 0xff3b3b, vis.pulse);
      g.strokeRoundedRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 4);
    }
  }

  private drawDeathMarker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: string,
    deathT: number
  ) {
    g.fillStyle(0x111111, 0.28 * deathT);
    g.fillEllipse(x, y + 14, 28, 9);
    g.fillStyle(this.hex(color), 0.15 * deathT);
    g.fillCircle(x, y, 20);
  }

  private drawShuffleSpectacle(
    overlay: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    bannerT: number,
    time: number
  ) {
    const alpha = Math.min(1, bannerT * 1.5);
    const pop = 1 + Math.sin(Math.min(1, 1.6 - bannerT) * Math.PI) * 0.12;

    // Full-screen theatrical wash (no identity spoilers)
    overlay.fillStyle(0x111111, 0.28 * alpha);
    overlay.fillRect(cx - 500, cy - 400, 1000, 800);

    // Expanding paint rings
    for (let i = 0; i < 4; i++) {
      const cols = [0x0095ff, 0xffd200, 0xff3b3b, 0x2ed33c];
      const r = 40 + (1.6 - bannerT) * 120 + i * 28;
      fx.lineStyle(6 - i, cols[i], alpha * (0.7 - i * 0.12));
      fx.strokeCircle(cx, cy - 40, r * pop);
    }

    // Banner plate
    overlay.fillStyle(0x111111, 0.45 * alpha);
    overlay.fillRoundedRect(cx - 168 * pop, cy - 128, 336 * pop, 64, 18);
    overlay.fillStyle(0xffd200, 0.98 * alpha);
    overlay.lineStyle(5, 0x111111, alpha);
    overlay.fillRoundedRect(cx - 156 * pop, cy - 122, 312 * pop, 52, 16);
    overlay.strokeRoundedRect(cx - 156 * pop, cy - 122, 312 * pop, 52, 16);
    overlay.fillStyle(0xffffff, 0.28 * alpha);
    overlay.fillRoundedRect(cx - 148 * pop, cy - 118, 296 * pop, 16, 10);

    // Confetti / paint flecks
    for (let i = 0; i < 18; i++) {
      const a = time * 5 + i * 0.55;
      const cols = [0x0095ff, 0xffd200, 0xff3b3b, 0x2ed33c, 0x8e2de2];
      fx.fillStyle(cols[i % cols.length], alpha * 0.95);
      const rx = cx + Math.cos(a) * (100 + (i % 5) * 22);
      const ry = cy - 90 + Math.sin(a * 1.4) * 28 + Math.sin(time * 3 + i) * 8;
      if (i % 3 === 0) fx.fillRect(rx, ry, 5, 8);
      else fx.fillCircle(rx, ry, 3 + (i % 3));
    }

    // Shuffle count pip (still no true IDs)
    overlay.fillStyle(0x111111, 0.55 * alpha);
    overlay.fillRoundedRect(cx - 52, cy - 58, 104, 22, 10);
  }
}
