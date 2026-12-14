import Matter from 'matter-js';
import {
  BUMPER_ACCEL,
  BUMPER_ARENA_RADIUS,
  BUMPER_BOUNCE,
  BUMPER_BRAKE,
  BUMPER_COAST_DRAG,
  BUMPER_FRICTION,
  BUMPER_KNOCKBACK,
  BUMPER_MATTER_DT,
  BUMPER_MAX_SPEED,
  BUMPER_PLAYER_RADIUS,
  BUMPER_REVERSE_ACCEL,
  BUMPER_REVERSE_MAX,
  BUMPER_STEER_RATE,
  BUMPER_TURN_SLIP,
  bumperSpawnPositions,
  isOutsideArena,
} from '../games/bumperBrawl';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

/**
 * Matter.js stores `body.velocity` as displacement-per-engine-step, not units/sec.
 * Feeding "units/sec" values (~200–400) into setVelocity while stepping at 50ms
 * moved cars an entire arena radius in one tick → instant elim on throttle.
 *
 * Driving math uses world units/sec; we convert at the Matter boundary using
 * BUMPER_MATTER_DT substeps (≤16.67ms) so forces/collisions stay stable.
 */
export class BumperBrawlEngine implements GameEngine {
  readonly gameId = 'bumper_brawl' as const;
  private players: SimPlayer[] = [];
  private bodies = new Map<string, Matter.Body>();
  private engine!: Matter.Engine;
  private timeLeft = 90;
  private finished = false;
  private placeCounter = 0;
  private seed = 0;
  private facing = new Map<string, number>();
  private knockouts = new Map<string, number>();
  private impacts: Array<{ x: number; y: number; power: number }> = [];

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.seed = seed;
    this.players = players.map((p) => ({
      ...p,
      input: createEmptyInput(),
      alive: true,
      eliminated: false,
      score: 0,
      place: 0,
    }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.placeCounter = 0;
    this.bodies.clear();
    this.facing.clear();
    this.knockouts.clear();
    this.impacts = [];
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 0 },
      enableSleeping: false,
    });

    const spawns = bumperSpawnPositions(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      // Face toward arena center so opening throttle drives inward, not off the rim.
      const face = Math.atan2(-spawns[i].y, -spawns[i].x);
      this.facing.set(p.id, face);
      p.angle = face;
      p.vx = 0;
      p.vy = 0;
      this.knockouts.set(p.id, 0);
      const body = Matter.Bodies.circle(p.x, p.y, BUMPER_PLAYER_RADIUS, {
        frictionAir: BUMPER_FRICTION,
        restitution: BUMPER_BOUNCE,
        friction: 0.002,
        label: p.id,
        density: 0.002,
      });
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(body, 0);
      this.bodies.set(p.id, body);
    });
    Matter.Composite.add(this.engine.world, [...this.bodies.values()]);

    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      // Matter 0.20 getVelocity is in units per base-delta (~1/60s)
      const toWorld = 1 / BUMPER_MATTER_DT;
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        if (!a.label || !b.label) continue;
        if (!this.bodies.has(a.label) || !this.bodies.has(b.label)) continue;
        const nx = b.position.x - a.position.x;
        const ny = b.position.y - a.position.y;
        const dist = Math.hypot(nx, ny) || 1;
        const ux = nx / dist;
        const uy = ny / dist;
        const va = Matter.Body.getVelocity(a);
        const vb = Matter.Body.getVelocity(b);
        const relVx = (va.x - vb.x) * toWorld;
        const relVy = (va.y - vb.y) * toWorld;
        const approach = relVx * ux + relVy * uy;
        if (approach < 35) continue;
        const boost = approach * BUMPER_KNOCKBACK * 0.012; // world units/sec
        Matter.Body.setVelocity(a, {
          x: va.x - (ux * boost) / toWorld,
          y: va.y - (uy * boost) / toWorld,
        });
        Matter.Body.setVelocity(b, {
          x: vb.x + (ux * boost) / toWorld,
          y: vb.y + (uy * boost) / toWorld,
        });
        this.impacts.push({
          x: (a.position.x + b.position.x) * 0.5,
          y: (a.position.y + b.position.y) * 0.5,
          power: Math.min(1.5, approach / 260),
        });
        (a as Matter.Body & { lastHitBy?: string }).lastHitBy = b.label;
        (b as Matter.Body & { lastHitBy?: string }).lastHitBy = a.label;
      }
    });
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (p && p.alive) p.input = { ...input };
  }

  update(dt: number): void {
    if (this.finished) return;
    const step = Math.max(1 / 120, Math.min(0.05, dt));
    this.timeLeft = Math.max(0, this.timeLeft - step);
    this.impacts = [];

    const mdt = BUMPER_MATTER_DT;

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;

      let face = this.facing.get(p.id) ?? p.angle ?? 0;
      const steer = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);

      // Matter 0.20 velocities are units-per-base-delta; convert to units/sec
      const mv = Matter.Body.getVelocity(body);
      let vx = mv.x / mdt;
      let vy = mv.y / mdt;
      let speed = Math.hypot(vx, vy);

      const steerScale = 0.5 + 0.5 / (1 + speed / 150);
      face += steer * BUMPER_STEER_RATE * steerScale * step;
      this.facing.set(p.id, face);
      p.angle = face;

      const fx = Math.cos(face);
      const fy = Math.sin(face);

      // Oily turn: keep most lateral velocity → long drifts
      if (Math.abs(steer) > 0 && speed > 24) {
        const along = vx * fx + vy * fy;
        const lx = vx - fx * along;
        const ly = vy - fy * along;
        vx = fx * along + lx * BUMPER_TURN_SLIP;
        vy = fy * along + ly * BUMPER_TURN_SLIP;
        speed = Math.hypot(vx, vy);
      }

      const braking = p.input.action || p.input.action2;
      if (braking) {
        vx *= BUMPER_BRAKE;
        vy *= BUMPER_BRAKE;
      }

      const throttle = (p.input.up ? 1 : 0) - (p.input.down ? 1 : 0);
      if (throttle !== 0) {
        const accel = throttle > 0 ? BUMPER_ACCEL : BUMPER_REVERSE_ACCEL;
        vx += fx * throttle * accel * step;
        vy += fy * throttle * accel * step;
      } else if (!braking && speed > 1) {
        // Light ice drag while coasting — still very slippery
        const drag = Math.min(speed, BUMPER_COAST_DRAG * step);
        vx -= (vx / speed) * drag;
        vy -= (vy / speed) * drag;
      }

      speed = Math.hypot(vx, vy);
      const alongNow = vx * fx + vy * fy;
      // Use reverse cap whenever mostly moving backward relative to facing
      const maxSpd = alongNow < -4 ? BUMPER_REVERSE_MAX : BUMPER_MAX_SPEED;
      if (speed > maxSpd) {
        const s = maxSpd / speed;
        vx *= s;
        vy *= s;
      }

      Matter.Body.setVelocity(body, { x: vx * mdt, y: vy * mdt });
      Matter.Body.setAngle(body, face);
      Matter.Body.setAngularVelocity(body, 0);
      body.force.x = 0;
      body.force.y = 0;
    }

    // Substep Matter at base-delta (≤16.67ms) so Verlet + setVelocity stay stable
    const substeps = Math.max(1, Math.round(step / mdt));
    for (let i = 0; i < substeps; i++) {
      Matter.Engine.update(this.engine, mdt * 1000);
    }

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;

      const mv = Matter.Body.getVelocity(body);
      let vx = mv.x / mdt;
      let vy = mv.y / mdt;
      const spd = Math.hypot(vx, vy);
      const postMax = BUMPER_MAX_SPEED * 1.4; // brief knockback overspeed
      if (spd > postMax) {
        const s = postMax / spd;
        vx *= s;
        vy *= s;
        Matter.Body.setVelocity(body, { x: vx * mdt, y: vy * mdt });
      }

      p.x = body.position.x;
      p.y = body.position.y;
      p.vx = vx;
      p.vy = vy;
      p.angle = this.facing.get(p.id) ?? body.angle;

      if (isOutsideArena(p.x, p.y)) {
        const hitBy = (body as Matter.Body & { lastHitBy?: string }).lastHitBy;
        if (hitBy && hitBy !== p.id) {
          this.knockouts.set(hitBy, (this.knockouts.get(hitBy) || 0) + 1);
          const attacker = this.players.find((x) => x.id === hitBy);
          if (attacker) attacker.score += 1;
        }
        this.eliminate(p);
        Matter.Composite.remove(this.engine.world, body);
        this.bodies.delete(p.id);
      }
    }

    const alive = this.players.filter((x) => x.alive);
    if (alive.length <= 1 || this.timeLeft <= 0) this.finish();
  }

  private eliminate(p: SimPlayer) {
    if (!p.alive) return;
    p.alive = false;
    p.eliminated = true;
    this.placeCounter += 1;
    p.place = this.players.length - this.placeCounter + 1;
  }

  private finish() {
    this.finished = true;
    const alive = this.players.filter((x) => x.alive);
    alive
      .sort((a, b) => {
        const ka = this.knockouts.get(a.id) || 0;
        const kb = this.knockouts.get(b.id) || 0;
        if (kb !== ka) return kb - ka;
        return Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y);
      })
      .forEach((p, i) => {
        p.place = i + 1;
        p.score += 10;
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
    const impacts = this.impacts.splice(0, this.impacts.length);
    return {
      gameId: this.gameId,
      tick,
      timeLeft: this.timeLeft,
      phase,
      players: this.players.map(toPlayerSnapshot),
      seed: this.seed,
      entities: {
        arenaRadius: BUMPER_ARENA_RADIUS,
        playerRadius: BUMPER_PLAYER_RADIUS,
        impacts,
        knockouts: Object.fromEntries(this.knockouts),
      },
    };
  }
}
