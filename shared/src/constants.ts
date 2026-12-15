import type { GameId } from './types';

export const APP_NAME = 'MAYHEM';

export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Online / server authoritative tick rate. */
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/**
 * Offline same-device sim rate — high enough that held-key movement feels
 * arcade-continuous without relying solely on client prediction.
 * Online stays at TICK_RATE; only LocalMatchHost uses this.
 */
export const OFFLINE_TICK_RATE = 60;
export const OFFLINE_TICK_MS = 1000 / OFFLINE_TICK_RATE;

export const QUICK_MATCH_DURATION_SEC = 120;
export const TOURNAMENT_ROUNDS_OPTIONS = [3, 5] as const;

export const COINS_PER_WIN = 50;
export const COINS_PER_PLACE = [50, 30, 15, 5];
export const COINS_PARTICIPATION = 5;

export const PLAYER_COLORS = ['#0095FF', '#FFD200', '#FF3B3B', '#2ED33C'] as const;

export const GAME_IDS: GameId[] = [
  'hex_fall',
  'bumper_brawl',
  'prison_escape',
  'body_swap',
  'king_of_the_hill',
];

export const GAME_META: Record<
  GameId,
  { name: string; shortName: string; description: string; color: string }
> = {
  hex_fall: {
    name: 'HEX FALL',
    shortName: 'Hex Fall',
    description: 'Sky-kingdom hex stack — survive 4 rungs of vanishing tiles. Last standing wins!',
    color: '#8C32FF',
  },
  bumper_brawl: {
    name: 'BUMPER BRAWL',
    shortName: 'Bumper Brawl',
    description: 'Slippery bumper cars — knock rivals off the arena!',
    color: '#0095FF',
  },
  prison_escape: {
    name: 'PRISON ESCAPE',
    shortName: 'Prison Escape',
    description: 'Keys, vault, escape! Prisoners vs guards with scan beams.',
    color: '#FF8C00',
  },
  body_swap: {
    name: 'BODY SWAP',
    shortName: 'Body Swap',
    description: 'Lanky sword duels, tick damage, swaps! Paint shuffles 3× — trust no one!',
    color: '#FFD200',
  },
  king_of_the_hill: {
    name: 'KING OF THE HILL',
    shortName: 'King of the Hill',
    description: 'Hold the crown pedestal, bump rivals off the sky arena — highest score wins!',
    color: '#FFD200',
  },
};

export const TOURNAMENT_POINTS = [4, 3, 2, 1];

export const PRISON_ESCAPE_DURATION_SEC = 120;
/** @deprecated Tournament history shim — prefer PRISON_ESCAPE_DURATION_SEC */
export const HIDEOUT_DURATION_SEC = PRISON_ESCAPE_DURATION_SEC;

export const BODY_SWAP_COOLDOWN_SEC = 6;
export const BODY_SWAP_DURATION_SEC = 90;
/** Max HP per fighter. */
export const BODY_SWAP_MAX_HP = 100;
/** Continuous clash DoT while within sword range (HP / sec, server-authoritative). */
export const BODY_SWAP_DAMAGE_PER_SEC = 18;
/** Distance at which sword arcs overlap and tick damage applies. */
export const BODY_SWAP_SWORD_RANGE = 54;
/**
 * Hit-zone tick multipliers (relative Y of attacker vs defender).
 * Attacking from above → head; similar height → torso; from below → legs.
 */
export const BODY_SWAP_ZONE_LEGS_MULT = 0.5;
export const BODY_SWAP_ZONE_TORSO_MULT = 1;
export const BODY_SWAP_ZONE_HEAD_MULT = 1.75;
/** |Δy| band (world units) separating head/legs from torso. */
export const BODY_SWAP_ZONE_BAND = 12;
/**
 * Exactly 3 outer-color redistributions per match, at these fractions of match duration elapsed.
 * True/inner identity color never changes — only the painted outer look swaps.
 */
export const BODY_SWAP_SHUFFLE_AT_FRAC = [0.22, 0.48, 0.74] as const;
/**
 * Fire-bubble buff duration (seconds). Cleared on death.
 * Synced via player `fireBuff` remaining time in snapshots.
 */
export const BODY_SWAP_FIRE_BUFF_DURATION_SEC = 10;
/** Outgoing sword tick damage multiplier while fire buff is active. */
export const BODY_SWAP_FIRE_DAMAGE_MULT = 2;
/** Pickup radius for fire bubbles. */
export const BODY_SWAP_BUBBLE_RADIUS = 18;
/** Max concurrent fire bubbles in the arena. */
export const BODY_SWAP_BUBBLE_MAX = 2;
/** Mean seconds between bubble spawn attempts while under max. */
export const BODY_SWAP_BUBBLE_SPAWN_INTERVAL_SEC = 9;
/** Delay before the first bubble can appear each match. */
export const BODY_SWAP_BUBBLE_SPAWN_INITIAL_DELAY_SEC = 4;

export const HEX_FALL_DURATION_SEC = 90;
export const BUMPER_DURATION_SEC = 90;
export const KOTH_DURATION_SEC = 120;
