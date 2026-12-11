import {
  BODY_SWAP_ARENA_H,
  BODY_SWAP_ARENA_W,
  BODY_SWAP_COOLDOWN_SEC,
  BODY_SWAP_OBJECTIVE_RADIUS,
  BODY_SWAP_OBJECTIVE_RESPAWN_SEC,
  BODY_SWAP_OBJECTIVE_SCORE,
  BODY_SWAP_PLAYER_RADIUS,
  BODY_SWAP_SPEED,
  bodySwapSpawns,
  clampToArena,
  objectivePosition,
} from '../games/bodySwap';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

export class BodySwapEngine implements GameEngine {
  readonly gameId = 'body_swap' as const;
  private players: SimPlayer[] = [];
  private timeLeft = 90;
  private finished = false;
  private objective = { x: 0, y: 0, active: true, respawnIn: 0 };
  private seed = 0;
  private objIndex = 0;
  private pendingSwap = new Map<string, boolean>();

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.seed = seed;
    this.players = players.map((p) => ({
      ...p,
      input: createEmptyInput(),
      alive: true,
      eliminated: false,
      score: 0,
      place: 0,
      cooldown: 0,
    }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.objIndex = 0;
    this.pendingSwap.clear();
    const spawns = bodySwapSpawns(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      p.vx = 0;
      p.vy = 0;
    });
    const o = objectivePosition(seed, 0);
    this.objective = { x: o.x, y: o.y, active: true, respawnIn: 0 };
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

    for (const p of this.players) {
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
      } else {
        p.vx = 0;
        p.vy = 0;
      }
      const c = clampToArena(p.x, p.y, BODY_SWAP_PLAYER_RADIUS);
      p.x = c.x;
      p.y = c.y;
    }

    // process swaps — swap with nearest other player
    for (const [id] of this.pendingSwap) {
      const me = this.players.find((p) => p.id === id);
      if (!me || me.cooldown > 0) continue;
      let best: SimPlayer | null = null;
      let bestDist = Infinity;
      for (const o of this.players) {
        if (o.id === me.id) continue;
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
        me.cooldown = BODY_SWAP_COOLDOWN_SEC;
      }
    }
    this.pendingSwap.clear();

    if (!this.objective.active) {
      this.objective.respawnIn -= dt;
      if (this.objective.respawnIn <= 0) {
        this.objIndex += 1;
        const o = objectivePosition(this.seed, this.objIndex);
        this.objective = { x: o.x, y: o.y, active: true, respawnIn: 0 };
      }
    } else {
      for (const p of this.players) {
        if (Math.hypot(p.x - this.objective.x, p.y - this.objective.y) < BODY_SWAP_OBJECTIVE_RADIUS) {
          p.score += BODY_SWAP_OBJECTIVE_SCORE;
          this.objective.active = false;
          this.objective.respawnIn = BODY_SWAP_OBJECTIVE_RESPAWN_SEC;
          break;
        }
      }
    }

    if (this.timeLeft <= 0) this.finish();
  }

  private finish() {
    this.finished = true;
    const sorted = [...this.players].sort((a, b) => b.score - a.score);
    sorted.forEach((p, i) => {
      p.place = i + 1;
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
        objective: this.objective,
        playerRadius: BODY_SWAP_PLAYER_RADIUS,
        swapCooldown: BODY_SWAP_COOLDOWN_SEC,
      },
    };
  }
}
