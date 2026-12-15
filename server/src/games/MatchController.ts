import {
  BUMPER_DURATION_SEC,
  PRISON_ESCAPE_DURATION_SEC,
  HEX_FALL_DURATION_SEC,
  BODY_SWAP_DURATION_SEC,
  KOTH_DURATION_SEC,
  QUICK_MATCH_DURATION_SEC,
  TICK_MS,
  coinsForPlace,
  createEngine,
  createEmptyInput,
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
import { awardCoins, recordMatch } from '../db/players';
import { randomUUID } from 'crypto';

export interface MatchPlayerInfo {
  id: string;
  guestId: string;
  displayName: string;
  color: string;
  skin: string;
  trail: string;
}

type Listener = {
  onState?: (state: GameStateSnapshot) => void;
  onCountdown?: (n: number) => void;
  onRoundStart?: (gameId: GameId, roundIndex: number) => void;
  onRoundEnd?: (result: RoundResult) => void;
  onMatchEnd?: (summary: MatchSummary) => void;
};

export class MatchController {
  private engine = createEngine('hex_fall');
  private tick = 0;
  private interval: ReturnType<typeof setInterval> | null = null;
  private mode: MatchMode = 'quick';
  private gameId: GameId = 'hex_fall';
  private tournament?: TournamentConfig;
  private roundIndex = 0;
  private roundResults: RoundResult[] = [];
  private scores = new Map<string, number>();
  private players: MatchPlayerInfo[] = [];
  private phase: 'countdown' | 'playing' | 'round_results' | 'match_results' = 'countdown';
  private listeners: Listener = {};
  private seed = Date.now() % 1_000_000;
  private continueResolver: (() => void) | null = null;
  private roundAdvanceAborted = false;

  configure(opts: {
    mode: MatchMode;
    gameId?: GameId;
    tournament?: TournamentConfig;
    players: MatchPlayerInfo[];
    seed?: number;
  }) {
    this.mode = opts.mode;
    this.tournament = opts.tournament;
    this.players = opts.players;
    this.seed = opts.seed ?? (Date.now() % 1_000_000);
    this.roundIndex = 0;
    this.roundResults = [];
    this.scores.clear();
    for (const p of opts.players) this.scores.set(p.id, 0);

    if (opts.mode === 'tournament' && opts.tournament) {
      this.gameId = opts.tournament.games[0];
    } else {
      this.gameId = opts.gameId || 'hex_fall';
    }
  }

  setListeners(l: Listener) {
    this.listeners = l;
  }

  setInput(playerId: string, input: PlayerInput) {
    if (this.phase !== 'playing') return;
    this.engine.setInput(playerId, input);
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

  /** Tear down mid-match (rematch / leave) without starting the next round. */
  cancel() {
    this.stop();
    this.abortRoundAdvance();
  }

  /** Host Continue between tournament rounds — stays in-match, no lobby. */
  continueAfterRound() {
    if (this.phase !== 'round_results') return;
    this.resolveContinue();
  }

  getStandingsSnapshot(): Array<{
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
      id: p.id,
      guestId: p.guestId,
      displayName: p.displayName,
      color: p.color,
      skin: p.skin,
      trail: p.trail,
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

    const duration = matchDurationSec(this.gameId, this.mode);

    this.engine.init(simPlayers, this.seed + this.roundIndex * 17, duration);
    this.listeners.onRoundStart?.(this.gameId, this.roundIndex);
    // Arena visible during countdown (frozen positions — no ticks yet).
    this.listeners.onState?.(this.engine.getSnapshot(0, 'countdown'));

    for (let n = 3; n >= 1; n--) {
      this.listeners.onCountdown?.(n);
      await sleep(700);
    }
    this.listeners.onCountdown?.(0);
    this.phase = 'playing';

    this.interval = setInterval(() => this.step(), TICK_MS);
  }

  private step() {
    const dt = TICK_MS / 1000;
    this.tick += 1;
    this.engine.update(dt);
    const snap = this.engine.getSnapshot(this.tick, 'playing');
    this.listeners.onState?.(snap);

    if (this.engine.isFinished()) {
      this.stop();
      void this.endRound();
    }
  }

  private async endRound() {
    this.phase = 'round_results';
    const placements = this.engine.getPlacements();
    for (const p of placements) {
      const pts = placementPoints(p.place);
      this.scores.set(p.id, (this.scores.get(p.id) || 0) + pts);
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
    this.listeners.onRoundEnd?.(result);

    const totalRounds =
      this.mode === 'tournament' && this.tournament ? this.tournament.rounds : 1;

    if (this.roundIndex + 1 < totalRounds) {
      await this.waitForContinue();
      if (this.roundAdvanceAborted) return;
      this.roundIndex += 1;
      await this.beginRound();
    } else {
      await sleep(900);
      if (this.roundAdvanceAborted) return;
      await this.endMatch();
    }
  }

  private async endMatch() {
    this.phase = 'match_results';
    const standings = this.players
      .map((p) => ({
        guestId: p.guestId,
        displayName: p.displayName,
        score: this.scores.get(p.id) || 0,
        place: 0,
        id: p.id,
      }))
      .sort((a, b) => b.score - a.score)
      .map((s, i) => ({ ...s, place: i + 1 }));

    const coinsAwarded: Record<string, number> = {};
    for (const s of standings) {
      const coins = coinsForPlace(s.place, standings.length);
      coinsAwarded[s.guestId] = coins;
      try {
        await awardCoins(s.guestId, coins, s.place === 1);
      } catch {
        // ignore award errors (offline memory ok)
      }
    }

    const summary: MatchSummary = {
      mode: this.mode,
      rounds: this.roundResults,
      finalStandings: standings.map(({ guestId, displayName, score, place }) => ({
        guestId,
        displayName,
        score,
        place,
      })),
      coinsAwarded,
    };

    try {
      await recordMatch({
        id: randomUUID(),
        mode: this.mode,
        gameIds: this.roundResults.map((r) => r.gameId),
        playerIds: this.players.map((p) => p.guestId),
        standings: summary.finalStandings,
      });
    } catch {
      /* optional */
    }

    this.listeners.onMatchEnd?.(summary);
  }
}

function matchDurationSec(gameId: GameId, mode: MatchMode): number {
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

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
