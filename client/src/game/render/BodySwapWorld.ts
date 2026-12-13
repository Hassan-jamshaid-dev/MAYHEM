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
  kind: 'spark' | 'paint' | 'chip' | 'dust' | 'ember' | 'puff' | 'bubble' | 'mote';
};

type SwordTrail = { x: number; y: number; life: number; color: number; fire?: boolean };

type HpVisual = { display: number; chip: number; pulse: number };

type FighterState = {
  anim: FighterAnim;
  deathT: number;
  wasAlive: boolean;
  wasFire: boolean;
};

const MAX_PARTICLES = 48;
const MAX_TRAIL_PER_SWORD = 5;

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
 * Body Swap — Stickman Party ninja sky arena presentation.
 * Spacious floating stage above clouds; sparse rock cover; swap VFX centerpiece.
 */
export class BodySwapWorld {
  private particles: Particle[] = [];
  /** Per-fighter tip trails — never connect tips across players. */
  private swordTrailsByPlayer = new Map<string, SwordTrail[]>();
  private hpVis = new Map<string, HpVisual>();
  private fighterState = new Map<string, FighterState>();
  private clashCooldown = 0;
  private knownBubbles = new Set<string>();
  private swapFx: SwapFx[] = [];
  private vanishIds = new Map<string, number>();
  private moteTimer = 0;

  reset() {
    this.particles = [];
    this.swordTrailsByPlayer.clear();
    this.hpVis.clear();
    this.fighterState.clear();
    this.clashCooldown = 0;
    this.knownBubbles.clear();
    this.swapFx = [];
    this.vanishIds.clear();
    this.moteTimer = 0;
  }

  /** Authoritative swap — telegraph trail + disappear/reappear + arrival impact. */
  onSwap(a: BodySwapPlayerView, b: BodySwapPlayerView) {
    this.swapFx.push({
      life: 0.72,
      max: 0.72,
      ax: a.render.x,
      ay: a.render.y,
      bx: b.render.x,
      by: b.render.y,
      colorA: this.hex(a.color),
      colorB: this.hex(b.color),
    });
    this.vanishIds.set(a.id, 0.32);
    this.vanishIds.set(b.id, 0.32);
    this.spawnPaintBurst(a.render.x, a.render.y, this.hex(a.color), 7);
    this.spawnPaintBurst(b.render.x, b.render.y, this.hex(b.color), 7);
    this.spawnSparks(a.render.x, a.render.y, 5);
    this.spawnSparks(b.render.x, b.render.y, 5);
    this.spawnArrivalRing(a.render.x, a.render.y, this.hex(a.color));
    this.spawnArrivalRing(b.render.x, b.render.y, this.hex(b.color));
  }

  private spawnArrivalRing(x: number, y: number, color: number) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this.pushParticle({
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 6,
        vx: Math.cos(a) * 140,
        vy: Math.sin(a) * 100 - 20,
        life: 0.35,
        max: 0.45,
        color: i % 2 === 0 ? color : 0xffffff,
        size: 3.2,
        kind: 'spark',
      });
    }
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

  /** Soft float wisp under hovering fighters. */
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
      else if (p.kind === 'puff' || p.kind === 'bubble' || p.kind === 'mote') p.vy -= 12 * dt;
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
    this.tickAtmosphere(dt, arena);

    this.drawArenaBackdrop(ctx.bg, cx, cy, arena, time);
    this.drawFloatingArena(g, ox, oy, arena, time);
    this.drawBoards(g, ox, oy, boards, time);
    this.drawBubbles(g, fx, ox, oy, bubbles, time);
    this.drawSwapFx(fx, ox, oy, time);
    // No target / clash bar between fighters — each sword is independent only.

    const living = players.filter((p) => p.alive);
    for (let i = 0; i < living.length; i++) {
      for (let j = i + 1; j < living.length; j++) {
        const a = living[i];
        const b = living[j];
        const d = Math.hypot(a.render.x - b.render.x, a.render.y - b.render.y);
        if (d > swordRange) continue;
        // Midpoint spark only (no segment joining players / sword tips).
        if (this.clashCooldown <= 0) {
          const mx = (a.render.x + b.render.x) / 2;
          const my = (a.render.y + b.render.y) / 2;
          this.spawnSparks(mx, my, 2);
          ctx.onScreenPunch?.(0.05);
          this.clashCooldown = 0.28;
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
      if (speed > 3.5 && Math.random() < dt * 2.2) this.spawnFloatWisp(ip.render.x, ip.render.y);

      const vanish = this.vanishIds.get(ip.id) ?? 0;
      if (vanish > 0) {
        const pulse = vanish / 0.32;
        const phase = pulse > 0.5 ? (1 - pulse) * 2 : pulse * 2;
        fx.fillStyle(0xffffff, 0.4 * phase);
        fx.fillCircle(x, y - 8, 42 * (1.15 - pulse * 0.35));
        fx.lineStyle(3.5, 0xffe86a, 0.85 * phase);
        fx.strokeCircle(x, y - 8, 26 + (1 - pulse) * 36);
        fx.lineStyle(2, this.hex(ip.color), 0.7 * phase);
        fx.strokeCircle(x, y - 8, 18 + (1 - pulse) * 28);
      }

      if (ip.cooldown && ip.cooldown > 4.5) {
        this.drawSwapBurst(fx, x, y, time, ip.cooldown);
      }

      if (onFire) {
        this.drawFireAura(fx, x, y, time);
        if (Math.random() < dt * 4) {
          this.pushParticle({
            x: ip.render.x + (Math.random() - 0.5) * 18,
            y: ip.render.y - 8 - Math.random() * 22,
            vx: (Math.random() - 0.5) * 30,
            vy: -45 - Math.random() * 55,
            life: 0.28 + Math.random() * 0.2,
            max: 0.45,
            color: Math.random() > 0.5 ? 0xff8c00 : 0xffe86a,
            size: 2.2 + Math.random() * 2.8,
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
        life: onFire ? 0.18 : 0.12,
        color: onFire ? 0xff8c00 : this.hex(ip.color),
        fire: onFire,
      });

      this.drawHealthBar(g, x, y - 54, ip, this.hpVis.get(ip.id)!);
      const cd = ip.cooldown && ip.cooldown > 0 ? `  SWAP ${ip.cooldown.toFixed(1)}s` : '';
      const fireTag = onFire ? `  FIRE ${ip.fireBuff!.toFixed(0)}s` : '';
      ctx.ensureLabel(ip.id, `${ip.displayName}${cd}${fireTag}`, x, y - 68);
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

  private tickAtmosphere(dt: number, arena: { w: number; h: number }) {
    this.moteTimer -= dt;
    if (this.moteTimer > 0) return;
    this.moteTimer = 0.45 + Math.random() * 0.35;
    let motes = 0;
    for (const p of this.particles) if (p.kind === 'mote') motes++;
    if (motes > 8) return;
    this.pushParticle({
      x: Math.random() * arena.w,
      y: Math.random() * arena.h,
      vx: (Math.random() - 0.5) * 18,
      vy: -12 - Math.random() * 20,
      life: 1.1 + Math.random() * 0.8,
      max: 1.8,
      color: Math.random() > 0.5 ? 0xffffff : 0xffe86a,
      size: 1.5 + Math.random() * 2.2,
      kind: 'mote',
    });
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

  /** Vibrant sky with height/danger below — blue / purple / orange / yellow. */
  private drawArenaBackdrop(
    bg: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    arena: { w: number; h: number },
    time: number
  ) {
    const w = cx * 2;
    const h = cy * 2;

    // Sky bands — bright party sky into deep drop below
    bg.fillStyle(0x5ec8ff, 1);
    bg.fillRect(0, 0, w, h * 0.22);
    bg.fillStyle(0x4a9ef5, 1);
    bg.fillRect(0, h * 0.22, w, h * 0.18);
    bg.fillStyle(0x6b5cff, 1);
    bg.fillRect(0, h * 0.4, w, h * 0.16);
    bg.fillStyle(0x4a1f8e, 1);
    bg.fillRect(0, h * 0.56, w, h * 0.16);
    bg.fillStyle(0x2a0b5c, 1);
    bg.fillRect(0, h * 0.72, w, h * 0.28);

    // Warm sun / haze
    const sx = cx + arena.w * 0.32;
    const sy = cy - arena.h * 0.48;
    bg.fillStyle(0xff9f1a, 0.22);
    bg.fillCircle(sx, sy, 150);
    bg.fillStyle(0xffe86a, 0.28);
    bg.fillCircle(sx, sy, 78);
    bg.fillStyle(0xfff8d0, 0.55);
    bg.fillCircle(sx, sy, 30);

    // Soft upper clouds (throttled count — big lag cut vs 10×3 ellipses)
    for (let i = 0; i < 5; i++) {
      const px = ((i * 191 + time * 12) % (w + 180)) - 90;
      const py = 36 + (i % 5) * 26 + Math.sin(time * 0.5 + i) * 8;
      const scale = 0.85 + (i % 3) * 0.16;
      bg.fillStyle(0xffffff, 0.55);
      bg.fillEllipse(px, py, 72 * scale, 24 * scale);
      bg.fillEllipse(px + 28 * scale, py - 6 * scale, 50 * scale, 20 * scale);
    }

    // Cloud sea BELOW arena — height / danger read
    const cloudY = cy + arena.h * 0.42;
    for (let i = 0; i < 7; i++) {
      const px = ((i * 97 + time * 8) % (w + 200)) - 100;
      const py = cloudY + (i % 4) * 22 + Math.sin(time * 0.4 + i * 0.7) * 6;
      const s = 0.95 + (i % 3) * 0.22;
      bg.fillStyle(0xffffff, 0.38 + (i % 3) * 0.08);
      bg.fillEllipse(px, py, 90 * s, 28 * s);
      bg.fillEllipse(px + 36 * s, py - 8 * s, 60 * s, 22 * s);
    }

    // Distant floating islets (sparse, atmospheric)
    const islands = [
      { x: cx - arena.w * 0.78, y: cy + arena.h * 0.18, s: 0.85 },
      { x: cx + arena.w * 0.8, y: cy + arena.h * 0.12, s: 0.75 },
      { x: cx - arena.w * 0.55, y: cy + arena.h * 0.48, s: 0.55 },
      { x: cx + arena.w * 0.48, y: cy + arena.h * 0.5, s: 0.6 },
    ];
    for (const isl of islands) {
      bg.fillStyle(0x111111, 0.18);
      bg.fillEllipse(isl.x, isl.y + 16 * isl.s, 70 * isl.s, 14 * isl.s);
      bg.fillStyle(0x5a4a78, 0.75);
      bg.fillEllipse(isl.x, isl.y + 8 * isl.s, 52 * isl.s, 14 * isl.s);
      bg.fillStyle(0x3ddc78, 0.85);
      bg.fillEllipse(isl.x, isl.y, 68 * isl.s, 18 * isl.s);
      // Tiny pillar accent
      bg.fillStyle(0x9a8bb0, 0.7);
      bg.fillRoundedRect(isl.x - 4 * isl.s, isl.y - 28 * isl.s, 8 * isl.s, 26 * isl.s, 3);
    }

    // Soft orange blimp silhouette drifting
    const bx = cx + Math.sin(time * 0.18) * 60 + arena.w * 0.08;
    const by = cy - arena.h * 0.38 + Math.sin(time * 0.55) * 6;
    bg.fillStyle(0x111111, 0.12);
    bg.fillEllipse(bx + 2, by + 16, 44, 10);
    bg.fillStyle(0xff7a3a, 0.9);
    bg.fillEllipse(bx, by, 58, 28);
    bg.fillStyle(0xffe86a, 0.75);
    bg.fillEllipse(bx - 8, by - 6, 28, 14);
    bg.fillStyle(0x6b3ab5, 0.9);
    bg.fillRoundedRect(bx - 12, by + 10, 24, 10, 3);
  }

  /** Spacious floating stone stage — open floor, soft rim, soft under-shadow. */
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

    // Depth shadow into the cloud void
    g.fillStyle(0x1a0a40, 0.28);
    g.fillEllipse(ax + aw / 2 + 6, ay + ah / 2 + 48, aw * 1.08, ah * 0.55);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(ax + aw / 2, ay + ah / 2 + 58, aw * 0.95, ah * 0.42);

    // Platform thickness (side lip)
    g.fillStyle(0x3a1a78, 1);
    g.fillRoundedRect(ax - 4, ay + 10, aw + 8, ah + 18, 28);
    g.fillStyle(0x5a3a9a, 1);
    g.fillRoundedRect(ax - 2, ay + 6, aw + 4, ah + 12, 26);

    // Main deck — soft violet stone with subtle large tiles (not busy checker)
    g.fillStyle(0x4a2a90, 1);
    g.fillRoundedRect(ax, ay, aw, ah, 24);

    const cols = 6;
    const rows = 4;
    const tw = aw / cols;
    const th = ah / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const alt = (r + c) % 2 === 0;
        const tx = ax + c * tw;
        const ty = ay + r * th;
        g.fillStyle(alt ? 0x5538a0 : 0x3f2488, 0.55);
        g.fillRect(tx + 1, ty + 1, tw - 2, th - 2);
      }
    }

    // Soft center highlight
    g.fillStyle(0xffffff, 0.06);
    g.fillEllipse(ax + aw / 2, ay + ah * 0.42, aw * 0.55, ah * 0.28);

    // Thin gold rim + cyan accent (MAYHEM chrome, not chunky bumper rails)
    g.lineStyle(6, 0x2a0b5c, 1);
    g.strokeRoundedRect(ax - 6, ay - 6, aw + 12, ah + 12, 26);
    g.lineStyle(3.5, 0xffd200, 0.95);
    g.strokeRoundedRect(ax - 3, ay - 3, aw + 6, ah + 6, 24);
    g.lineStyle(2, 0x5ec8ff, 0.55);
    g.strokeRoundedRect(ax, ay, aw, ah, 22);

    // Corner posts — sparse anchors
    const posts = [
      [ax - 4, ay - 4],
      [ax + aw + 4, ay - 4],
      [ax - 4, ay + ah + 4],
      [ax + aw + 4, ay + ah + 4],
    ];
    for (const [px, py] of posts) {
      g.fillStyle(0x111111, 1);
      g.fillCircle(px, py, 9);
      g.fillStyle(0x6b3ab5, 1);
      g.fillCircle(px, py, 7);
      g.fillStyle(0xffd200, 1);
      g.fillCircle(px, py, 3.5);
    }

    // Soft edge shimmer
    const shimmer = 0.08 + Math.sin(time * 1.8) * 0.04;
    g.fillStyle(0xffe86a, shimmer);
    g.fillRoundedRect(ax + 12, ay + 8, aw - 24, 6, 3);
  }

  /** Sparse floating rocks / pillars (cover) — not dense wooden boards. */
  private drawBoards(
    g: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    boards: BodySwapBoardView[],
    time: number
  ) {
    for (const b of boards) {
      const bob = Math.sin(time * 1.6 + b.x * 0.02 + b.y * 0.015) * 2.4;
      const x = ox + b.x;
      const y = oy + b.y + bob;
      const hw = b.w / 2;
      const hh = b.h / 2;
      const isPillar = b.h >= b.w * 0.55 || b.id === 'b2';

      g.fillStyle(0x111111, 0.28);
      g.fillEllipse(x + 2, y + hh + 10, b.w * 1.15, b.h * 0.7);

      if (isPillar) {
        // Tiny stone pillar
        const ph = Math.max(28, b.h * 1.8);
        g.fillStyle(0x2a1a48, 1);
        g.fillRoundedRect(x - hw * 0.7, y - ph + hh, b.w * 0.7, ph, 5);
        g.fillStyle(0x6b5cff, 0.85);
        g.fillRoundedRect(x - hw * 0.55, y - ph + hh + 2, b.w * 0.55, ph - 4, 4);
        g.fillStyle(0x9a8bb0, 0.9);
        g.fillRoundedRect(x - hw * 0.75, y - ph + hh - 4, b.w * 0.85, 10, 3);
        g.fillStyle(0xffd200, 0.7);
        g.fillCircle(x, y - ph + hh + 6, 3);
        g.fillStyle(0xffffff, 0.25);
        g.fillRoundedRect(x - hw * 0.4, y - ph + hh + 6, b.w * 0.25, ph * 0.45, 2);
      } else {
        // Floating rock platform
        g.fillStyle(0x3a2a58, 1);
        g.fillEllipse(x, y + 2, b.w * 1.05, b.h * 1.1);
        g.fillStyle(0x7a6a98, 1);
        g.fillEllipse(x - 1, y - 2, b.w * 0.95, b.h * 0.9);
        g.fillStyle(0xa89cc0, 0.85);
        g.fillEllipse(x - 3, y - 4, b.w * 0.55, b.h * 0.45);
        g.fillStyle(0xffffff, 0.2);
        g.fillEllipse(x - 5, y - 5, b.w * 0.28, b.h * 0.22);
        // Tiny moss accent
        g.fillStyle(0x3ddc78, 0.55);
        g.fillEllipse(x + hw * 0.25, y - 1, 6, 3.5);
      }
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

      g.fillStyle(0x111111, 0.18);
      g.fillEllipse(x, y + r + 4, r * 1.4, r * 0.4);

      fx.fillStyle(0xff8c00, 0.16);
      fx.fillCircle(x, y, r + 12);
      fx.lineStyle(2.2, 0xffe86a, 0.5 + Math.sin(time * 9) * 0.25);
      fx.strokeCircle(x, y, r + 7);

      g.fillStyle(0xff3b00, 0.45);
      g.fillCircle(x, y, r);
      g.fillStyle(0xff8c00, 0.75);
      g.fillCircle(x, y, r * 0.88);
      g.fillStyle(0xffb040, 0.85);
      g.fillCircle(x - r * 0.08, y - r * 0.08, r * 0.72);
      g.fillStyle(0xffffff, 0.7);
      g.fillCircle(x - r * 0.32, y - r * 0.38, r * 0.28);
      g.lineStyle(2.5, 0xffffff, 0.85);
      g.strokeCircle(x, y, r);

      g.fillStyle(0xff2200, 1);
      g.fillTriangle(x, y - r * 0.48, x - r * 0.3, y + r * 0.22, x + r * 0.3, y + r * 0.22);
      g.fillStyle(0xffe86a, 1);
      g.fillTriangle(x, y - r * 0.18, x - r * 0.15, y + r * 0.24, x + r * 0.15, y + r * 0.24);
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
    const segs = 10;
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

  /** Swap centerpiece: trail, dual rings, orbiting arrows, arrival bloom. */
  private drawSwapFx(fx: Phaser.GameObjects.Graphics, ox: number, oy: number, time: number) {
    for (const s of this.swapFx) {
      const a = Math.max(0, s.life / s.max);
      const progress = 1 - a;
      const ax = ox + s.ax;
      const ay = oy + s.ay;
      const bx = ox + s.bx;
      const by = oy + s.by;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 - 48 * a;

      // Dual-color swap trail (2 curves — was 3)
      fx.lineStyle(7, s.colorA, a * 0.85);
      this.strokeCurve(fx, ax, ay, mx, my - 6, bx, by);
      fx.lineStyle(7, s.colorB, a * 0.85);
      this.strokeCurve(fx, bx, by, mx, my + 14, ax, ay);

      // Traveling spark along path
      const tSpark = (progress * 1.4) % 1;
      const u = 1 - tSpark;
      const sx = u * u * ax + 2 * u * tSpark * mx + tSpark * tSpark * bx;
      const sy = u * u * ay + 2 * u * tSpark * my + tSpark * tSpark * by;
      fx.fillStyle(0xffffff, a * 0.9);
      fx.fillCircle(sx, sy, 6);
      fx.fillStyle(0xffe86a, a * 0.7);
      fx.fillCircle(sx, sy, 10);

      // Origin / destination rings
      for (const [px, py, col] of [
        [ax, ay, s.colorA],
        [bx, by, s.colorB],
      ] as const) {
        fx.fillStyle(0xffffff, a * 0.35);
        fx.fillCircle(px, py, 28 * a);
        fx.lineStyle(3.5, col, a * 0.9);
        fx.strokeCircle(px, py, 22 + progress * 28);
        fx.lineStyle(2, 0xffe86a, a * 0.7);
        fx.strokeCircle(px, py, 14 + progress * 18);
      }

      // Orbiting swap arrows at midpoint
      for (let i = 0; i < 2; i++) {
        const a0 = time * 8 + i * Math.PI + progress * 2;
        const rr = 36;
        const x1 = mx + Math.cos(a0) * rr;
        const y1 = my + Math.sin(a0) * rr * 0.65;
        const x2 = mx + Math.cos(a0 + 0.9) * rr;
        const y2 = my + Math.sin(a0 + 0.9) * rr * 0.65;
        fx.lineStyle(4, 0xffffff, a);
        fx.lineBetween(x1, y1, x2, y2);
        const nx = Math.cos(a0 + 0.9);
        const ny = Math.sin(a0 + 0.9);
        fx.fillStyle(0xffffff, a);
        fx.fillTriangle(
          x2,
          y2,
          x2 - nx * 11 + -ny * 6,
          y2 - ny * 11 + nx * 6,
          x2 - nx * 11 - -ny * 6,
          y2 - ny * 11 - nx * 6
        );
      }

      fx.fillStyle(0xffe86a, a * 0.45);
      fx.fillCircle(mx, my, 14 + Math.sin(time * 18) * 4);
    }
  }

  /** Big swirl + directional arrows when initiating a swap. */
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

    fx.fillStyle(0xffffff, 0.14 * a);
    fx.fillCircle(x, y, 72);
    fx.fillStyle(0xffe86a, 0.12 * a);
    fx.fillCircle(x, y, 52);

    // One spiral + two orbit arrows (was 3 spirals × 28 segs + 4 arrows + 8 dots)
    const rr = 34 + Math.sin(time * 16) * 4;
    fx.lineStyle(4, 0xffffff, a * 0.9);
    fx.beginPath();
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = time * 5 + t * Math.PI * 1.65;
      const rad = rr + Math.sin(t * Math.PI * 4 + time * 8) * 3;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad * 0.72;
      if (i === 0) fx.moveTo(px, py);
      else fx.lineTo(px, py);
    }
    fx.strokePath();
    fx.lineStyle(2.5, 0xffe86a, a * 0.75);
    fx.strokeCircle(x, y, 42);

    for (let i = 0; i < 2; i++) {
      const a0 = time * 7 + i * Math.PI;
      const r = 46;
      const x1 = x + Math.cos(a0) * r;
      const y1 = y + Math.sin(a0) * r * 0.72;
      const x2 = x + Math.cos(a0 + 0.85) * r;
      const y2 = y + Math.sin(a0 + 0.85) * r * 0.72;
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
    }
  }

  private drawFireAura(fx: Phaser.GameObjects.Graphics, x: number, y: number, time: number) {
    const pulse = 0.45 + Math.sin(time * 12) * 0.2;
    fx.fillStyle(0xff3b00, 0.2 * pulse);
    fx.fillCircle(x, y - 8, 38);
    fx.fillStyle(0xff8c00, 0.25 * pulse);
    fx.fillCircle(x, y - 12, 24);
    fx.lineStyle(2.2, 0xffe86a, 0.55 + pulse * 0.3);
    fx.strokeCircle(x, y - 6, 30 + Math.sin(time * 10) * 3);
  }

  private drawMotionTrail(
    fx: Phaser.GameObjects.Graphics,
    ox: number,
    oy: number,
    ip: BodySwapPlayerView
  ) {
    if (ip.trail.length < 2) return;
    // Draw every other point — cheaper motion ghost
    for (let i = 0; i < ip.trail.length; i += 2) {
      const t = ip.trail[i];
      const a = (i / ip.trail.length) * 0.22;
      fx.fillStyle(this.hex(ip.color), a);
      fx.fillCircle(ox + t.x, oy + t.y, 3 + i * 0.3);
    }
  }

  private drawSwordTrails(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    // Per-player tip trails only — never join tips across fighters.
    for (const trails of this.swordTrailsByPlayer.values()) {
      for (let i = 0; i < trails.length - 1; i++) {
        const a = trails[i];
        const b = trails[i + 1];
        if (a.life <= 0 || b.life <= 0) continue;
        const alpha = Math.min(a.life, b.life) / (a.fire ? 0.18 : 0.12);
        if (a.fire) {
          fx.lineStyle(5, 0xff3b00, alpha * 0.35);
          fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
        }
        fx.lineStyle(2.4, a.color, alpha * 0.7);
        fx.lineBetween(ox + a.x, oy + a.y, ox + b.x, oy + b.y);
      }
    }
  }

  private drawLocalParticles(fx: Phaser.GameObjects.Graphics, ox: number, oy: number) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 0.7));
      if (p.kind === 'mote') {
        fx.fillStyle(p.color, a * 0.45);
        fx.fillCircle(ox + p.x, oy + p.y, p.size * a);
      } else if (p.kind === 'spark' || p.kind === 'ember' || p.kind === 'bubble') {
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
    const w = 48;
    const h = 9;
    const max = Math.max(1, ip.maxHp);
    const t = Phaser.Math.Clamp(vis.display / max, 0, 1);
    const chip = Phaser.Math.Clamp(vis.chip / max, 0, 1);

    g.fillStyle(0x111111, 1);
    g.fillRoundedRect(x - w / 2 - 2.5, y - h / 2 - 2.5, w + 5, h + 5, 5);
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
      g.fillRoundedRect(x - w / 2 + 1, y - h / 2 + 1, Math.max(1, w * t - 2), 2.5, 2);
    }

    if (vis.pulse > 0) {
      g.lineStyle(2.2, 0xff3b3b, vis.pulse);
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
    g.fillStyle(this.hex(color), 0.12 * deathT);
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

    overlay.fillStyle(0x1a0a40, 0.3 * alpha);
    overlay.fillRect(cx - 500, cy - 400, 1000, 800);

    for (let i = 0; i < 4; i++) {
      const cols = [0x6b5cff, 0xffd200, 0xff3b3b, 0x2ed33c];
      const r = 40 + (1.6 - bannerT) * 120 + i * 28;
      fx.lineStyle(5 - i, cols[i], alpha * (0.7 - i * 0.12));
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

    for (let i = 0; i < 18; i++) {
      const a = time * 5 + i * 0.55;
      const cols = [0x0095ff, 0xffd200, 0xff3b3b, 0x2ed33c, 0x8e2de2];
      fx.fillStyle(cols[i % cols.length], alpha * 0.95);
      const rx = cx + Math.cos(a) * (100 + (i % 5) * 22);
      const ry = cy - 90 + Math.sin(a * 1.4) * 28 + Math.sin(time * 3 + i) * 8;
      if (i % 3 === 0) fx.fillRect(rx, ry, 5, 8);
      else fx.fillCircle(rx, ry, 3 + (i % 3));
    }
  }
}
