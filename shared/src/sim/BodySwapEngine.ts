import {
  BODY_SWAP_ARENA_H,
  BODY_SWAP_ARENA_W,
  BODY_SWAP_BOARDS,
  BODY_SWAP_BUBBLE_MAX,
  BODY_SWAP_BUBBLE_RADIUS,
  BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC,
  BODY_SWAP_BUBBLE_SPAWN_INTERVAL_SEC,
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_FIRE_BUFF_DURATION_SEC,
  BODY_SWAP_FIRE_DAMAGE_MULT,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_PLAYER_RADIUS,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SPEED,
  BODY_SWAP_SWORD_RANGE,
  BODY_SWAP_ZONE_HEAD_MULT,
  BODY_SWAP_ZONE_LEGS_MULT,
  BODY_SWAP_ZONE_TORSO_MULT,
  boardBlocksSegment,
  bodySwapHitZone,
  bodySwapSpawns,
  bodySwapZoneDamageMult,
  clampToArena,
  pickBubbleSpawn,
  resolveBoardCollisions,
  shuffleOuterColors,
  type BodySwapBubble,
} from '../games/bodySwap';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

/**
 * BODY SWAP — lanky sword duel in a floating sky-party arena.
 *
 * Win rule (last standing preferred):
 * - Eliminate foes via sword-range tick damage (zone DoT: legs/torso/head while in range).
 * - Wooden boards block movement (cover) and block sword LOS.
 * - Fire bubbles: pickup → fire swords for BODY_SWAP_FIRE_BUFF_DURATION_SEC (10s),
 *   dealing BODY_SWAP_FIRE_DAMAGE_MULT (2×) outgoing tick damage. Buff clears on death.
 * - Last player with HP > 0 wins; timer end → highest HP.
 *
 * Colors:
 * - `trueColor` is fixed at init (inner identity).
 * - `color` is the outer/visual paint and is redistributed exactly 3 times per match
 *   at BODY_SWAP_SHUFFLE_AT_FRAC of duration elapsed. UI must not spoil others' trueColor.
 *
 * Action: timed position swap with the nearest other living player.
 */
export class BodySwapEngine implements GameEngine {
  readonly gameId = 'body_swap' as const;
  private players: SimPlayer[] = [];
  private timeLeft = 90;
  private durationSec = 90;
  private finished = false;
  private seed = 0;
  private pendingSwap = new Map<string, boolean>();
  private placeCounter = 0;
  private shufflesDone = 0;
  /** Seconds remaining to show "COLORS SHUFFLED!" banner (synced via snapshot). */
  private shuffleFlash = 0;
  private bubbles: BodySwapBubble[] = [];
  private bubbleSpawnTimer = BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC;
  private bubbleSeq = 0;
  private matchElapsed = 0;

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.seed = seed;
    this.durationSec = durationSec;
    this.players = players.map((p) => ({
      ...p,
      input: createEmptyInput(),
      alive: true,
      eliminated: false,
      score: 0,
      place: 0,
      cooldown: 0,
      hp: BODY_SWAP_MAX_HP,
      maxHp: BODY_SWAP_MAX_HP,
      trueColor: p.color,
      color: p.color,
      fireBuff: 0,
    }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.pendingSwap.clear();
    this.placeCounter = 0;
    this.shufflesDone = 0;
    this.shuffleFlash = 0;
    this.bubbles = [];
    this.bubbleSpawnTimer = BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC;
    this.bubbleSeq = 0;
    this.matchElapsed = 0;
    const spawns = bodySwapSpawns(this.players.length);
    this.players.forEach((p, i) => {
      let x = spawns[i].x;
      let y = spawns[i].y;
      const cleared = resolveBoardCollisions(x, y, BODY_SWAP_PLAYER_RADIUS);
      const clamped = clampToArena(cleared.x, cleared.y, BODY_SWAP_PLAYER_RADIUS);
      p.x = clamped.x;
      p.y = clamped.y;
      p.vx = 0;
      p.vy = 0;
      p.angle = Math.atan2(BODY_SWAP_ARENA_H / 2 - p.y, BODY_SWAP_ARENA_W / 2 - p.x);
    });
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || !p.alive) return;
    const prev = p.input.action;
    p.input = { ...input };
    if (input.action && !prev && p.cooldown <= 0) {
      this.pendingSwap.set(playerId, true);
    }
  }

  update(dt: number): void {
    if (this.finished) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.matchElapsed += dt;
    if (this.shuffleFlash > 0) {
      this.shuffleFlash = Math.max(0, this.shuffleFlash - dt);
    }

    this.maybeShuffleColors();
    this.tickFireBuffs(dt);
    this.updateBubbles(dt);

    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      let dx = 0;
      let dy = 0;
      if (p.input.left) dx -= 1;
      if (p.input.right) dx += 1;
      if (p.input.up) dy -= 1;
      if (p.input.down) dy += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        // Substep + axis-independent slide so held keys keep floating along boards.
        const dist = BODY_SWAP_SPEED * dt;
        const steps = Math.max(1, Math.ceil(dist / 6));
        const sx = (ux * dist) / steps;
        const sy = (uy * dist) / steps;
        for (let i = 0; i < steps; i++) {
          this.slideBodySwap(p, sx, sy);
        }
        p.vx = ux * BODY_SWAP_SPEED;
        p.vy = uy * BODY_SWAP_SPEED;
        p.angle = Math.atan2(dy, dx);
      } else {
        p.vx = 0;
        p.vy = 0;
      }
    }

    // Face nearest foe when idle so swords aim at someone.
    for (const p of this.players) {
      if (!p.alive || p.vx || p.vy) continue;
      let best: SimPlayer | null = null;
      let bestDist = Infinity;
      for (const o of this.players) {
        if (o.id === p.id || !o.alive) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < bestDist) {
          bestDist = d;
          best = o;
        }
      }
      if (best) p.angle = Math.atan2(best.y - p.y, best.x - p.x);
    }

    this.processSwaps();
    this.applySwordTickDamage(dt);

    const alive = this.players.filter((x) => x.alive);
    if (alive.length <= 1 || this.timeLeft <= 0) this.finish();
  }

  /** Move with board slide — blocked axis does not cancel free-axis travel. */
  private slideBodySwap(p: SimPlayer, sx: number, sy: number) {
    const r = BODY_SWAP_PLAYER_RADIUS;
    const full = resolveBoardCollisions(p.x + sx, p.y + sy, r);
    const fullC = clampToArena(full.x, full.y, r);
    const fullProg = Math.hypot(fullC.x - p.x, fullC.y - p.y);
    const want = Math.hypot(sx, sy);
    if (want < 1e-6 || fullProg >= want * 0.85) {
      p.x = fullC.x;
      p.y = fullC.y;
      return;
    }
    // Axis slide when diagonal hits cover
    if (sx !== 0) {
      const ox = resolveBoardCollisions(p.x + sx, p.y, r);
      const cx = clampToArena(ox.x, ox.y, r);
      p.x = cx.x;
      p.y = cx.y;
    }
    if (sy !== 0) {
      const oy = resolveBoardCollisions(p.x, p.y + sy, r);
      const cy = clampToArena(oy.x, oy.y, r);
      p.x = cy.x;
      p.y = cy.y;
    }
  }

  private tickFireBuffs(dt: number) {
    for (const p of this.players) {
      if (!p.fireBuff || p.fireBuff <= 0) {
        p.fireBuff = 0;
        continue;
      }
      p.fireBuff = Math.max(0, p.fireBuff - dt);
    }
  }

  private updateBubbles(dt: number) {
    // Pickup
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      for (const p of this.players) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - b.x, p.y - b.y) <= BODY_SWAP_BUBBLE_RADIUS + BODY_SWAP_PLAYER_RADIUS * 0.65) {
          p.fireBuff = BODY_SWAP_FIRE_BUFF_DURATION_SEC;
          this.bubbles.splice(i, 1);
          break;
        }
      }
    }

    // Spawn
    if (this.bubbles.length >= BODY_SWAP_BUBBLE_MAX) return;
    this.bubbleSpawnTimer -= dt;
    if (this.bubbleSpawnTimer > 0) return;
    this.bubbleSpawnTimer = BODY_SWAP_BUBBLE_SPAWN_INTERVAL_SEC * (0.75 + (this.bubbleSeq % 5) * 0.05);
    const pos = pickBubbleSpawn(this.seed, 9000 + this.bubbleSeq * 17 + Math.floor(this.matchElapsed * 10), this.bubbles);
    if (!pos) return;
    this.bubbleSeq += 1;
    this.bubbles.push({
      id: `fb${this.bubbleSeq}`,
      x: pos.x,
      y: pos.y,
      r: BODY_SWAP_BUBBLE_RADIUS,
    });
  }

  /** Fire exactly 3 outer-color redistributions at scheduled fractions of the match. */
  private maybeShuffleColors() {
    if (this.shufflesDone >= BODY_SWAP_SHUFFLE_AT_FRAC.length) return;
    const elapsed = this.durationSec - this.timeLeft;
    const nextAt = BODY_SWAP_SHUFFLE_AT_FRAC[this.shufflesDone] * this.durationSec;
    if (elapsed < nextAt) return;
    const living = this.players.filter((p) => p.alive);
    if (living.length >= 2) {
      shuffleOuterColors(living, this.seed, this.shufflesDone);
    }
    this.shufflesDone += 1;
    this.shuffleFlash = 1.6;
  }

  /**
   * Resolve swaps fairly in one simultaneous pass:
   * - Deterministic order by player id
   * - Each fighter claimed at most once per tick (no chain / double-target steal)
   * - Positions re-validated against boards + arena after teleport
   */
  private processSwaps() {
    const requesters = [...this.pendingSwap.keys()].sort();
    this.pendingSwap.clear();

    type Pair = { a: SimPlayer; b: SimPlayer };
    const pairs: Pair[] = [];
    const claimed = new Set<string>();

    for (const id of requesters) {
      const me = this.players.find((p) => p.id === id);
      if (!me || !me.alive || me.cooldown > 0) continue;
      if (claimed.has(me.id)) continue;

      let best: SimPlayer | null = null;
      let bestDist = Infinity;
      for (const o of this.players) {
        if (o.id === me.id || !o.alive) continue;
        if (claimed.has(o.id)) continue;
        const d = Math.hypot(o.x - me.x, o.y - me.y);
        if (d < bestDist) {
          bestDist = d;
          best = o;
        }
      }
      if (!best) continue;
      claimed.add(me.id);
      claimed.add(best.id);
      pairs.push({ a: me, b: best });
    }

    for (const { a, b } of pairs) {
      const ax = a.x;
      const ay = a.y;
      const bx = b.x;
      const by = b.y;
      const aa = a.angle;
      const ba = b.angle;

      const aPos = this.validateSwapPos(bx, by);
      const bPos = this.validateSwapPos(ax, ay);
      a.x = aPos.x;
      a.y = aPos.y;
      b.x = bPos.x;
      b.y = bPos.y;
      a.angle = ba;
      b.angle = aa;
      a.vx = 0;
      a.vy = 0;
      b.vx = 0;
      b.vy = 0;
      a.cooldown = BODY_SWAP_COOLDOWN_SEC;
      // Partner does not share cooldown — only initiator pays
    }
  }

  private validateSwapPos(x: number, y: number) {
    const cleared = resolveBoardCollisions(x, y, BODY_SWAP_PLAYER_RADIUS);
    return clampToArena(cleared.x, cleared.y, BODY_SWAP_PLAYER_RADIUS);
  }

  /**
   * Directional DoT: each fighter deals BODY_SWAP_DAMAGE_PER_SEC
   * × fire mult × hit-zone mult to foes in sword range with clear LOS.
   * Zones (relative Y): legs 0.5×, torso 1×, head 1.75×.
   */
  private applySwordTickDamage(dt: number) {
    const alive = this.players.filter((p) => p.alive);
    const damage = new Map<string, number>();
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist > BODY_SWAP_SWORD_RANGE) continue;
        if (boardBlocksSegment(a.x, a.y, b.x, b.y)) continue;
        const base = BODY_SWAP_DAMAGE_PER_SEC * dt;
        const aFire = (a.fireBuff ?? 0) > 0 ? BODY_SWAP_FIRE_DAMAGE_MULT : 1;
        const bFire = (b.fireBuff ?? 0) > 0 ? BODY_SWAP_FIRE_DAMAGE_MULT : 1;
        const aZone = bodySwapZoneDamageMult(bodySwapHitZone(a.y, b.y));
        const bZone = bodySwapZoneDamageMult(bodySwapHitZone(b.y, a.y));
        damage.set(b.id, (damage.get(b.id) || 0) + base * aFire * aZone);
        damage.set(a.id, (damage.get(a.id) || 0) + base * bFire * bZone);
      }
    }
    for (const p of alive) {
      const dmg = damage.get(p.id);
      if (!dmg) continue;
      p.hp = Math.max(0, (p.hp ?? BODY_SWAP_MAX_HP) - dmg);
      p.score = Math.ceil(p.hp);
      if (p.hp <= 0) this.eliminate(p);
    }
  }

  private eliminate(p: SimPlayer) {
    if (!p.alive) return;
    p.alive = false;
    p.eliminated = true;
    p.hp = 0;
    p.vx = 0;
    p.vy = 0;
    p.fireBuff = 0;
    this.placeCounter += 1;
    p.place = this.players.length - this.placeCounter + 1;
    p.score = 0;
  }

  private finish() {
    this.finished = true;
    const survivors = this.players
      .filter((p) => p.alive)
      .sort((a, b) => (b.hp ?? 0) - (a.hp ?? 0) || a.id.localeCompare(b.id));
    survivors.forEach((p, i) => {
      p.place = i + 1;
      p.score = Math.ceil(p.hp ?? 0);
    });
  }

  isFinished() {
    return this.finished;
  }

  getPlacements() {
    return [...this.players]
      .sort((a, b) => a.place - b.place)
      .map((p) => ({
        id: p.id,
        guestId: p.guestId,
        displayName: p.displayName,
        place: p.place || 99,
        score: p.score,
      }));
  }

  getSnapshot(tick: number, phase: RoomPhase): GameStateSnapshot {
    return {
      gameId: this.gameId,
      tick,
      timeLeft: this.timeLeft,
      phase,
      players: this.players.map(toPlayerSnapshot),
      seed: this.seed,
      entities: {
        arena: { w: BODY_SWAP_ARENA_W, h: BODY_SWAP_ARENA_H },
        playerRadius: BODY_SWAP_PLAYER_RADIUS,
        swapCooldown: BODY_SWAP_COOLDOWN_SEC,
        swordRange: BODY_SWAP_SWORD_RANGE,
        maxHp: BODY_SWAP_MAX_HP,
        damagePerSec: BODY_SWAP_DAMAGE_PER_SEC,
        zoneLegsMult: BODY_SWAP_ZONE_LEGS_MULT,
        zoneTorsoMult: BODY_SWAP_ZONE_TORSO_MULT,
        zoneHeadMult: BODY_SWAP_ZONE_HEAD_MULT,
        shufflesDone: this.shufflesDone,
        shufflesTotal: BODY_SWAP_SHUFFLE_AT_FRAC.length,
        shuffleFlash: this.shuffleFlash,
        boards: BODY_SWAP_BOARDS.map((b) => ({ ...b })),
        bubbles: this.bubbles.map((b) => ({ ...b })),
        fireBuffDuration: BODY_SWAP_FIRE_BUFF_DURATION_SEC,
        fireDamageMult: BODY_SWAP_FIRE_DAMAGE_MULT,
        bubbleRadius: BODY_SWAP_BUBBLE_RADIUS,
        moveSpeed: BODY_SWAP_SPEED,
      },
    };
  }
}
