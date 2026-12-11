import {
  HEX_FALL_DELAY_MS,
  HEX_LAYER_COUNT,
  HEX_LAYER_SPACING,
  HEX_MOVE_SPEED,
  HEX_PLAYER_RADIUS,
  HEX_RADIUS,
  HEX_SUPPORT_RADIUS,
  buildHexLayers,
  hexToPixel,
  pixelToHex,
  spawnPositions,
  tileKey,
} from '../games/hexFall';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

interface TileState {
  key: string;
  q: number;
  r: number;
  layer: number;
  solid: boolean;
  fallingAt: number | null;
}

export class HexFallEngine implements GameEngine {
  readonly gameId = 'hex_fall' as const;
  private players: SimPlayer[] = [];
  private tiles = new Map<string, TileState>();
  private timeLeft = 90;
  private elapsed = 0;
  private finished = false;
  private placeCounter = 0;

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.players = players.map((p) => ({
      ...p,
      input: createEmptyInput(),
      alive: true,
      eliminated: false,
      score: 0,
      place: 0,
      layer: 0,
    }));
    this.timeLeft = durationSec;
    this.elapsed = 0;
    this.finished = false;
    this.placeCounter = 0;
    this.tiles.clear();
    const grid = buildHexLayers(seed);
    for (const t of grid) {
      this.tiles.set(t.key, { ...t, solid: true, fallingAt: null });
    }
    const topTiles = grid.filter((t) => t.layer === 0);
    const spawns = spawnPositions(this.players.length, topTiles);
    this.players.forEach((p, i) => {
      p.x = spawns[i].x;
      p.y = spawns[i].y;
      p.vx = 0;
      p.vy = 0;
      p.layer = 0;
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
    const now = this.elapsed * 1000;

    for (const p of this.players) {
      if (!p.alive) continue;
      let dx = 0;
      let dy = 0;
      if (p.input.left) dx -= 1;
      if (p.input.right) dx += 1;
      if (p.input.up) dy -= 1;
      if (p.input.down) dy += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        p.vx = (dx / len) * HEX_MOVE_SPEED;
        p.vy = (dy / len) * HEX_MOVE_SPEED;
      } else {
        p.vx *= 0.8;
        p.vy *= 0.8;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const layer = p.layer ?? 0;
      const { q, r } = pixelToHex(p.x, p.y);
      const key = tileKey(layer, q, r);
      const tile = this.tiles.get(key);
      if (!tile || !tile.solid) {
        // check if any solid tile on this layer within support radius
        let supported = false;
        for (const t of this.tiles.values()) {
          if (!t.solid || t.layer !== layer) continue;
          const c = hexToPixel(t.q, t.r);
          if (Math.hypot(c.x - p.x, c.y - p.y) < HEX_SUPPORT_RADIUS) {
            supported = true;
            if (!t.fallingAt) t.fallingAt = now + HEX_FALL_DELAY_MS;
            break;
          }
        }
        if (!supported) this.dropOrEliminate(p);
      } else if (!tile.fallingAt) {
        tile.fallingAt = now + HEX_FALL_DELAY_MS;
      }
    }

    for (const t of this.tiles.values()) {
      if (t.solid && t.fallingAt !== null && now >= t.fallingAt) {
        t.solid = false;
      }
    }

    const alive = this.players.filter((p) => p.alive);
    // Solo practice: only end when timer hits 0 or the lone player falls
    const lastStanding = this.players.length > 1 && alive.length <= 1;
    if (alive.length === 0 || lastStanding || this.timeLeft <= 0) {
      this.finish();
    }
  }

  /** Drop one rung; eliminate only if already on the bottom layer. */
  private dropOrEliminate(p: SimPlayer) {
    const layer = p.layer ?? 0;
    if (layer < HEX_LAYER_COUNT - 1) {
      p.layer = layer + 1;
      // soft land: kill horizontal carry a bit so drops feel readable
      p.vx *= 0.35;
      p.vy *= 0.35;
      return;
    }
    this.eliminate(p);
  }

  private eliminate(p: SimPlayer) {
    if (!p.alive) return;
    p.alive = false;
    p.eliminated = true;
    this.placeCounter += 1;
    // placement assigned at finish based on elimination order (last eliminated = higher)
    p.place = this.players.length - this.placeCounter + 1;
  }

  private finish() {
    this.finished = true;
    const alive = this.players.filter((p) => p.alive).sort((a, b) => b.score - a.score);
    let place = 1;
    for (const p of alive) {
      p.place = place++;
      p.score += 10;
    }
    const dead = this.players.filter((p) => !p.alive).sort((a, b) => a.place - b.place);
    // already have places from elimination
    void dead;
  }

  isFinished(): boolean {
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
        tiles: Array.from(this.tiles.values()).map((t) => ({
          key: t.key,
          q: t.q,
          r: t.r,
          layer: t.layer,
          solid: t.solid,
          fallingAt: t.fallingAt,
          x: hexToPixel(t.q, t.r).x,
          y: hexToPixel(t.q, t.r).y,
        })),
        /** Engine clock (ms) — same basis as fallingAt for client fade curves. */
        elapsedMs: this.elapsed * 1000,
        fallDelayMs: HEX_FALL_DELAY_MS,
        playerRadius: HEX_PLAYER_RADIUS,
        layerCount: HEX_LAYER_COUNT,
        layerSpacing: HEX_LAYER_SPACING,
        hexRadius: HEX_RADIUS,
      },
    };
  }
}
