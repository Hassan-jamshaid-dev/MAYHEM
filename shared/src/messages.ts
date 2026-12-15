import type { GameId, MatchConfig, MatchMode, PlayerInput, TournamentConfig } from './types';

/** Client → Server messages */
export const ClientMsg = {
  SET_READY: 'set_ready',
  UPDATE_NAME: 'update_name',
  START_MATCH: 'start_match',
  SET_MODE: 'set_mode',
  SET_TOURNAMENT: 'set_tournament',
  PICK_GAME: 'pick_game',
  PLAYER_INPUT: 'player_input',
  CONTINUE_ROUND: 'continue_round',
  REMATCH: 'rematch',
  LEAVE: 'leave',
  CHAT: 'chat',
} as const;

/** Server → Client messages */
export const ServerMsg = {
  ERROR: 'error',
  LOBBY_UPDATE: 'lobby_update',
  MATCH_START: 'match_start',
  ROUND_START: 'round_start',
  STATE: 'state',
  ROUND_END: 'round_end',
  MATCH_END: 'match_end',
  COUNTDOWN: 'countdown',
  CHAT: 'chat',
} as const;

export interface SetReadyPayload {
  ready: boolean;
}

export interface UpdateNamePayload {
  displayName: string;
}

export interface SetModePayload {
  mode: MatchMode;
  gameId?: GameId;
}

export interface SetTournamentPayload {
  rounds: 3 | 5;
  games: GameId[];
}

export interface PickGamePayload {
  gameId: GameId;
}

export interface PlayerInputPayload {
  input: PlayerInput;
  seq?: number;
}

export interface JoinOptions {
  guestId: string;
  displayName: string;
  color?: string;
  skin?: string;
  trail?: string;
  create?: boolean;
  roomCode?: string;
  publicQueue?: boolean;
  config?: Partial<MatchConfig>;
}

export function createEmptyInput(): PlayerInput {
  return { left: false, right: false, up: false, down: false, action: false, action2: false };
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim().slice(0, 16);
  if (trimmed.length < 2) return null;
  if (!/^[a-zA-Z0-9_\- ]+$/.test(trimmed)) return null;
  return trimmed;
}

export function validateRoomCode(code: string): string | null {
  const c = code.trim().toUpperCase();
  if (c.length !== 6) return null;
  if (!/^[A-Z0-9]+$/.test(c)) return null;
  return c;
}

export function validateTournament(cfg: TournamentConfig): TournamentConfig | null {
  if (cfg.rounds !== 3 && cfg.rounds !== 5) return null;
  if (!Array.isArray(cfg.games) || cfg.games.length !== cfg.rounds) return null;
  // Map legacy hideout → prison_escape for tournament history / old configs
  const games = cfg.games.map((g) =>
    (g as string) === 'hideout' ? 'prison_escape' : g
  ) as GameId[];
  if (
    !games.every(
      (g) =>
        g === 'hex_fall' ||
        g === 'bumper_brawl' ||
        g === 'prison_escape' ||
        g === 'body_swap' ||
        g === 'king_of_the_hill'
    )
  ) {
    return null;
  }
  return { ...cfg, games };
}
