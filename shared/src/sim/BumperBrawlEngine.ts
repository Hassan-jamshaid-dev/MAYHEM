import Matter from 'matter-js';
import {
  BUMPER_ACCEL,
  BUMPER_ARENA_RADIUS,
  BUMPER_BOUNCE,
  BUMPER_BRAKE,
  BUMPER_FRICTION,
  BUMPER_KNOCKBACK,
  BUMPER_MAX_SPEED,
  BUMPER_PLAYER_RADIUS,
  BUMPER_REVERSE_ACCEL,
  BUMPER_STEER_RATE,
  BUMPER_TURN_SLIP,
  bumperSpawnPositions,
  isOutsideArena,
} from '../games/bumperBrawl';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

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
    this.engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });

    const spawns = bumperSpawnPositions(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      const face = Math.atan2(spawns[i].y, spawns[i].x) + Math.PI; // face inward
      this.facing.set(p.id, face);
      p.angle = face;
      this.knockouts.set(p.id, 0);
      const body = Matter.Bodies.circle(p.x, p.y, BUMPER_PLAYER_RADIUS, {
        frictionAir: BUMPER_FRICTION,
        restitution: BUMPER_BOUNCE,
        friction: 0.01,
        label: p.id,
        density: 0.0022,
      });
      this.bodies.set(p.id, body);
      Matter.Composite.add(this.engine.world, body);
    });

    Matter.Events.on(this.engine, 'collisionStart', (event) => {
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
        const relVx = a.velocity.x - b.velocity.x;
        const relVy = a.velocity.y - b.velocity.y;
        const approach = relVx * ux + relVy * uy;
        if (approach < 40) continue;
        const impulse = approach * BUMPER_KNOCKBACK * 0.018;
        Matter.Body.setVelocity(a, {
          x: a.velocity.x - ux * impulse,
          y: a.velocity.y - uy * impulse,
        });
        Matter.Body.setVelocity(b, {
          x: b.velocity.x + ux * impulse,
          y: b.velocity.y + uy * impulse,
        });
        this.impacts.push({
          x: (a.position.x + b.position.x) * 0.5,
          y: (a.position.y + b.position.y) * 0.5,
          power: Math.min(1.5, approach / 280),
        });
        // credit the faster car as the bumper
        const aSpeed = Math.hypot(a.velocity.x, a.velocity.y);
        const bSpeed = Math.hypot(b.velocity.x, b.velocity.y);
        const bumperId = aSpeed >= bSpeed ? a.label : b.label;
        this.knockouts.set(bumperId, (this.knockouts.get(bumperId) || 0) + 0); // impact only; KO credited on elim
        // stash last bumper id on bodies via plugin-less map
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
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.impacts = [];

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;

      let face = this.facing.get(p.id) ?? p.angle ?? 0;
      const steer = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      const steerScale = 0.55 + 0.45 / (1 + speed / 220);
      face += steer * BUMPER_STEER_RATE * steerScale * dt;
      this.facing.set(p.id, face);
      p.angle = face;

      // Slippery turn: bleed lateral velocity when steering hard
      if (Math.abs(steer) > 0 && speed > 40) {
        const fx = Math.cos(face);
        const fy = Math.sin(face);
        const forward = body.velocity.x * fx + body.velocity.y * fy;
        const lx = body.velocity.x - fx * forward;
        const ly = body.velocity.y - fy * forward;
        Matter.Body.setVelocity(body, {
          x: fx * forward + lx * BUMPER_TURN_SLIP,
          y: fy * forward + ly * BUMPER_TURN_SLIP,
        });
      }

      if (p.input.action || p.input.action2) {
        Matter.Body.setVelocity(body, {
          x: body.velocity.x * BUMPER_BRAKE,
          y: body.velocity.y * BUMPER_BRAKE,
        });
      }

      const forward = (p.input.up ? 1 : 0) - (p.input.down ? 1 : 0);
      if (forward !== 0) {
        const accel = forward > 0 ? BUMPER_ACCEL : BUMPER_REVERSE_ACCEL;
        Matter.Body.applyForce(body, body.position, {
          x: Math.cos(face) * forward * accel * body.mass * 0.001,
          y: Math.sin(face) * forward * accel * body.mass * 0.001,
        });
      }

      const spd = Math.hypot(body.velocity.x, body.velocity.y);
      if (spd > BUMPER_MAX_SPEED) {
        Matter.Body.setVelocity(body, {
          x: (body.velocity.x / spd) * BUMPER_MAX_SPEED,
          y: (body.velocity.y / spd) * BUMPER_MAX_SPEED,
        });
      }
    }

    Matter.Engine.update(this.engine, dt * 1000);

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;
      p.x = body.position.x;
      p.y = body.position.y;
      p.vx = body.velocity.x;
      p.vy = body.velocity.y;
      p.angle = this.facing.get(p.id) ?? body.angle;

      if (isOutsideArena(p.x, p.y)) {
        const hitBy = (body as Matter.Body & { lastHitBy?: string }).lastHitBy;
        if (hitBy) {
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
    // Survivors ranked by knockouts then proximity to center (survival / control)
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
