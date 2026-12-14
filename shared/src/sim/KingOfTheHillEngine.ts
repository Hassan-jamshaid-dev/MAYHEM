import {
  KOTH_ACCEL,
  KOTH_ARENA_RADIUS,
  KOTH_BUMP_RADIUS,
  KOTH_DASH_COOLDOWN_SEC,
  KOTH_DASH_DURATION_SEC,
  KOTH_DASH_SPEED,
  KOTH_FRICTION,
  KOTH_HILL_RADIUS,
  KOTH_KNOCKBACK,
  KOTH_MAX_SPEED,
  KOTH_PLAYER_RADIUS,
  KOTH_RESPAWN_DELAY_SEC,
  KOTH_SCORE_PER_SEC,
  isOnHill,
  isOutsideKothArena,
  kothSpawnPositions,
} from '../games/kingOfTheHill';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

type DashState = { t: number; dx: number; dy: number };
type RespawnState = { t: number; pad: number };
type Impact = { x: number; y: number; power: number; kind?: 'bump' | 'fall' };

/**
 * KING OF THE HILL — hold the crown pedestal, bump rivals off.
 * Continuous scoring while inside the hill; highest score at timer end wins.
 * Server-authoritative movement, dashes, knockback, scoring, and respawns.
 */
export class KingOfTheHillEngine implements GameEngine {
  readonly gameId = 'king_of_the_hill' as const;
  private players: SimPlayer[] = [];
  private timeLeft = 120;
  private finished = false;
  private seed = 0;
  private dashes = new Map<string, DashState>();
  private respawns = new Map<string, RespawnState>();
  private pendingDash = new Map<string, boolean>();
  private impacts: Impact[] = [];
  private onHill = new Set<string>();
  private fallEvents: Array<{ id: string; x: number; y: number; color: string }> = [];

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
      role: undefined,
    }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.dashes.clear();
    this.respawns.clear();
    this.pendingDash.clear();
    this.impacts = [];
    this.onHill.clear();
    this.fallEvents = [];

    const spawns = kothSpawnPositions(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      p.vx = 0;
      p.vy = 0;
      p.angle = Math.atan2(-p.y, -p.x); // face center
      p.cooldown = 0;
    });
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || this.respawns.has(p.id)) return;
    const prev = p.input.action;
    p.input = { ...input };
    if (input.action && !prev && p.cooldown <= 0) {
      this.pendingDash.set(playerId, true);
    }
  }

  update(dt: number): void {
    if (this.finished) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.impacts = [];
    this.fallEvents = [];
    this.onHill.clear();

    this.tickRespawns(dt);
    this.startDashes();
    this.tickMovement(dt);
    this.resolveCollisions();
    this.tickScoring(dt);
    this.checkFalls();

    if (this.timeLeft <= 0) this.finish();
  }

  private tickRespawns(dt: number) {
    for (const [id, rs] of [...this.respawns.entries()]) {
      rs.t -= dt;
      const p = this.players.find((x) => x.id === id);
      if (!p) {
        this.respawns.delete(id);
        continue;
      }
      if (rs.t > 0) {
        p.vx = 0;
        p.vy = 0;
        p.input = createEmptyInput();
        p.role = 'respawning';
        continue;
      }
      const pads = kothSpawnPositions(4);
      const pad = pads[rs.pad % pads.length];
      p.x = pad.x;
      p.y = pad.y;
      p.vx = 0;
      p.vy = 0;
      p.angle = Math.atan2(-pad.y, -pad.x);
      p.alive = true;
      p.eliminated = false;
      p.role = undefined;
      p.cooldown = 0.25;
      this.respawns.delete(id);
      this.dashes.delete(id);
    }
  }

  private startDashes() {
    for (const id of [...this.pendingDash.keys()]) {
      this.pendingDash.delete(id);
      const p = this.players.find((x) => x.id === id);
      if (!p || this.respawns.has(id) || p.cooldown > 0) continue;
      let dx = 0;
      let dy = 0;
      if (p.input.left) dx -= 1;
      if (p.input.right) dx += 1;
      if (p.input.up) dy -= 1;
      if (p.input.down) dy += 1;
      if (!dx && !dy) {
        dx = Math.cos(p.angle || 0);
        dy = Math.sin(p.angle || 0);
      }
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      this.dashes.set(id, { t: KOTH_DASH_DURATION_SEC, dx, dy });
      p.cooldown = KOTH_DASH_COOLDOWN_SEC;
      p.vx = dx * KOTH_DASH_SPEED;
      p.vy = dy * KOTH_DASH_SPEED;
      p.angle = Math.atan2(dy, dx);
    }
  }

  private tickMovement(dt: number) {
    for (const p of this.players) {
      if (this.respawns.has(p.id)) continue;
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

      const dash = this.dashes.get(p.id);
      if (dash) {
        dash.t -= dt;
        p.vx = dash.dx * KOTH_DASH_SPEED;
        p.vy = dash.dy * KOTH_DASH_SPEED;
        if (dash.t <= 0) this.dashes.delete(p.id);
      } else {
        let ix = 0;
        let iy = 0;
        if (p.input.left) ix -= 1;
        if (p.input.right) ix += 1;
        if (p.input.up) iy -= 1;
        if (p.input.down) iy += 1;
        if (ix || iy) {
          const len = Math.hypot(ix, iy) || 1;
          ix /= len;
          iy /= len;
          p.vx += ix * KOTH_ACCEL * dt;
          p.vy += iy * KOTH_ACCEL * dt;
          p.angle = Math.atan2(iy, ix);
        }
        // light momentum friction
        const damp = Math.exp(-KOTH_FRICTION * dt);
        p.vx *= damp;
        p.vy *= damp;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > KOTH_MAX_SPEED) {
          p.vx = (p.vx / spd) * KOTH_MAX_SPEED;
          p.vy = (p.vy / spd) * KOTH_MAX_SPEED;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private resolveCollisions() {
    const n = this.players.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = this.players[i];
        const b = this.players[j];
        if (this.respawns.has(a.id) || this.respawns.has(b.id)) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist >= KOTH_BUMP_RADIUS) continue;

        const ux = dx / dist;
        const uy = dy / dist;
        const overlap = KOTH_BUMP_RADIUS - dist;
        // soft separation
        a.x -= ux * overlap * 0.5;
        a.y -= uy * overlap * 0.5;
        b.x += ux * overlap * 0.5;
        b.y += uy * overlap * 0.5;

        const aDash = this.dashes.has(a.id);
        const bDash = this.dashes.has(b.id);
        const rel = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;

        if (aDash || bDash || Math.abs(rel) > 80) {
          const power = aDash || bDash ? 1.15 : Math.min(1.2, Math.abs(rel) / 280);
          const knock = KOTH_KNOCKBACK * (0.55 + power * 0.55);
          if (aDash && !bDash) {
            b.vx += ux * knock;
            b.vy += uy * knock;
            a.vx *= 0.55;
            a.vy *= 0.55;
          } else if (bDash && !aDash) {
            a.vx -= ux * knock;
            a.vy -= uy * knock;
            b.vx *= 0.55;
            b.vy *= 0.55;
          } else {
            a.vx -= ux * knock * 0.55;
            a.vy -= uy * knock * 0.55;
            b.vx += ux * knock * 0.55;
            b.vy += uy * knock * 0.55;
          }
          this.impacts.push({
            x: (a.x + b.x) * 0.5,
            y: (a.y + b.y) * 0.5,
            power,
            kind: 'bump',
          });
        } else {
          // gentle bounce
          const bounce = 40;
          a.vx -= ux * bounce;
          a.vy -= uy * bounce;
          b.vx += ux * bounce;
          b.vy += uy * bounce;
        }
      }
    }
  }

  private tickScoring(dt: number) {
    for (const p of this.players) {
      if (this.respawns.has(p.id)) continue;
      if (isOnHill(p.x, p.y)) {
        this.onHill.add(p.id);
        p.score += KOTH_SCORE_PER_SEC * dt;
        p.role = 'king';
      } else if (p.role === 'king') {
        p.role = undefined;
      }
    }
  }

  private checkFalls() {
    for (const p of this.players) {
      if (this.respawns.has(p.id)) continue;
      if (!isOutsideKothArena(p.x, p.y)) continue;

      this.fallEvents.push({ id: p.id, x: p.x, y: p.y, color: p.color });
      this.impacts.push({ x: p.x, y: p.y, power: 0.9, kind: 'fall' });

      // Nearest corner pad for respawn
      const pads = kothSpawnPositions(4);
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < pads.length; i++) {
        const d = Math.hypot(pads[i].x - p.x, pads[i].y - p.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }

      p.vx = 0;
      p.vy = 0;
      p.alive = true;
      p.eliminated = false;
      p.role = 'respawning';
      // park slightly off-map so they don't keep falling / scoring
      p.x = pads[best].x * 1.35;
      p.y = pads[best].y * 1.35;
      this.dashes.delete(p.id);
      this.respawns.set(p.id, { t: KOTH_RESPAWN_DELAY_SEC, pad: best });
    }
  }

  private finish() {
    this.finished = true;
    [...this.players]
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .forEach((p, i) => {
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
        score: Math.floor(p.score),
      }));
  }

  getSnapshot(tick: number, phase: RoomPhase): GameStateSnapshot {
    const impacts = this.impacts.splice(0, this.impacts.length);
    const falls = this.fallEvents.splice(0, this.fallEvents.length);
    const respawning: Record<string, number> = {};
    for (const [id, rs] of this.respawns) respawning[id] = rs.t;

    return {
      gameId: this.gameId,
      tick,
      timeLeft: this.timeLeft,
      phase,
      players: this.players.map((p) => {
        const snap = toPlayerSnapshot(p);
        snap.score = Math.floor(p.score);
        return snap;
      }),
      seed: this.seed,
      entities: {
        arenaRadius: KOTH_ARENA_RADIUS,
        hillRadius: KOTH_HILL_RADIUS,
        playerRadius: KOTH_PLAYER_RADIUS,
        onHill: [...this.onHill],
        impacts,
        falls,
        respawning,
        dashCooldown: KOTH_DASH_COOLDOWN_SEC,
        spawnPads: kothSpawnPositions(4),
      },
    };
  }
}
