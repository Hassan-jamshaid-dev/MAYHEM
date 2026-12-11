import type { GameId } from './types';

export const APP_NAME = 'MAYHEM';

export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

export const QUICK_MATCH_DURATION_SEC = 120;
export const TOURNAMENT_ROUNDS_OPTIONS = [3, 5] as const;

export const COINS_PER_WIN = 50;
export const COINS_PER_PLACE = [50, 30, 15, 5];
export const COINS_PARTICIPATION = 5;

export const PLAYER_COLORS = ['#0095FF', '#FFD200', '#FF3B3B', '#2ED33C'] as const;

export const GAME_IDS: GameId[] = ['hex_fall', 'bumper_brawl', 'hideout', 'body_swap'];

export const GAME_META: Record<
  GameId,
  { name: string; shortName: string; description: string; color: string }
> = {
  hex_fall: {
    name: 'HEX FALL',
    shortName: 'Hex Fall',
    description: 'Hex tiles vanish after you step. Last standing wins!',
    color: '#8C32FF',
  },
  bumper_brawl: {
    name: 'BUMPER BRAWL',
    shortName: 'Bumper Brawl',
    description: 'Slippery bumper cars — knock rivals off the arena!',
    color: '#0095FF',
  },
  hideout: {
    name: 'HIDEOUT',
    shortName: 'Hideout',
    description: 'Runners get a head start. Seeker hunts with wider vision!',
    color: '#2ED33C',
  },
  body_swap: {
    name: 'BODY SWAP',
    shortName: 'Body Swap',
    description: 'Swap places on cooldown. Race for the objectives!',
    color: '#FFD200',
  },
};

export const TOURNAMENT_POINTS = [4, 3, 2, 1];

export const HIDEOUT_HEADSTART_SEC = 10;
export const HIDEOUT_DURATION_SEC = 90;
export const HIDEOUT_PING_INTERVAL_SEC = 8;

export const BODY_SWAP_COOLDOWN_SEC = 6;
export const BODY_SWAP_DURATION_SEC = 90;

export const HEX_FALL_DURATION_SEC = 90;
export const BUMPER_DURATION_SEC = 90;
