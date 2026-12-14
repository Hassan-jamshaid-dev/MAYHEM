import { HIDEOUT_HEADSTART_SEC, HIDEOUT_PING_INTERVAL_SEC } from '../constants';
import {
  HIDEOUT_CAPTURE_RADIUS,
  HIDEOUT_PING_RADIUS,
  HIDEOUT_PLAYER_SPEED,
  HIDEOUT_RUNNER_VISION,
  HIDEOUT_SEEKER_SPEED,
  HIDEOUT_SEEKER_VISION,
  approximatePingPos,
  canMoveTo,
  generateMaze,
  hideoutSpawns,
  type HideoutPing,
} from '../games/hideout';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

export class HideoutEngine implements GameEngine {
  readonly gameId = 'hideout' as const;
  private players: SimPlayer[] = [];
  private grid: number[][] = [];
  private timeLeft = 120;
  private elapsed = 0;
  private finished = false;
  private headstartLeft = HIDEOUT_HEADSTART_SEC;
  private nextPing = HIDEOUT_PING_INTERVAL_SEC;
  private pings: HideoutPing[] = [];
  private seed = 0;
  private catchOrder = 0;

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
    this.grid = generateMaze(seed);
    this.timeLeft = durationSec;
    this.elapsed = 0;
    this.finished = false;
    this.headstartLeft = HIDEOUT_HEADSTART_SEC;
    this.nextPing = HIDEOUT_PING_INTERVAL_SEC;
    this.pings = [];
    this.catchOrder = 0;

    const n = this.players.length;
    // 1 seeker, rest runners — random seeker from seed (works for 2–4)
    const seekerIndex = n <= 1 ? 0 : seed % n;
    const spawns = hideoutSpawns(this.grid, n, seed);
    let runnerSlot = 0;
    this.players.forEach((p, i) => {
      if (i === seekerIndex) {
        p.role = 'seeker';
        p.x = spawns.seeker.x;
        p.y = spawns.seeker.y;
      } else {
        p.role = 'runner';
        const s = spawns.runners[runnerSlot++] || spawns.runners[0] || spawns.seeker;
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

    for (const ping of this.pings) ping.t = Math.max(0, ping.t - dt);
    this.pings = this.pings.filter((p) => p.t > 0);

    // Approximate runner area pulses for the seeker (never exact position)
    if (this.headstartLeft <= 0) {
      this.nextPing -= dt;
      if (this.nextPing <= 0) {
        this.nextPing = HIDEOUT_PING_INTERVAL_SEC;
        this.fireRunnerPings();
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

    // Server-authoritative capture
    const seeker = this.players.find((p) => p.role === 'seeker' && p.alive);
    if (seeker && this.headstartLeft <= 0) {
      for (const r of this.players.filter((p) => p.role === 'runner' && p.alive)) {
        if (Math.hypot(r.x - seeker.x, r.y - seeker.y) < HIDEOUT_CAPTURE_RADIUS) {
          r.alive = false;
          r.eliminated = true;
          this.catchOrder += 1;
          r.place = this.catchOrder; // catch order (1 = first caught)
        }
      }
    }

    const runners = this.players.filter((p) => p.role === 'runner');
    const runnersAlive = runners.filter((p) => p.alive);
    // Solo / no runners: seeker cannot "win by catch" immediately — wait for timer
    if (runners.length > 0 && runnersAlive.length === 0) this.finish();
    else if (this.timeLeft <= 0) this.finish();
  }

  private fireRunnerPings() {
    const runners = this.players.filter((p) => p.role === 'runner' && p.alive);
    let salt = (this.seed + Math.floor(this.elapsed * 1000)) >>> 0;
    this.pings = runners.map((r) => {
      salt = (salt * 1664525 + 1013904223) >>> 0;
      const pos = approximatePingPos(r.x, r.y, salt ^ r.id.length * 997);
      return {
        x: pos.x,
        y: pos.y,
        radius: HIDEOUT_PING_RADIUS,
        t: 1.35,
        runnerId: r.id,
      };
    });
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
      runnersDead
        .sort((a, b) => b.place - a.place) // last caught ranks higher among dead
        .forEach((p, i) => {
          p.place = runnersAlive.length + 2 + i;
        });
    } else {
      seekers.forEach((p) => {
        p.place = 1;
        p.score += 10;
      });
      runnersDead
        .sort((a, b) => a.place - b.place) // first caught = worst among runners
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
    const primaryPing = this.pings[0] ?? null;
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
        // legacy single ping + full list for multi-runner pulses
        ping: primaryPing
          ? { x: primaryPing.x, y: primaryPing.y, radius: primaryPing.radius, t: primaryPing.t }
          : null,
        pings: this.pings.map((p) => ({ ...p })),
        vision: {
          runner: HIDEOUT_RUNNER_VISION,
          seeker: HIDEOUT_SEEKER_VISION,
        },
        captureRadius: HIDEOUT_CAPTURE_RADIUS,
      },
    };
  }
}
