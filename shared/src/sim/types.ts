import type {
  GameId,
  GameStateSnapshot,
  PlayerInput,
  PlayerStateSnapshot,
  RoomPhase,
} from '../types';

export interface SimPlayer {
  id: string;
  guestId: string;
  displayName: string;
  color: string;
  skin: string;
  trail: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  eliminated: boolean;
  role?: string;
  cooldown: number;
  score: number;
  place: number;
  input: PlayerInput;
}

export interface GameEngine {
  readonly gameId: GameId;
  init(players: SimPlayer[], seed: number, durationSec: number): void;
  setInput(playerId: string, input: PlayerInput): void;
  update(dt: number): void;
  getSnapshot(tick: number, phase: RoomPhase): GameStateSnapshot;
  isFinished(): boolean;
  getPlacements(): Array<{ id: string; guestId: string; displayName: string; place: number; score: number }>;
}

export function toPlayerSnapshot(p: SimPlayer): PlayerStateSnapshot {
  return {
    id: p.id,
    guestId: p.guestId,
    displayName: p.displayName,
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    angle: p.angle,
    alive: p.alive,
    eliminated: p.eliminated,
    role: p.role,
    cooldown: p.cooldown,
    color: p.color,
    skin: p.skin,
    trail: p.trail,
    score: p.score,
  };
}
