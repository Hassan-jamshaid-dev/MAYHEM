import {
  BODY_SWAP_DURATION_SEC,
  BUMPER_DURATION_SEC,
  HEX_FALL_DURATION_SEC,
  KOTH_DURATION_SEC,
  PRISON_ESCAPE_DURATION_SEC,
  PLAYER_COLORS,
  QUICK_MATCH_DURATION_SEC,
  TICK_MS,
  coinsForPlace,
  createEmptyInput,
  createEngine,
  placementPoints,
  type GameId,
  type GameStateSnapshot,
  type MatchMode,
  type MatchSummary,
  type PlayerInput,
  type RoundResult,
  type SimPlayer,
  type TournamentConfig,
} from '@mayhem/shared';
import type { NetHandlers } from '../net/colyseus';

export interface OfflinePlayer {
  id: string;
  guestId: string;
  displayName: string;
  color: string;
  skin: string;
  trail: string;
}

/**
 * Same-device match host mirroring server MatchController rules.
 */
export class LocalMatchHost {
  private engine = createEngine('hex_fall');
  private tick = 0;
  private interval: ReturnType<typeof setInterval> | null = null;
  private mode: MatchMode = 'quick';
  private gameId: GameId = 'hex_fall';
  private tournament?: TournamentConfig;
  private roundIndex = 0;
  private roundResults: RoundResult[] = [];
  private scores = new Map<string, number>();
  private players: OfflinePlayer[] = [];
  private handlers: NetHandlers = {};
  private phase: string = 'lobby';
  private seed = Date.now() % 1_000_000;
  /** Held keyboard codes — polled every sim step for continuous offline move. */
  private heldKeys: Set<string> | null = null;
  lobbyCode = 'LOCAL1';

  configure(opts: {
    mode: MatchMode;
    gameId?: GameId;
    tournament?: TournamentConfig;
    playerCount?: number;
    hostName?: string;
  }) {
    const count = Math.min(4, Math.max(1, opts.playerCount || 2));
    this.mode = opts.mode;
    this.tournament = opts.tournament;
    this.gameId = opts.mode === 'tournament' && opts.tournament
      ? opts.tournament.games[0]
      : opts.gameId || 'hex_fall';
    this.players = Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`,
      guestId: `offline_${i + 1}`,
      displayName: i === 0 ? opts.hostName || 'P1' : `P${i + 1}`,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      skin: 'skin_classic',
      trail: 'trail_none',
    }));
    this.scores.clear();
    this.players.forEach((p) => this.scores.set(p.id, 0));
    this.roundIndex = 0;
    this.roundResults = [];
    this.phase = 'lobby';
  }

  setHandlers(h: NetHandlers) {
    this.handlers = h;
    this.emitLobby();
  }

  emitLobby() {
    this.handlers.onLobby?.({
      code: this.lobbyCode,
      players: this.players.map((p, i) => ({
        sessionId: p.id,
        guestId: p.guestId,
        displayName: p.displayName,
        color: p.color,
        skin: p.skin,
        trail: p.trail,
        ready: true,
        isHost: i === 0,
        score: this.scores.get(p.id) || 0,
      })),
      mode: this.mode,
      gameId: this.gameId,
      tournament: this.tournament,
      phase: this.phase,
      isPublic: false,
      hostId: this.players[0]?.id || 'p1',
    });
  }

  setPlayerCount(n: number) {
    this.configure({
      mode: this.mode,
      gameId: this.gameId,
      tournament: this.tournament,
      playerCount: n,
      hostName: this.players[0]?.displayName,
    });
    this.emitLobby();
  }

  setInput(playerId: string, input: PlayerInput) {
    if (this.phase !== 'playing') return;
    this.engine.setInput(playerId, input);
  }

  /** Bind the live held-key Set (mutated by keydown/keyup). Cleared on unmount. */
  setHeldKeys(keys: Set<string> | null) {
    this.heldKeys = keys;
  }

  start() {
    void this.beginRound();
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  rematch() {
    this.stop();
    this.phase = 'lobby';
    this.roundIndex = 0;
    this.roundResults = [];
    this.scores.clear();
    this.players.forEach((p) => this.scores.set(p.id, 0));
    this.emitLobby();
  }

  private async beginRound() {
    this.stop();
    this.tick = 0;
    this.phase = 'countdown';
    if (this.mode === 'tournament' && this.tournament) {
      this.gameId = this.tournament.games[this.roundIndex];
    }
    this.engine = createEngine(this.gameId);
    const simPlayers: SimPlayer[] = this.players.map((p) => ({
      ...p,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      alive: true,
      eliminated: false,
      cooldown: 0,
      score: 0,
      place: 0,
      input: createEmptyInput(),
    }));
    const duration = offlineMatchDurationSec(this.gameId, this.mode);
    this.engine.init(simPlayers, this.seed + this.roundIndex * 17, duration);
    this.handlers.onRoundStart?.(this.gameId, this.roundIndex);
    this.handlers.onMatchStart?.({ mode: this.mode, gameId: this.gameId });
    // Show arena during countdown (no sim ticks yet — positions frozen).
    this.handlers.onState?.(this.engine.getSnapshot(0, 'countdown'));

    for (let n = 3; n >= 1; n--) {
      this.handlers.onCountdown?.(n);
      await sleep(700);
    }
    this.handlers.onCountdown?.(0);
    this.phase = 'playing';

    this.interval = setInterval(() => this.step(), TICK_MS);
  }

  private step() {
    // Sanity: poll held-key Set every sim tick (not keydown impulses).
    // Split bindings → continuous move for all seats while keys stay down.
    // Critical for prison_escape / body_swap: hold = keep moving every tick.
    if (this.heldKeys && this.phase === 'playing') {
      const inputs = readOfflineInputs(this.heldKeys);
      for (const [pid, input] of Object.entries(inputs)) {
        this.engine.setInput(pid, input);
      }
    }
    const dt = TICK_MS / 1000;
    this.tick += 1;
    this.engine.update(dt);
    const snap: GameStateSnapshot = this.engine.getSnapshot(this.tick, 'playing');
    this.handlers.onState?.(snap);
    if (this.engine.isFinished()) {
      this.stop();
      void this.endRound();
    }
  }

  private async endRound() {
    const placements = this.engine.getPlacements();
    for (const p of placements) {
      this.scores.set(p.id, (this.scores.get(p.id) || 0) + placementPoints(p.place));
    }
    const result: RoundResult = {
      roundIndex: this.roundIndex,
      gameId: this.gameId,
      placements: placements.map((p) => ({
        guestId: p.guestId,
        displayName: p.displayName,
        place: p.place,
        points: placementPoints(p.place),
      })),
    };
    this.roundResults.push(result);
    this.handlers.onRoundEnd?.(result);
    await sleep(2000);

    const total = this.mode === 'tournament' && this.tournament ? this.tournament.rounds : 1;
    if (this.roundIndex + 1 < total) {
      this.roundIndex += 1;
      await this.beginRound();
    } else {
      this.endMatch();
    }
  }

  private endMatch() {
    this.phase = 'results';
    const standings = this.players
      .map((p) => ({
        guestId: p.guestId,
        displayName: p.displayName,
        score: this.scores.get(p.id) || 0,
        place: 0,
      }))
      .sort((a, b) => b.score - a.score)
      .map((s, i) => ({ ...s, place: i + 1 }));

    const coinsAwarded: Record<string, number> = {};
    for (const s of standings) {
      coinsAwarded[s.guestId] = coinsForPlace(s.place, standings.length);
    }

    const summary: MatchSummary = {
      mode: this.mode,
      rounds: this.roundResults,
      finalStandings: standings,
      coinsAwarded,
    };
    this.handlers.onMatchEnd?.(summary);
    this.emitLobby();
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function offlineMatchDurationSec(gameId: GameId, mode: MatchMode): number {
  if (gameId === 'prison_escape') return PRISON_ESCAPE_DURATION_SEC;
  if (gameId === 'bumper_brawl') {
    return mode === 'quick' ? QUICK_MATCH_DURATION_SEC : BUMPER_DURATION_SEC;
  }
  if (gameId === 'hex_fall') {
    return mode === 'quick' ? QUICK_MATCH_DURATION_SEC : HEX_FALL_DURATION_SEC;
  }
  if (gameId === 'body_swap') {
    return mode === 'quick' ? QUICK_MATCH_DURATION_SEC : BODY_SWAP_DURATION_SEC;
  }
  if (gameId === 'king_of_the_hill') {
    return KOTH_DURATION_SEC;
  }
  return mode === 'quick' ? QUICK_MATCH_DURATION_SEC : 90;
}

/** Keyboard split bindings for offline play */
export function readOfflineInputs(keys: Set<string>): Record<string, PlayerInput> {
  const mk = (
    left: string[],
    right: string[],
    up: string[],
    down: string[],
    action: string[],
    action2: string[]
  ): PlayerInput => ({
    left: left.some((k) => keys.has(k)),
    right: right.some((k) => keys.has(k)),
    up: up.some((k) => keys.has(k)),
    down: down.some((k) => keys.has(k)),
    action: action.some((k) => keys.has(k)),
    action2: action2.some((k) => keys.has(k)),
  });

  return {
    p1: mk(['KeyA'], ['KeyD'], ['KeyW'], ['KeyS'], ['Space'], ['KeyF']),
    p2: mk(['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown'], ['Enter'], ['ShiftRight']),
    p3: mk(['KeyJ'], ['KeyL'], ['KeyI'], ['KeyK'], ['KeyU'], ['KeyO']),
    p4: mk(['Numpad4'], ['Numpad6'], ['Numpad8'], ['Numpad5'], ['Numpad0'], ['Numpad1']),
  };
}
