import {
  BODY_SWAP_DURATION_SEC,
  BUMPER_DURATION_SEC,
  HEX_FALL_DURATION_SEC,
  KOTH_DURATION_SEC,
  PRISON_ESCAPE_DURATION_SEC,
  PLAYER_COLORS,
  QUICK_MATCH_DURATION_SEC,
  OFFLINE_TICK_MS,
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
import { getHeldKeys, retainHeldKeys } from '../hooks/heldKeys';
import { OFFLINE_SEAT_BINDS, inputFromHeld } from '../hooks/useKeyboardInput';
import { decideBotInput, type BotSeat } from './bots';

export interface OfflinePlayer {
  id: string;
  guestId: string;
  displayName: string;
  color: string;
  skin: string;
  trail: string;
  isBot?: boolean;
}

/**
 * Same-device match host mirroring server MatchController rules.
 */
export class LocalMatchHost {
  private engine = createEngine('hex_fall');
  private tick = 0;
  /** rAF handle for 60Hz offline sim (not setInterval — avoids 20Hz staircase). */
  private rafId: number | null = null;
  private tickAcc = 0;
  private lastFrameTs = 0;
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
  private fillWithBots = false;
  private botMemory = new Map<string, BotSeat['memory']>();
  /** Resolves when the player hits Continue between tournament rounds. */
  private continueResolver: (() => void) | null = null;
  private roundAdvanceAborted = false;
  lobbyCode = 'LOCAL1';

  configure(opts: {
    mode: MatchMode;
    gameId?: GameId;
    tournament?: TournamentConfig;
    /** Human seats (1–4). When fillWithBots, roster pads to 4 with AI. */
    playerCount?: number;
    hostName?: string;
    fillWithBots?: boolean;
  }) {
    const humans = Math.min(4, Math.max(1, opts.playerCount || 2));
    this.fillWithBots = !!opts.fillWithBots && humans < 4;
    this.mode = opts.mode;
    this.tournament = opts.tournament;
    this.gameId = opts.mode === 'tournament' && opts.tournament
      ? opts.tournament.games[0]
      : opts.gameId || 'hex_fall';

    const botNames = ['Bolt Bot', 'Glitch', 'Pixel', 'Nova'];
    const total = this.fillWithBots ? 4 : humans;
    this.players = Array.from({ length: total }, (_, i) => {
      const isBot = i >= humans;
      return {
        id: `p${i + 1}`,
        guestId: isBot ? `bot_${i + 1}` : `offline_${i + 1}`,
        displayName: isBot
          ? botNames[(i - humans) % botNames.length]
          : i === 0
            ? opts.hostName || 'P1'
            : `P${i + 1}`,
        color: PLAYER_COLORS[i % PLAYER_COLORS.length],
        skin: 'skin_classic',
        trail: 'trail_none',
        isBot,
      };
    });
    this.scores.clear();
    this.players.forEach((p) => this.scores.set(p.id, 0));
    this.roundIndex = 0;
    this.roundResults = [];
    this.phase = 'lobby';
    this.botMemory.clear();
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
        isBot: !!p.isBot,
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
      hostName: this.players.find((p) => !p.isBot)?.displayName,
      fillWithBots: this.fillWithBots,
    });
    this.emitLobby();
  }

  setInput(playerId: string, input: PlayerInput) {
    if (this.phase !== 'playing') return;
    this.engine.setInput(playerId, input);
  }

  /** @deprecated Host always polls getHeldKeys() each step — kept for API compat. */
  setHeldKeys(_keys: Set<string> | null) {
    // no-op: module singleton is the source of truth
  }

  getLineup(): Array<{ id: string; displayName: string; color: string; isBot: boolean }> {
    return this.players.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      color: p.color,
      isBot: !!p.isBot,
    }));
  }

  start() {
    retainHeldKeys();
    void this.beginRound();
  }

  stop() {
    if (this.rafId != null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.tickAcc = 0;
    this.lastFrameTs = 0;
  }

  /** Fixed-step offline sim driven by rAF (OFFLINE_TICK_RATE). */
  private startSimLoop() {
    this.stop();
    this.tickAcc = 0;
    this.lastFrameTs = performance.now();
    const stepDt = OFFLINE_TICK_MS / 1000;
    const frame = (now: number) => {
      this.rafId = requestAnimationFrame(frame);
      if (this.phase !== 'playing') return;
      const raw = (now - this.lastFrameTs) / 1000;
      this.lastFrameTs = now;
      // Clamp so tab-return doesn't spiral; still catch up a few steps.
      this.tickAcc += Math.min(0.08, Math.max(0, raw));
      let steps = 0;
      while (this.tickAcc >= stepDt && steps < 5) {
        this.tickAcc -= stepDt;
        this.step();
        steps += 1;
        if (this.phase !== 'playing') break;
      }
    };
    this.rafId = requestAnimationFrame(frame);
  }

  rematch() {
    this.stop();
    this.abortRoundAdvance();
    this.phase = 'lobby';
    this.roundIndex = 0;
    this.roundResults = [];
    this.scores.clear();
    this.players.forEach((p) => this.scores.set(p.id, 0));
    this.emitLobby();
  }

  /** Advance from intermission into the next tournament round (or no-op). */
  continueAfterRound() {
    if (this.phase !== 'round_results') return;
    this.resolveContinue();
  }

  getTournamentStandings(): Array<{
    guestId: string;
    displayName: string;
    color: string;
    score: number;
  }> {
    return this.players
      .map((p) => ({
        guestId: p.guestId,
        displayName: p.displayName,
        color: p.color,
        score: this.scores.get(p.id) || 0,
      }))
      .sort((a, b) => b.score - a.score);
  }

  private abortRoundAdvance() {
    this.roundAdvanceAborted = true;
    this.resolveContinue();
  }

  private resolveContinue() {
    const resolve = this.continueResolver;
    this.continueResolver = null;
    resolve?.();
  }

  private waitForContinue(): Promise<void> {
    this.roundAdvanceAborted = false;
    this.resolveContinue();
    return new Promise((resolve) => {
      this.continueResolver = resolve;
    });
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

    this.startSimLoop();
  }

  private step() {
    // Poll module held-key Set EVERY sim tick (continuous held booleans).
    // Never depend on keydown impulses or a React-bound Set that can go null.
    retainHeldKeys();
    const dt = OFFLINE_TICK_MS / 1000;
    if (this.phase === 'playing') {
      const held = getHeldKeys();
      const inputs = readOfflineInputs(held);
      for (const p of this.players) {
        if (p.isBot) continue;
        // Always setInput — empty held still clears axes so we never stick.
        this.engine.setInput(p.id, inputs[p.id] ?? createEmptyInput());
      }
      // Bots: decision module → setInput (separate from render).
      const snapPreview = this.engine.getSnapshot(this.tick, 'playing');
      for (const p of this.players) {
        if (!p.isBot) continue;
        let mem = this.botMemory.get(p.id);
        if (!mem) {
          mem = {};
          this.botMemory.set(p.id, mem);
        }
        const botInput = decideBotInput({
          gameId: this.gameId,
          state: snapPreview,
          selfId: p.id,
          memory: mem,
          dt,
          // Stable match seed — bots.ts adds seat hash (tick jitter causes vibration)
          seed: this.seed,
        });
        this.engine.setInput(p.id, botInput);
      }
    }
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
    this.phase = 'round_results';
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

    const total = this.mode === 'tournament' && this.tournament ? this.tournament.rounds : 1;
    if (this.roundIndex + 1 < total) {
      // Wait for Continue — stay on play screen, no lobby detour.
      await this.waitForContinue();
      if (this.roundAdvanceAborted || this.phase === 'lobby') return;
      this.roundIndex += 1;
      await this.beginRound();
    } else {
      await sleep(900);
      if (this.roundAdvanceAborted || this.phase === 'lobby') return;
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
  const out: Record<string, PlayerInput> = {};
  for (const [id, bind] of Object.entries(OFFLINE_SEAT_BINDS)) {
    out[id] = inputFromHeld(keys, bind);
  }
  return out;
}
