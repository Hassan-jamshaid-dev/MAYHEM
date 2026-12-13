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
  fireBuff?: number;
};

export type BodySwapBoardView = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type BodySwapBubbleView = {
  id: string;
  x: number;
  y: number;
  r: number;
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
  kind: 'spark' | 'paint' | 'chip' | 'dust' | 'ember' | 'puff' | 'bubble';
};

type SwordTrail = { x: number; y: number; life: number; color: number; fire?: boolean };

type HpVisual = { display: number; chip: number; pulse: number };

type FighterState = {
  anim: FighterAnim;
  deathT: number;
  wasAlive: boolean;
  wasFire: boolean;
};

const MAX_PARTICLES = 80;
const MAX_TRAIL_PER_SWORD = 7;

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
  boards: BodySwapBoardView[];
  bubbles: BodySwapBubbleView[];
  localIds: Set<string>;
  shuffleBanner: number;
  shufflesDone: number;
  shufflesTotal: number;
  ensureLabel: (id: string, name: string, x: number, y: number) => void;
  hideUnusedLabels: (active: Set<string>) => void;
  onScreenPunch?: (amount: number) => void;
  burst?: (x: number, y: number, color: number, n: number) => void;
};

type SwapFx = {
  life: number;
  max: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  colorA: number;
  colorB: number;
};

/**
 * Body Swap sky-party presentation — checkered floating arena, crown screens,
 * crafted boards, glossy fire orbs, mockup-scale swap swirls, juice everywhere.
 */
export class BodySwapWorld {
  private particles: Particle[] = [];
  /** Per-fighter tip trails — never connect tips across players (that looked like fused swords). */
  private swordTrailsByPlayer = new Map<string, SwordTrail[]>();
  private hpVis = new Map<string, HpVisual>();
  private fighterState = new Map<string, FighterState>();
  private clashCooldown = 0;
  private knownBubbles = new Set<string>();
  private swapFx: SwapFx[] = [];
  private vanishIds = new Map<string, number>();

  reset() {
    this.particles = [];
    this.swordTrailsByPlayer.clear();
    this.hpVis.clear();
    this.fighterState.clear();
    this.clashCooldown = 0;
    this.knownBubbles.clear();
    this.swapFx = [];
    this.vanishIds.clear();
  }

  /** Authoritative swap observed — powerful telegraph trail + disappear/reappear. */
  onSwap(a: BodySwapPlayerView, b: BodySwapPlayerView) {
    this.swapFx.push({
      life: 0.55,
      max: 0.55,
      ax: a.render.x,
      ay: a.render.y,
      bx: b.render.x,
      by: b.render.y,
      colorA: this.hex(a.color),
      colorB: this.hex(b.color),
    });
    this.vanishIds.set(a.id, 0.28);
    this.vanishIds.set(b.id, 0.28);
    this.spawnPaintBurst(a.render.x, a.render.y, this.hex(a.color), 10);
    this.spawnPaintBurst(b.render.x, b.render.y, this.hex(b.color), 10);
    this.spawnSparks(a.render.x, a.render.y, 8);
    this.spawnSparks(b.render.x, b.render.y, 8);
  }

  private pushParticle(p: Particle) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  onShuffle(players: BodySwapPlayerView[]) {
    for (const p of players) {
      this.spawnPaintBurst(p.render.x, p.render.y, this.hex(p.color), 14);
    }
  }

  onFirePickup(x: number, y: number) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 220;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 50,
        life: 0.5 + Math.random() * 0.4,
        max: 0.9,
        color: i % 3 === 0 ? 0xffe86a : i % 3 === 1 ? 0xff8c00 : 0xff3b00,
        size: 3.5 + Math.random() * 6,
        kind: 'ember',
      });
    }
    for (let i = 0; i < 6; i++) {
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 40,
        vy: -60 - Math.random() * 80,
        life: 0.55,
        max: 0.7,
        color: 0xffffff,
        size: 6 + Math.random() * 5,
        kind: 'puff',
      });
    }
  }

  onHpLoss(x: number, y: number, amount: number) {
    const n = Math.min(8, 3 + Math.floor(amount));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const sp = 50 + Math.random() * 100;
      this.pushParticle({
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
      const sp = 90 + Math.random() * 240;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 50,
        life: 0.55 + Math.random() * 0.45,
        max: 1,
        color,
        size: 4 + Math.random() * 8,
        kind: 'paint',
      });
    }
  }

  private spawnSparks(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 100 + Math.random() * 280;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        life: 0.28 + Math.random() * 0.3,
        max: 0.55,
        color: i % 2 === 0 ? 0xffe86a : 0xffffff,
        size: 2 + Math.random() * 4,
        kind: 'spark',
      });
    }
  }

  /** Soft float wisp under hovering fighters (not foot-run dust). */
  private spawnFloatWisp(x: number, y: number) {
    this.pushParticle({
      x: x + (Math.random() - 0.5) * 10,
      y: y + 10 + Math.random() * 4,
      vx: (Math.random() - 0.5) * 14,
      vy: -28 - Math.random() * 22,
      life: 0.38 + Math.random() * 0.22,
      max: 0.55,
      color: Math.random() > 0.45 ? 0xb8e8ff : 0xffffff,
      size: 3 + Math.random() * 3.5,
      kind: 'puff',
    });
  }

  private pushSwordTrail(playerId: string, tip: SwordTrail) {
    let trails = this.swordTrailsByPlayer.get(playerId);
    if (!trails) {
      trails = [];
      this.swordTrailsByPlayer.set(playerId, trails);
    }
    trails.push(tip);
    while (trails.length > MAX_TRAIL_PER_SWORD) trails.shift();
  }

  updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'ember') p.vy -= 50 * dt;
      else if (p.kind === 'puff' || p.kind === 'bubble') p.vy -= 12 * dt;
      else p.vy += (p.kind === 'spark' ? 120 : 320) * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (const trails of this.swordTrailsByPlayer.values()) {
      for (let i = trails.length - 1; i >= 0; i--) {
        trails[i].life -= dt;
        if (trails[i].life <= 0) trails.splice(i, 1);
      }
    }
    for (let i = this.swapFx.length - 1; i >= 0; i--) {
      this.swapFx[i].life -= dt;
      if (this.swapFx[i].life <= 0) this.swapFx.splice(i, 1);
    }
    for (const [id, t] of this.vanishIds) {
      const next = t - dt;
      if (next <= 0) this.vanishIds.delete(id);
      else this.vanishIds.set(id, next);
    }
    if (this.clashCooldown > 0) this.clashCooldown = Math.max(0, this.clashCooldown - dt);
  }

  draw(ctx: BodySwapDrawContext) {
    const { graphics: g, fx, overlay, time, dt, cx, cy, arena, swordRange, players, boards, bubbles } =
      ctx;
    const ox = cx - arena.w / 2;
    const oy = cy - arena.h / 2;

    this.updateParticles(dt);
    this.syncBubbleFx(bubbles);

    this.drawArenaBackdrop(ctx.bg, cx, cy, arena, time);
    this.drawFloatingArena(g, ox, oy, arena, time);
    this.drawBoards(g, ox, oy, boards, time);
    this.drawBubbles(g, fx, ox, oy, bubbles, time);
    this.drawSwapFx(fx, ox, oy, time);
    this.drawLocalTargetTelegraph(fx, ox, oy, players, ctx.localIds, time);

    const living = players.filter((p) => p.alive);
    for (let i = 0; i < living.length; i++) {
      for (let j = i + 1; j < living.length; j++) {
        const a = living[i];
        const b = living[j];
        const d = Math.hypot(a.render.x - b.render.x, a.render.y - b.render.y);
        if (d > swordRange) continue;
        this.drawClashTelegraph(fx, ox, oy, a, b, time);
        if (this.clashCooldown <= 0) {
          const mx = (a.render.x + b.render.x) / 2;
          const my = (a.render.y + b.render.y) / 2;
          this.spawnSparks(mx, my, 5);
          ctx.onScreenPunch?.(0.14);
          this.clashCooldown = 0.2;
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
      const onFire = (ip.fireBuff ?? 0) > 0;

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

      const speed = Math.hypot(ip.target.x - ip.prev.x, ip.target.y - ip.prev.y);
      if (speed > 3.5 && Math.random() < dt * 5) this.spawnFloatWisp(ip.render.x, ip.render.y);

      const vanish = this.vanishIds.get(ip.id) ?? 0;
      if (vanish > 0) {
        // Disappear / reappear shell during authoritative swap
        const pulse = vanish / 0.28;
        fx.fillStyle(0xffffff, 0.35 * pulse);
        fx.fillCircle(x, y - 8, 36 * (1.2 - pulse * 0.4));
        fx.lineStyle(3, 0xffe86a, 0.7 * pulse);
        fx.strokeCircle(x, y - 8, 28 + (1 - pulse) * 30);
      }

      if (ip.cooldown && ip.cooldown > 4.5) {
        this.drawSwapBurst(fx, x, y, time, ip.cooldown);
      }

      if (onFire) {
        this.drawFireAura(fx, x, y, time);
        if (Math.random() < dt * 10) {
          this.pushParticle({
            x: ip.render.x + (Math.random() - 0.5) * 18,
            y: ip.render.y - 8 - Math.random() * 22,
            vx: (Math.random() - 0.5) * 30,
            vy: -45 - Math.random() * 55,
            life: 0.32 + Math.random() * 0.25,
            max: 0.55,
            color: Math.random() > 0.5 ? 0xff8c00 : 0xffe86a,
            size: 2.5 + Math.random() * 3.5,
            kind: 'ember',
          });
        }
      }

      const tip = { x: 0, y: 0 };
      const isLocal = ctx.localIds.has(ip.id);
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
        fireSword: onFire,
      });

      this.pushSwordTrail(ip.id, {
        x: tip.x - ox,
        y: tip.y - oy,
        life: onFire ? 0.22 : 0.14,
        color: onFire ? 0xff8c00 : this.hex(ip.color),
        fire: onFire,
      });

      this.drawHealthBar(g, x, y - 56, ip, this.hpVis.get(ip.id)!);
      const cd = ip.cooldown && ip.cooldown > 0 ? `  SWAP ${ip.cooldown.toFixed(1)}s` : '';
      const fireTag = onFire ? `  FIRE ${ip.fireBuff!.toFixed(0)}s` : '';
      ctx.ensureLabel(ip.id, `${ip.displayName}${cd}${fireTag}`, x, y - 72);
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

  styleShuffleLabel(label: Phaser.GameObjects.Text | undefined, alpha: number) {
    if (!label) return;
    label.setFontSize(26);
    label.setFontFamily('"Luckiest Guy", Fredoka, sans-serif');
    label.setAlpha(alpha);
    label.setDepth(40);
  }

  private syncBubbleFx(bubbles: BodySwapBubbleView[]) {
    const now = new Set(bubbles.map((b) => b.id));
    for (const b of bubbles) {
      if (!this.knownBubbles.has(b.id)) {
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2;
          this.pushParticle({
            x: b.x,
            y: b.y,
            vx: Math.cos(a) * (50 + Math.random() * 70),
            vy: Math.sin(a) * (50 + Math.random() * 70) - 20,
            life: 0.45,
            max: 0.55,
            color: 0xffe86a,
            size: 3.5,
            kind: 'bubble',
          });
        }
      }
    }
    this.knownBubbles = now;
  }

  private syncFighterState(ip: BodySwapPlayerView, dt: number) {
    let st = this.fighterState.get(ip.id);
    if (!st) {
      st = {
        anim: 'idle',
        deathT: ip.alive ? 0 : 1,
        wasAlive: ip.alive,
        wasFire: (ip.fireBuff ?? 0) > 0,
      };
      this.fighterState.set(ip.id, st);
    }
    const onFire = (ip.fireBuff ?? 0) > 0;
    if (!st.wasFire && onFire) this.onFirePickup(ip.render.x, ip.render.y);
    st.wasFire = onFire;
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
    else if (ip.cooldown && ip.cooldown > 4.6) st.anim = 'attack';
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
    bg.fillStyle(0x6ed4ff, 1);
    bg.fillRect(0, 0, w, h * 0.28);
    bg.fillStyle(0x52c0f8, 1);
    bg.fillRect(0, h * 0.28, w, h * 0.22);
    bg.fillStyle(0x3eacf0, 1);
    bg.fillRect(0, h * 0.5, w, h * 0.22);
    bg.fillStyle(0x2f96e0, 1);
    bg.fillRect(0, h * 0.72, w, h * 0.28);

    const sx = cx + arena.w * 0.34;
    const sy = cy - arena.h * 0.5;
    bg.fillStyle(0xffe86a, 0.28);
    bg.fillCircle(sx, sy, 130);
    bg.fillStyle(0xffffff, 0.18);
    bg.fillCircle(sx, sy, 58);
    bg.fillStyle(0xfff8d0, 0.55);
    bg.fillCircle(sx, sy, 28);

    for (let i = 0; i < 14; i++) {
      const px = ((i * 173 + time * 14) % (w + 160)) - 80;
      const py = 28 + (i % 6) * 30 + Math.sin(time * 0.55 + i) * 9;
      const scale = 0.85 + (i % 4) * 0.12;
      bg.fillStyle(0xffffff, 0.62);
      bg.fillEllipse(px, py, 78 * scale, 28 * scale);
      bg.fillEllipse(px + 32 * scale, py - 8 * scale, 54 * scale, 22 * scale);
      bg.fillEllipse(px - 28 * scale, py + 3 * scale, 46 * scale, 20 * scale);
    }

    const towers = [
      { x: cx - arena.w * 0.78, y: cy - 40, th: 110 },
      { x: cx + arena.w * 0.82, y: cy - 20, th: 95 },
      { x: cx - arena.w * 0.55, y: cy + arena.h * 0.35, th: 70 },
    ];
    for (const t of towers) {
      bg.fillStyle(0x9a8bb0, 0.55);
      bg.fillRoundedRect(t.x - 7, t.y - t.th, 14, t.th, 4);
      bg.fillStyle(0x6b3ab5, 0.7);
      bg.fillTriangle(t.x, t.y - t.th - 18, t.x - 10, t.y - t.th, t.x + 10, t.y - t.th);
      bg.fillStyle(0xffd200, 0.85);
      bg.fillCircle(t.x, t.y - t.th - 22, 5);
    }

    const islands = [
      { x: cx - arena.w * 0.72, y: cy + 36, s: 1.25 },
      { x: cx + arena.w * 0.74, y: cy + 22, s: 1.1 },
      { x: cx - arena.w * 0.4, y: cy + arena.h * 0.44, s: 0.78 },
      { x: cx + arena.w * 0.5, y: cy + arena.h * 0.42, s: 0.88 },
      { x: cx + arena.w * 0.18, y: cy - arena.h * 0.42, s: 0.65 },
    ];
    for (const isl of islands) {
      bg.fillStyle(0x111111, 0.15);
      bg.fillEllipse(isl.x, isl.y + 14 * isl.s, 78 * isl.s, 18 * isl.s);
      bg.fillStyle(0x8d6e63, 0.85);
      bg.fillEllipse(isl.x, isl.y + 10 * isl.s, 62 * isl.s, 18 * isl.s);
      bg.fillStyle(0x3ddc78, 0.95);
      bg.fillEllipse(isl.x, isl.y, 78 * isl.s, 24 * isl.s);
      bg.fillStyle(0x2eb85c, 0.9);
      bg.fillEllipse(isl.x, isl.y + 6 * isl.s, 64 * isl.s, 16 * isl.s);
      for (let ti = 0; ti < 3; ti++) {
        const tx = isl.x + (ti - 1) * 18 * isl.s;
        bg.fillStyle(0x6b4220, 0.9);
        bg.fillRect(tx - 2 * isl.s, isl.y - 28 * isl.s, 4 * isl.s, 22 * isl.s);
        bg.fillStyle(0x1e9b4a, 0.95);
        bg.fillCircle(tx, isl.y - 32 * isl.s, 10 * isl.s);
        bg.fillCircle(tx - 6 * isl.s, isl.y - 26 * isl.s, 7 * isl.s);
        bg.fillCircle(tx + 6 * isl.s, isl.y - 26 * isl.s, 7 * isl.s);
      }
    }

    const bx = cx + Math.sin(time * 0.22) * 50 + arena.w * 0.12;
    const by = cy - arena.h * 0.4 + Math.sin(time * 0.65) * 7;
    bg.fillStyle(0x111111, 0.18);
    bg.fillEllipse(bx + 4, by + 18, 50, 12);
    bg.fillStyle(0xff7a3a, 1);
    bg.fillEllipse(bx, by, 68, 34);
    bg.fillStyle(0xffa060, 0.95);
    bg.fillEllipse(bx - 10, by - 8, 34, 16);
    bg.fillStyle(0x6b3ab5, 1);
    bg.fillEllipse(bx + 8, by + 2, 22, 18);
    bg.fillStyle(0x4a1f8e, 1);
    bg.fillRoundedRect(bx - 16, by + 14, 32, 14, 4);
    bg.fillStyle(0xffd200, 1);
    bg.fillCircle(bx - 22, by - 2, 5);
  }

  /** Glossy checkered floating platform + rails + crown screens. */
  private drawFloatingArena(
    g: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    arena: { w: number; h: number },
    time: number
  ) {
    const ax = ox;
    const ay = oy;
    const aw = arena.w;
    const ah = arena.h;

    g.fillStyle(0xffffff, 0.14);
    g.fillEllipse(ax + aw / 2, ay + ah / 2 + 36, aw * 1.05, ah * 0.62);
    g.fillStyle(0x1a0a40, 0.35);
    g.fillRoundedRect(ax + 10, ay + 18, aw, ah, 28);

    g.fillStyle(0x3a1a78, 1);
    g.fillRoundedRect(ax - 6, ay + 8, aw + 12, ah + 10, 26);
    g.fillStyle(0x4a2a90, 1);
    g.fillRoundedRect(ax - 4, ay + 4, aw + 8, ah + 6, 24);

    const cols = 10;
    const rows = 7;
    const gap = 5;
    const tw = (aw - gap * (cols + 1)) / cols;
    const th = (ah - gap * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const alt = (r + c) % 2 === 0;
        const tx = ax + gap + c * (tw + gap);
        const ty = ay + gap + r * (th + gap);
        const isCrown = r === Math.floor(rows / 2) && c === Math.floor(cols / 2);
        g.fillStyle(isCrown ? 0x6b3ab5 : alt ? 0x3dbfff : 0xffd200, 1);
        g.fillRoundedRect(tx, ty, tw, th, 10);
        g.lineStyle(2.5, 0x111111, 0.5);
        g.strokeRoundedRect(tx, ty, tw, th, 10);
        g.fillStyle(0xffffff, isCrown ? 0.28 : 0.3);
        g.fillRoundedRect(tx + 4, ty + 3, tw - 8, th * 0.28, 6);
        g.fillStyle(0x000000, 0.12);
        g.fillRoundedRect(tx + 3, ty + th - 7, tw - 6, 5, 3);
        if (isCrown) {
          const cx = tx + tw / 2;
          const cy = ty + th / 2 + 2;
          g.fillStyle(0xffd200, 1);
          g.fillTriangle(cx - 10, cy + 6, cx - 6, cy - 8, cx - 2, cy + 2);
          g.fillTriangle(cx - 4, cy + 2, cx, cy - 10, cx + 4, cy + 2);
          g.fillTriangle(cx + 2, cy + 2, cx + 6, cy - 8, cx + 10, cy + 6);
          g.fillStyle(0xffe86a, 1);
          g.fillRoundedRect(cx - 11, cy + 4, 22, 5, 2);
        }
      }
    }

    g.lineStyle(14, 0x4a1f8e, 1);
    g.strokeRoundedRect(ax - 14, ay - 14, aw + 28, ah + 28, 30);
    g.lineStyle(8, 0x6b3ab5, 1);
    g.strokeRoundedRect(ax - 12, ay - 12, aw + 24, ah + 24, 28);
    g.lineStyle(5, 0xffd200, 1);
    g.strokeRoundedRect(ax - 8, ay - 8, aw + 16, ah + 16, 24);
    g.lineStyle(3, 0x3dbfff, 0.85);
    g.strokeRoundedRect(ax - 5, ay - 5, aw + 10, ah + 10, 22);

    const posts = [
      [ax - 12, ay - 12],
      [ax + aw + 12, ay - 12],
      [ax - 12, ay + ah + 12],
      [ax + aw + 12, ay + ah + 12],
    ];
    for (const [px, py] of posts) {
      g.fillStyle(0x111111, 1);
      g.fillCircle(px, py, 14);
      g.fillStyle(0x6b3ab5, 1);
      g.fillCircle(px, py, 12);
      g.fillStyle(0xffd200, 1);
      g.fillCircle(px, py, 6);
      g.fillStyle(0xffffff, 0.4);
      g.fillCircle(px - 3, py - 3, 3);
    }

    this.drawCrownScreen(g, ax + aw * 0.22, ay - 28, time);
    this.drawCrownScreen(g, ax + aw * 0.78, ay - 28, time + 1);
    this.drawCrownScreen(g, ax + aw * 0.5, ay + ah + 28, time + 2);
    this.drawCrownScreen(g, ax - 28, ay + ah * 0.5, time + 0.5, true);
    this.drawCrownScreen(g, ax + aw + 28, ay + ah * 0.5, time + 1.5, true);

    for (const side of [-1, 1] as const) {
      const bx = ax + (side < 0 ? -22 : aw + 22);
      const by = ay + ah * 0.28;
      g.fillStyle(0x6b3ab5, 0.95);
      g.fillRoundedRect(bx - 10, by, 20, 48, 4);
      g.fillStyle(0xffd200, 1);
      g.fillTriangle(bx - 6, by + 18, bx, by + 8, bx + 6, by + 18);
      g.fillRoundedRect(bx - 7, by + 18, 14, 4, 1);
    }
  }

  private drawCrownScreen(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    time: number,
    vertical = false
  ) {
    const w = vertical ? 22 : 56;
    const h = vertical ? 44 : 28;
    const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
    g.fillStyle(0x111111, 1);
    g.fillRoundedRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, 8);
    g.fillStyle(0x2a0b5c, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 6);
    g.fillStyle(0x4a1f8e, 0.9);
    g.fillRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 4);
    g.fillStyle(0xffd200, pulse);
    g.fillTriangle(x - 8, y + 4, x - 4, y - 8, x, y + 1);
    g.fillTriangle(x - 3, y + 1, x, y - 10, x + 3, y + 1);
    g.fillTriangle(x, y + 1, x + 4, y - 8, x + 8, y + 4);
    g.fillStyle(0xffe86a, pulse);
    g.fillRoundedRect(x - 9, y + 3, 18, 4, 1);
    g.fillStyle(0xffffff, 0.35 * pulse);
    g.fillCircle(x - w * 0.28, y - h * 0.22, 4);
  }

  private drawBoards(
    g: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    boards: BodySwapBoardView[],
    time: number
  ) {
    for (const b of boards) {
      const bob = Math.sin(time * 1.8 + b.x * 0.02 + b.y * 0.015) * 2.2;
      const x = ox + b.x;
      const y = oy + b.y + bob;
      const hw = b.w / 2;
      const hh = b.h / 2;

      g.fillStyle(0x111111, 0.32);
      g.fillEllipse(x + 2, y + hh + 8, b.w * 1.05, b.h * 0.7);

      // Stacked plank layers for crafted wood look
      g.fillStyle(0x5a3818, 1);
      g.fillRoundedRect(x - hw - 2, y - hh + 3, b.w + 4, b.h + 2, 5);
      g.fillStyle(0x8b5a2b, 1);
      g.lineStyle(3, 0x111111, 1);
      g.fillRoundedRect(x - hw, y - hh, b.w, b.h, 5);
      g.strokeRoundedRect(x - hw, y - hh, b.w, b.h, 5);

      // Individual plank seams
      const planks = 3;
      for (let i = 1; i < planks; i++) {
        const py = y - hh + (b.h / planks) * i;
        g.lineStyle(1.8, 0x5a3818, 0.7);
        g.lineBetween(x - hw + 3, py, x + hw - 3, py);
      }
      g.lineStyle(1.2, 0xa06a35, 0.45);
      g.lineBetween(x - hw + 5, y - 1, x + hw - 5, y - 1);
      g.lineBetween(x - hw + 7, y + 4, x + hw - 7, y + 4);

      // Top varnish sheen
      g.fillStyle(0xe8c090, 0.45);
      g.fillRoundedRect(x - hw + 3, y - hh + 2, b.w - 6, Math.max(3, b.h * 0.32), 3);

      // Metal corner brackets + nails
      g.fillStyle(0x6a6a72, 0.9);
      g.fillRect(x - hw + 2, y - hh + 2, 6, 6);
      g.fillRect(x + hw - 8, y - hh + 2, 6, 6);
      g.fillRect(x - hw + 2, y + hh - 8, 6, 6);
      g.fillRect(x + hw - 8, y + hh - 8, 6, 6);
      g.fillStyle(0x2a1a10, 0.9);
      g.fillCircle(x - hw * 0.35, y, 2);
      g.fillCircle(x + hw * 0.35, y, 2);
      g.fillCircle(x, y - hh * 0.25, 1.6);
      g.fillCircle(x, y + hh * 0.25, 1.6);
      g.fillStyle(0xc0c0c8, 0.7);
      g.fillCircle(x - hw * 0.35 - 0.4, y - 0.4, 0.7);
      g.fillCircle(x + hw * 0.35 - 0.4, y - 0.4, 0.7);
    }
  }

  private drawBubbles(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    bubbles: BodySwapBubbleView[],
    time: number
  ) {
    for (const b of bubbles) {
      const bob = Math.sin(time * 3.2 + b.x * 0.03) * 5;
      const pulse = 0.88 + Math.sin(time * 5.5 + b.y) * 0.12;
      const x = ox + b.x;
      const y = oy + b.y + bob;
      const r = b.r * pulse * 1.15;

      // Soft ground shadow
      g.fillStyle(0x111111, 0.2);
      g.fillEllipse(x, y + r + 4, r * 1.4, r * 0.45);

      // Outer glow rings
      fx.fillStyle(0xff8c00, 0.18);
      fx.fillCircle(x, y, r + 14);
      fx.lineStyle(2.5, 0xffe86a, 0.5 + Math.sin(time * 9) * 0.25);
      fx.strokeCircle(x, y, r + 8);
      fx.lineStyle(1.5, 0xffffff, 0.35);
      fx.strokeCircle(x, y, r + 18 + Math.sin(time * 6) * 3);

      // Glossy orb body
      g.fillStyle(0xff3b00, 0.45);
      g.fillCircle(x, y, r);
      g.fillStyle(0xff8c00, 0.75);
      g.fillCircle(x, y, r * 0.88);
      g.fillStyle(0xffb040, 0.85);
      g.fillCircle(x - r * 0.08, y - r * 0.08, r * 0.72);
      // Specular
      g.fillStyle(0xffffff, 0.7);
      g.fillCircle(x - r * 0.32, y - r * 0.38, r * 0.28);
      g.fillStyle(0xffffff, 0.35);
      g.fillCircle(x + r * 0.22, y + r * 0.28, r * 0.14);
      g.lineStyle(3, 0xffffff, 0.85);
      g.strokeCircle(x, y, r);
      g.lineStyle(2, 0xffe86a, 0.6);
      g.strokeCircle(x, y, r * 0.92);

      // Fire glyph
      g.fillStyle(0xff2200, 1);
      g.fillTriangle(x, y - r * 0.48, x - r * 0.3, y + r * 0.22, x + r * 0.3, y + r * 0.22);
      g.fillStyle(0xffe86a, 1);
      g.fillTriangle(x, y - r * 0.18, x - r * 0.15, y + r * 0.24, x + r * 0.15, y + r * 0.24);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(x, y + r * 0.04, r * 0.1);
    }
  }

  /** Curved targeting arrow from each local fighter to nearest living foe. */
  private drawLocalTargetTelegraph(
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    players: BodySwapPlayerView[],
    localIds: Set<string>,
    time: number
  ) {
    for (const me of players) {
      if (!me.alive || !localIds.has(me.id)) continue;
      if ((me.cooldown ?? 0) > 0.05) continue;
      let best: BodySwapPlayerView | null = null;
      let bestD = Infinity;
      for (const o of players) {
        if (!o.alive || o.id === me.id) continue;
        const d = Math.hypot(o.render.x - me.render.x, o.render.y - me.render.y);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
      if (!best) continue;

      const ax = ox + me.render.x;
      const ay = oy + me.render.y;
      const bx = ox + best.render.x;
      const by = oy + best.render.y;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 - 28 - Math.sin(time * 4) * 4;
      const pulse = 0.55 + Math.sin(time * 6) * 0.25;

      // Soft energy bubbles on both ends
      fx.fillStyle(0xffffff, 0.12 * pulse);
      fx.fillCircle(ax, ay - 6, 34);
      fx.fillStyle(0xffe86a, 0.16 * pulse);
      fx.fillCircle(bx, by - 6, 36);
      fx.lineStyle(2.5, 0xffffff, 0.55 * pulse);
      fx.strokeCircle(bx, by - 6, 30 + Math.sin(time * 8) * 3);

      // Curved trail
      fx.lineStyle(5, 0x111111, 0.35 * pulse);
      this.strokeCurve(fx, ax, ay - 10, mx, my, bx, by - 10);
      fx.lineStyle(3, 0xffffff, 0.85 * pulse);
      this.strokeCurve(fx, ax, ay - 10, mx, my, bx, by - 10);
      fx.lineStyle(2, 0xffe86a, 0.7 * pulse);
      this.strokeCurve(fx, ax, ay - 10, mx, my, bx, by - 10);

      // Arrow head at target
      const ang = Math.atan2(by - my, bx - mx);
      const hx = bx - Math.cos(ang) * 18;
      const hy = by - 10 - Math.sin(ang) * 18;
      fx.fillStyle(0xffffff, 0.95 * pulse);
      fx.fillTriangle(
        bx,
        by - 10,
        hx + Math.cos(ang + 1.4) * 10,
        hy + Math.sin(ang + 1.4) * 10,
        hx + Math.cos(ang - 1.4) * 10,
        hy + Math.sin(ang - 1.4) * 10
      );
    }
  }

  private strokeCurve(
    fx: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number
  ) {
    fx.beginPath();
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = 1 - t;
      const px = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const py = u * u * y0 + 2 * u * t * cy + t * t * y1;
      if (i === 0) fx.moveTo(px, py);
      else fx.lineTo(px, py);
    }
    fx.strokePath();
  }

  private drawSwapFx(fx: Phaser.GameObjects.Graphics, ox: number, oy: number, time: number) {
    for (const s of this.swapFx) {
      const a = Math.max(0, s.life / s.max);
      const ax = ox + s.ax;
      const ay = oy + s.ay;
      const bx = ox + s.bx;
      const by = oy + s.by;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 - 40 * a;

      fx.lineStyle(8, 0xffffff, a * 0.35);
      this.strokeCurve(fx, ax, ay, mx, my, bx, by);
      fx.lineStyle(4, s.colorA, a * 0.8);
      this.strokeCurve(fx, ax, ay, mx, my, bx, by);
      fx.lineStyle(4, s.colorB, a * 0.8);
      this.strokeCurve(fx, bx, by, mx, my + 12, ax, ay);

      fx.fillStyle(0xffffff, a * 0.5);
      fx.fillCircle(ax, ay, 22 * a);
      fx.fillCircle(bx, by, 22 * a);
      fx.fillStyle(0xffe86a, a * 0.4);
      fx.fillCircle(mx, my, 16 + Math.sin(time * 20) * 4);
    }
  }

  /** Big white swirl + directional arrows — mockup swap VFX. */
  private drawSwapBurst(
    fx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    time: number,
    cooldown: number
  ) {
    const intensity = Math.min(1, (cooldown - 4.5) / 0.5);
    const pulse = 0.65 + Math.sin(time * 20) * 0.35;
    const a = intensity * pulse;

    // Soft bloom
    fx.fillStyle(0xffffff, 0.12 * a);
    fx.fillCircle(x, y, 70);
    fx.fillStyle(0xffe86a, 0.1 * a);
    fx.fillCircle(x, y, 52);

    // Concentric swirl rings
    for (let ring = 0; ring < 3; ring++) {
      const rr = 28 + ring * 14 + Math.sin(time * 16 + ring) * 4;
      fx.lineStyle(4.5 - ring, ring === 0 ? 0xffffff : 0xffe86a, a * (0.95 - ring * 0.2));
      fx.beginPath();
      const segs = 28;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const ang = time * 5 + ring * 0.8 + t * Math.PI * 1.65;
        const rad = rr + Math.sin(t * Math.PI * 4 + time * 8) * 3;
        const px = x + Math.cos(ang) * rad;
        const py = y + Math.sin(ang) * rad * 0.72;
        if (i === 0) fx.moveTo(px, py);
        else fx.lineTo(px, py);
      }
      fx.strokePath();
    }

    // Bold directional arrows orbiting
    for (let i = 0; i < 4; i++) {
      const a0 = time * 7 + (i * Math.PI) / 2;
      const r = 44;
      const x1 = x + Math.cos(a0) * r;
      const y1 = y + Math.sin(a0) * r * 0.72;
      const x2 = x + Math.cos(a0 + 0.85) * r;
      const y2 = y + Math.sin(a0 + 0.85) * r * 0.72;
      fx.lineStyle(5, 0x111111, a * 0.5);
      fx.lineBetween(x1, y1, x2, y2);
      fx.lineStyle(3.5, 0xffffff, a);
      fx.lineBetween(x1, y1, x2, y2);
      const nx = Math.cos(a0 + 0.85);
      const ny = Math.sin(a0 + 0.85);
      const px = -ny;
      const py = nx;
      fx.fillStyle(0xffffff, a);
      fx.fillTriangle(
        x2,
        y2,
        x2 - nx * 12 + px * 7,
        y2 - ny * 12 + py * 7,
        x2 - nx * 12 - px * 7,
        y2 - ny * 12 - py * 7
      );
      fx.fillStyle(0xffe86a, a * 0.7);
      fx.fillCircle(x1, y1, 3);
    }

    // Sparkles
    for (let i = 0; i < 8; i++) {
      const ang = time * 4 + i * 0.8;
      const rad = 36 + (i % 3) * 10;
      fx.fillStyle(0xffffff, a * (0.5 + (i % 2) * 0.4));
      fx.fillCircle(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad * 0.7, 2 + (i % 3));
    }
  }

  private drawFireAura(fx: Phaser.GameObjects.Graphics, x: number, y: number, time: number) {
    const pulse = 0.45 + Math.sin(time * 12) * 0.2;
    fx.fillStyle(0xff3b00, 0.2 * pulse);
    fx.fillCircle(x, y - 8, 40);
    fx.fillStyle(0xff8c00, 0.25 * pulse);
    fx.fillCircle(x, y - 12, 26);
    fx.lineStyle(2.5, 0xffe86a, 0.55 + pulse * 0.3);
    fx.strokeCircle(x, y - 6, 32 + Math.sin(time * 10) * 3);
  }

  /** Midpoint clash spark only — no bar between fighters (that looked like fused swords). */
  private drawClashTelegraph(
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    a: BodySwapPlayerView,
    b: BodySwapPlayerView,
    time: number
  ) {
    const ax = ox + a.render.x;
    const ay = oy + a.render.y;
    const bx = ox + b.render.x;
    const by = oy + b.render.y;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const pulse = 0.4 + Math.sin(time * 20) * 0.25;
    const fireClash = (a.fireBuff ?? 0) > 0 || (b.fireBuff ?? 0) > 0;

    fx.fillStyle(fireClash ? 0xff8c00 : 0xffe86a, pulse * 0.45);
    fx.fillCircle(mx, my, 8 + Math.sin(time * 26) * 2.5);
    fx.lineStyle(2, 0xffffff, pulse * 0.7);
    fx.strokeCircle(mx, my, 12);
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
      const a = (i / ip.trail.length) * 0.35;
      fx.fillStyle(this.hex(ip.color), a);
      fx.fillCircle(ox + t.x, oy + t.y, 4 + i * 0.5);
    }
  }

  private drawSwordTrails(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    for (const trails of this.swordTrailsByPlayer.values()) {
      for (let i = 0; i < trails.length - 1; i++) {
        const a = trails[i];
        const b = trails[i + 1];
        if (a.life <= 0 || b.life <= 0) continue;
        const alpha = Math.min(a.life, b.life) / (a.fire ? 0.22 : 0.14);
        if (a.fire) {
          fx.lineStyle(6, 0xff3b00, alpha * 0.35);
          fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
        }
        fx.lineStyle(4, 0xffffff, alpha * 0.45);
        fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
        fx.lineStyle(2.2, a.color, alpha * 0.7);
        fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
      }
    }
  }

  private drawLocalParticles(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 0.7));
      if (p.kind === 'spark' || p.kind === 'ember' || p.kind === 'bubble') {
        fx.fillStyle(p.color, a);
        fx.fillCircle(ox + p.x, oy + p.y, p.size * a);
      } else if (p.kind === 'paint' || p.kind === 'puff') {
        fx.fillStyle(p.color, a * (p.kind === 'puff' ? 0.5 : 0.9));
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
    const w = 50;
    const h = 10;
    const max = Math.max(1, ip.maxHp);
    const t = Phaser.Math.Clamp(vis.display / max, 0, 1);
    const chip = Phaser.Math.Clamp(vis.chip / max, 0, 1);

    g.fillStyle(0x111111, 1);
    g.fillRoundedRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, 5);
    g.fillStyle(0x2a1a48, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);

    if (chip > t) {
      g.fillStyle(0xfff0a0, 0.85);
      g.fillRoundedRect(x - w / 2, y - h / 2, Math.max(2, w * chip), h, 3);
    }

    const onFire = (ip.fireBuff ?? 0) > 0;
    const fill = onFire ? 0xff8c00 : t > 0.45 ? this.hex(ip.color) : t > 0.2 ? 0xffd200 : 0xff3b3b;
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
    g.fillEllipse(x, y + 14, 30, 10);
    g.fillStyle(this.hex(color), 0.15 * deathT);
    g.fillCircle(x, y, 22);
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

    overlay.fillStyle(0x1a0a40, 0.35 * alpha);
    overlay.fillRect(cx - 500, cy - 400, 1000, 800);

    for (let i = 0; i < 4; i++) {
      const cols = [0x6b5cff, 0xffd200, 0xff3b3b, 0x2ed33c];
      const r = 40 + (1.6 - bannerT) * 120 + i * 28;
      fx.lineStyle(6 - i, cols[i], alpha * (0.7 - i * 0.12));
      fx.strokeCircle(cx, cy - 40, r * pop);
    }

    overlay.fillStyle(0x111111, 0.45 * alpha);
    overlay.fillRoundedRect(cx - 168 * pop, cy - 128, 336 * pop, 64, 18);
    overlay.fillStyle(0x6b3ab5, 0.98 * alpha);
    overlay.lineStyle(5, 0xffd200, alpha);
    overlay.fillRoundedRect(cx - 156 * pop, cy - 122, 312 * pop, 52, 16);
    overlay.strokeRoundedRect(cx - 156 * pop, cy - 122, 312 * pop, 52, 16);
    overlay.fillStyle(0xffffff, 0.28 * alpha);
    overlay.fillRoundedRect(cx - 148 * pop, cy - 118, 296 * pop, 16, 10);

    for (let i = 0; i < 22; i++) {
      const a = time * 5 + i * 0.55;
      const cols = [0x0095ff, 0xffd200, 0xff3b3b, 0x2ed33c, 0x8e2de2];
      fx.fillStyle(cols[i % cols.length], alpha * 0.95);
      const rx = cx + Math.cos(a) * (100 + (i % 5) * 22);
      const ry = cy - 90 + Math.sin(a * 1.4) * 28 + Math.sin(time * 3 + i) * 8;
      if (i % 3 === 0) fx.fillRect(rx, ry, 5, 8);
      else fx.fillCircle(rx, ry, 3 + (i % 3));
    }

    overlay.fillStyle(0x111111, 0.55 * alpha);
    overlay.fillEllipse(cx, cy + 40, 120 * pop, 18);
  }
}
