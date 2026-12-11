import { HIDEOUT_HEADSTART_SEC, HIDEOUT_PING_INTERVAL_SEC } from '../constants';
import {
  HIDEOUT_PLAYER_SPEED,
  HIDEOUT_PING_RADIUS,
  HIDEOUT_RUNNER_VISION,
  HIDEOUT_SEEKER_SPEED,
  HIDEOUT_SEEKER_VISION,
  canMoveTo,
  generateMaze,
  hideoutSpawns,
} from '../games/hideout';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

export class HideoutEngine implements GameEngine {
  readonly gameId = 'hideout' as const;
  private players: SimPlayer[] = [];
  private grid: number[][] = [];
  private timeLeft = 90;
  private elapsed = 0;
  private finished = false;
  private headstartLeft = HIDEOUT_HEADSTART_SEC;
  private nextPing = HIDEOUT_PING_INTERVAL_SEC;
  private pingActive = 0;
  private pingPos = { x: 0, y: 0 };
  private seed = 0;

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.seed = seed;
    this.players = players.map((p) => ({ ...p, input: createEmptyInput(), alive: true, eliminated: false, score: 0, place: 0, cooldown: 0 }));
    this.grid = generateMaze(seed);
    this.timeLeft = durationSec;
    this.elapsed = 0;
    this.finished = false;
    this.headstartLeft = HIDEOUT_HEADSTART_SEC;
    this.nextPing = HIDEOUT_PING_INTERVAL_SEC;
    this.pingActive = 0;

    const spawns = hideoutSpawns(this.grid, this.players.length, seed);
    // first player is seeker
    this.players.forEach((p, i) => {
      if (i === 0) {
        p.role = 'seeker';
        p.x = spawns.seeker.x;
        p.y = spawns.seeker.y;
      } else {
        p.role = 'runner';
        const s = spawns.runners[i - 1] || spawns.runners[0];
        p.x = s.x;
        p.y = s.y;
      }
      p.vx = 0;
      p.vy = 0;
    });
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (p && p.alive) p.input = { ...input };
  }

  update(dt: number): void {
    if (this.finished) return;
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.headstartLeft > 0) this.headstartLeft = Math.max(0, this.headstartLeft - dt);
    if (this.pingActive > 0) this.pingActive = Math.max(0, this.pingActive - dt);
    this.nextPing -= dt;
    if (this.nextPing <= 0) {
      this.nextPing = HIDEOUT_PING_INTERVAL_SEC;
      const seeker = this.players.find((p) => p.role === 'seeker');
      if (seeker) {
        this.pingPos = { x: seeker.x, y: seeker.y };
        this.pingActive = 1.2;
      }
    }

    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.role === 'seeker' && this.headstartLeft > 0) continue;

      let dx = 0;
      let dy = 0;
      if (p.input.left) dx -= 1;
      if (p.input.right) dx += 1;
      if (p.input.up) dy -= 1;
      if (p.input.down) dy += 1;
      const speed = p.role === 'seeker' ? HIDEOUT_SEEKER_SPEED : HIDEOUT_PLAYER_SPEED;
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        const nx = p.x + (dx / len) * speed * dt;
        const ny = p.y + (dy / len) * speed * dt;
        if (canMoveTo(this.grid, nx, p.y)) p.x = nx;
        if (canMoveTo(this.grid, p.x, ny)) p.y = ny;
        p.vx = (dx / len) * speed;
        p.vy = (dy / len) * speed;
      } else {
        p.vx = 0;
        p.vy = 0;
      }
    }

    const seeker = this.players.find((p) => p.role === 'seeker' && p.alive);
    if (seeker && this.headstartLeft <= 0) {
      for (const r of this.players.filter((p) => p.role === 'runner' && p.alive)) {
        if (Math.hypot(r.x - seeker.x, r.y - seeker.y) < 28) {
          r.alive = false;
          r.eliminated = true;
          r.place = this.players.filter((p) => p.role === 'runner' && p.eliminated).length;
        }
      }
    }

    const runnersAlive = this.players.filter((p) => p.role === 'runner' && p.alive);
    if (runnersAlive.length === 0 || this.timeLeft <= 0) this.finish();
  }

  private finish() {
    this.finished = true;
    const seekers = this.players.filter((p) => p.role === 'seeker');
    const runnersAlive = this.players.filter((p) => p.role === 'runner' && p.alive);
    const runnersDead = this.players.filter((p) => p.role === 'runner' && !p.alive);

    if (runnersAlive.length > 0) {
      // runners win — survive
      runnersAlive.forEach((p, i) => {
        p.place = i + 1;
        p.score += 10;
      });
      seekers.forEach((p) => {
        p.place = runnersAlive.length + 1;
      });
      runnersDead.forEach((p, i) => {
        p.place = runnersAlive.length + 2 + i;
      });
    } else {
      seekers.forEach((p) => {
        p.place = 1;
        p.score += 10;
      });
      runnersDead
        .sort((a, b) => a.place - b.place)
        .forEach((p, i) => {
          p.place = 2 + i;
        });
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
      seed: this.seed,
      entities: {
        grid: this.grid,
        headstartLeft: this.headstartLeft,
        ping: this.pingActive > 0 ? { ...this.pingPos, radius: HIDEOUT_PING_RADIUS, t: this.pingActive } : null,
        vision: {
          runner: HIDEOUT_RUNNER_VISION,
          seeker: HIDEOUT_SEEKER_VISION,
        },
      },
    };
  }
}
