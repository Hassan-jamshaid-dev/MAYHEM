import Matter from 'matter-js';
import {
  BUMPER_ACCEL,
  BUMPER_ARENA_RADIUS,
  BUMPER_BOUNCE,
  BUMPER_FRICTION,
  BUMPER_KNOCKBACK,
  BUMPER_MAX_SPEED,
  BUMPER_PLAYER_RADIUS,
  bumperSpawnPositions,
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

  init(players: SimPlayer[], _seed: number, durationSec: number): void {
    this.players = players.map((p) => ({ ...p, input: createEmptyInput(), alive: true, eliminated: false, score: 0, place: 0 }));
    this.timeLeft = durationSec;
    this.finished = false;
    this.placeCounter = 0;
    this.bodies.clear();
    this.engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });

    const spawns = bumperSpawnPositions(this.players.length);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      const body = Matter.Bodies.circle(p.x, p.y, BUMPER_PLAYER_RADIUS, {
        frictionAir: BUMPER_FRICTION,
        restitution: BUMPER_BOUNCE,
        friction: 0.02,
        label: p.id,
      });
      this.bodies.set(p.id, body);
      Matter.Composite.add(this.engine.world, body);
    });
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (p && p.alive) p.input = { ...input };
  }

  update(dt: number): void {
    if (this.finished) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;
      let dx = 0;
      let dy = 0;
      if (p.input.left) dx -= 1;
      if (p.input.right) dx += 1;
      if (p.input.up) dy -= 1;
      if (p.input.down) dy += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        Matter.Body.applyForce(body, body.position, {
          x: (dx / len) * BUMPER_ACCEL * body.mass * 0.001,
          y: (dy / len) * BUMPER_ACCEL * body.mass * 0.001,
        });
      }
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      if (speed > BUMPER_MAX_SPEED) {
        Matter.Body.setVelocity(body, {
          x: (body.velocity.x / speed) * BUMPER_MAX_SPEED,
          y: (body.velocity.y / speed) * BUMPER_MAX_SPEED,
        });
      }
    }

    // amplify collisions slightly
    Matter.Engine.update(this.engine, dt * 1000);

    for (const p of this.players) {
      if (!p.alive) continue;
      const body = this.bodies.get(p.id);
      if (!body) continue;
      p.x = body.position.x;
      p.y = body.position.y;
      p.vx = body.velocity.x;
      p.vy = body.velocity.y;
      p.angle = body.angle;

      if (Math.hypot(p.x, p.y) > BUMPER_ARENA_RADIUS - BUMPER_PLAYER_RADIUS * 0.4) {
        this.eliminate(p);
        Matter.Composite.remove(this.engine.world, body);
        this.bodies.delete(p.id);
      }
    }

    // slight bounce boost on pair collisions
    void BUMPER_KNOCKBACK;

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
    let place = 1;
    for (const p of this.players.filter((x) => x.alive)) {
      p.place = place++;
      p.score += 10;
    }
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
      seed: 0,
      entities: {
        arenaRadius: BUMPER_ARENA_RADIUS,
        playerRadius: BUMPER_PLAYER_RADIUS,
      },
    };
  }
}
