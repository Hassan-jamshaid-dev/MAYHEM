export type GameId =
  | 'hex_fall'
  | 'bumper_brawl'
  | 'prison_escape'
  | 'body_swap'
  | 'king_of_the_hill';

export type MatchMode = 'quick' | 'tournament';

export type PlayMode = 'online' | 'offline';

export type RoomPhase =
  | 'lobby'
  | 'countdown'
  | 'playing'
  | 'round_results'
  | 'match_results';

export interface Vec2 {
  x: number;
  y: number;
}

export interface GuestProfile {
  id: string;
  displayName: string;
  coins: number;
  wins: number;
  equippedColor: string;
  equippedSkin: string;
  equippedTrail: string;
  equippedVictory: string;
  unlockedCosmeticIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LobbyPlayer {
  sessionId: string;
  guestId: string;
  displayName: string;
  color: string;
  skin: string;
  trail: string;
  ready: boolean;
  isHost: boolean;
  score: number;
  isBot?: boolean;
}

export interface TournamentConfig {
  rounds: 3 | 5;
  games: GameId[];
}

export interface MatchConfig {
  mode: MatchMode;
  gameId?: GameId;
  tournament?: TournamentConfig;
  durationSec: number;
  maxPlayers: number;
  isPublic: boolean;
}

export interface RoundResult {
  roundIndex: number;
  gameId: GameId;
  placements: Array<{ guestId: string; displayName: string; place: number; points: number }>;
}

export interface MatchSummary {
  mode: MatchMode;
  rounds: RoundResult[];
  finalStandings: Array<{ guestId: string; displayName: string; score: number; place: number }>;
  coinsAwarded: Record<string, number>;
}

export interface CosmeticItem {
  id: string;
  name: string;
  type: 'color' | 'skin' | 'trail' | 'victory';
  price: number;
  preview: string;
  unlockDefault?: boolean;
}

export interface DailyChallenge {
  date: string;
  gameId: GameId;
  seed: number;
  description: string;
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  action: boolean;
  action2: boolean;
}

export interface PlayerStateSnapshot {
  id: string;
  guestId: string;
  displayName: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  eliminated: boolean;
  role?: string;
  cooldown?: number;
  /** Visual / outer color (may be shuffled in Body Swap). */
  color: string;
  skin: string;
  trail: string;
  score: number;
  /** Hex Fall platform rung (0 = top). */
  layer?: number;
  /** Current HP (Body Swap combat). */
  hp?: number;
  maxHp?: number;
  /**
   * Fixed true/inner identity color (Body Swap).
   * Clients must only surface this for the local player — never spoil others' IDs in UI.
   */
  trueColor?: string;
  /** Body Swap: seconds remaining on fire-sword buff (0 = inactive). */
  fireBuff?: number;
}

export interface GameStateSnapshot {
  gameId: GameId;
  tick: number;
  timeLeft: number;
  phase: RoomPhase;
  players: PlayerStateSnapshot[];
  entities: Record<string, unknown>;
  seed: number;
}
