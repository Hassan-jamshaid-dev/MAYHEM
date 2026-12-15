import { Client, Room } from 'colyseus.js';
import {
  ClientMsg,
  ServerMsg,
  type GameId,
  type GameStateSnapshot,
  type JoinOptions,
  type MatchMode,
  type MatchSummary,
  type PlayerInput,
  type RoundResult,
  type TournamentConfig,
} from '@mayhem/shared';
import { COLYSEUS_URL } from '../lib/config';

export interface LobbySnapshot {
  code: string;
  players: Array<{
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
  }>;
  mode: MatchMode;
  gameId: GameId;
  tournament?: TournamentConfig;
  phase: string;
  isPublic: boolean;
  hostId: string;
}

export type NetHandlers = {
  onLobby?: (lobby: LobbySnapshot) => void;
  onCountdown?: (n: number) => void;
  onRoundStart?: (gameId: GameId, roundIndex: number) => void;
  onState?: (state: GameStateSnapshot) => void;
  onRoundEnd?: (result: RoundResult) => void;
  onMatchEnd?: (summary: MatchSummary) => void;
  onMatchStart?: (payload: unknown) => void;
  onError?: (error: string) => void;
};

let client: Client | null = null;

function getClient() {
  if (!client) client = new Client(COLYSEUS_URL);
  return client;
}

export class OnlineMatchConnection {
  room: Room | null = null;
  sessionId = '';
  private handlers: NetHandlers = {};
  private bound = false;

  async connect(options: JoinOptions, handlers: NetHandlers) {
    const c = getClient();
    this.handlers = { ...handlers };

    if (options.roomCode) {
      const rooms = await c.getAvailableRooms('lobby');
      const found = rooms.find(
        (r) => (r.metadata as { code?: string } | undefined)?.code === options.roomCode
      );
      if (!found) throw new Error('Room not found');
      this.room = await c.joinById(found.roomId, options);
    } else if (options.publicQueue) {
      this.room = await c.joinOrCreate('lobby', { ...options, publicQueue: true });
    } else if (options.create !== false) {
      this.room = await c.create('lobby', { ...options, create: true });
    } else {
      this.room = await c.joinOrCreate('lobby', options);
    }

    this.sessionId = this.room.sessionId;
    this.bindOnce();
    return this.room;
  }

  setHandlers(handlers: NetHandlers) {
    this.handlers = { ...this.handlers, ...handlers };
  }

  private bindOnce() {
    if (!this.room || this.bound) return;
    this.bound = true;
    const h = () => this.handlers;
    this.room.onMessage(ServerMsg.LOBBY_UPDATE, (msg) => h().onLobby?.(msg));
    this.room.onMessage(ServerMsg.COUNTDOWN, (msg: { n: number }) => h().onCountdown?.(msg.n));
    this.room.onMessage(ServerMsg.ROUND_START, (msg: { gameId: GameId; roundIndex: number }) =>
      h().onRoundStart?.(msg.gameId, msg.roundIndex)
    );
    this.room.onMessage(ServerMsg.STATE, (msg: GameStateSnapshot) => h().onState?.(msg));
    this.room.onMessage(ServerMsg.ROUND_END, (msg: RoundResult) => h().onRoundEnd?.(msg));
    this.room.onMessage(ServerMsg.MATCH_END, (msg: MatchSummary) => h().onMatchEnd?.(msg));
    this.room.onMessage(ServerMsg.MATCH_START, (msg) => h().onMatchStart?.(msg));
    this.room.onMessage(ServerMsg.ERROR, (msg: { error?: string }) =>
      h().onError?.(msg.error || 'Error')
    );
  }

  sendReady(ready: boolean) {
    this.room?.send(ClientMsg.SET_READY, { ready });
  }

  sendStart() {
    this.room?.send(ClientMsg.START_MATCH, {});
  }

  sendInput(input: PlayerInput) {
    this.room?.send(ClientMsg.PLAYER_INPUT, { input });
  }

  sendContinueRound() {
    this.room?.send(ClientMsg.CONTINUE_ROUND, {});
  }

  sendRematch() {
    this.room?.send(ClientMsg.REMATCH, {});
  }

  sendMode(mode: MatchMode, gameId?: GameId) {
    this.room?.send(ClientMsg.SET_MODE, { mode, gameId });
  }

  sendTournament(cfg: TournamentConfig) {
    this.room?.send(ClientMsg.SET_TOURNAMENT, cfg);
  }

  async leave() {
    await this.room?.leave();
    this.room = null;
  }
}
