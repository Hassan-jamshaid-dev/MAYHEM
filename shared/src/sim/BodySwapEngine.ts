import {
  BODY_SWAP_ARENA_H,
  BODY_SWAP_ARENA_W,
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_DAMAGE_PER_SEC,
  BODY_SWAP_MAX_HP,
  BODY_SWAP_PLAYER_RADIUS,
  BODY_SWAP_SHUFFLE_AT_FRAC,
  BODY_SWAP_SPEED,
  BODY_SWAP_SWORD_RANGE,
  bodySwapSpawns,
  clampToArena,
  shuffleOuterColors,
} from '../games/bodySwap';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

/**
 * BODY SWAP — lanky sword duel with identity chaos.
 *
 * Win rule (last standing preferred):
 * - Eliminate foes via continuous sword-range tick damage (DoT while arcs overlap).
 * - Last player with HP > 0 wins.
 * - If the timer ends with multiple alive, highest remaining HP wins (ties → earlier place by score/id).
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
      // Outer starts matching true identity; only outer will shuffle later.
      trueColor: p.color,
      color: p.color,
    }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.pendingSwap.clear();
    this.placeCounter = 0;
    this.shufflesDone = 0;
    this.shuffleFlash = 0;
    const spawns = bodySwapSpawns(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      p.vx = 0;
      p.vy = 0;
      p.angle = Math.atan2(
        BODY_SWAP_ARENA_H / 2 - p.y,
        BODY_SWAP_ARENA_W / 2 - p.x
      );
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
    if (this.shuffleFlash > 0) {
      this.shuffleFlash = Math.max(0, this.shuffleFlash - dt);
    }

    this.maybeShuffleColors();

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
        p.x += (dx / len) * BODY_SWAP_SPEED * dt;
        p.y += (dy / len) * BODY_SWAP_SPEED * dt;
        p.vx = (dx / len) * BODY_SWAP_SPEED;
        p.vy = (dy / len) * BODY_SWAP_SPEED;
        p.angle = Math.atan2(dy, dx);
      } else {
        p.vx = 0;
        p.vy = 0;
      }
      const c = clampToArena(p.x, p.y, BODY_SWAP_PLAYER_RADIUS);
      p.x = c.x;
      p.y = c.y;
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

  private processSwaps() {
    for (const [id] of this.pendingSwap) {
      const me = this.players.find((p) => p.id === id);
      if (!me || !me.alive || me.cooldown > 0) continue;
      let best: SimPlayer | null = null;
      let bestDist = Infinity;
      for (const o of this.players) {
        if (o.id === me.id || !o.alive) continue;
        const d = Math.hypot(o.x - me.x, o.y - me.y);
        if (d < bestDist) {
          bestDist = d;
          best = o;
        }
      }
      if (best) {
        const tx = me.x;
        const ty = me.y;
        me.x = best.x;
        me.y = best.y;
        best.x = tx;
        best.y = ty;
        // Swap facing so swords don't feel stuck mid-clash after teleport.
        const ta = me.angle;
        me.angle = best.angle;
        best.angle = ta;
        me.cooldown = BODY_SWAP_COOLDOWN_SEC;
      }
    }
    this.pendingSwap.clear();
  }

  /** Mutual DoT while two living fighters are within sword clash range. */
  private applySwordTickDamage(dt: number) {
    const alive = this.players.filter((p) => p.alive);
    const damage = new Map<string, number>();
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist > BODY_SWAP_SWORD_RANGE) continue;
        const tick = BODY_SWAP_DAMAGE_PER_SEC * dt;
        damage.set(a.id, (damage.get(a.id) || 0) + tick);
        damage.set(b.id, (damage.get(b.id) || 0) + tick);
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
    this.placeCounter += 1;
    p.place = this.players.length - this.placeCounter + 1;
    p.score = 0;
  }

  private finish() {
    this.finished = true;
    // Survivors ranked by remaining HP (highest first). Eliminated already have places.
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
        shufflesDone: this.shufflesDone,
        shufflesTotal: BODY_SWAP_SHUFFLE_AT_FRAC.length,
        shuffleFlash: this.shuffleFlash,
      },
    };
  }
}
