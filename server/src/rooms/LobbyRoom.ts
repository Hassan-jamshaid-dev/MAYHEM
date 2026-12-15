import { Room, Client } from 'colyseus';
import {
  ClientMsg,
  GAME_IDS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  ROOM_CODE_CHARS,
  ROOM_CODE_LENGTH,
  ServerMsg,
  validateDisplayName,
  validateTournament,
  type GameId,
  type JoinOptions,
  type LobbyPlayer,
  type MatchMode,
  type TournamentConfig,
} from '@mayhem/shared';
import { MatchController } from '../games/MatchController';
import { getCosmeticById } from '@mayhem/shared';

interface LobbyState {
  code: string;
  hostId: string;
  players: LobbyPlayer[];
  mode: MatchMode;
  gameId: GameId;
  tournament?: TournamentConfig;
  isPublic: boolean;
  phase: 'lobby' | 'playing' | 'results';
}

function randomCode(): string {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    s += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return s;
}

export class LobbyRoom extends Room {
  maxClients = MAX_PLAYERS;
  private lobby!: LobbyState;
  private match: MatchController | null = null;

  onCreate(options: JoinOptions) {
    this.lobby = {
      code: randomCode(),
      hostId: '',
      players: [],
      mode: options.config?.mode || 'quick',
      gameId: options.config?.gameId || 'hex_fall',
      tournament: options.config?.tournament,
      isPublic: !!options.publicQueue,
      phase: 'lobby',
    };
    this.setMetadata({
      code: this.lobby.code,
      isPublic: this.lobby.isPublic,
      playerCount: 0,
      mode: this.lobby.mode,
    });

    // Keep rooms listed so clients can resolve 6-char codes via getAvailableRooms
    this.setPrivate(false);

    this.onMessage(ClientMsg.SET_READY, (client, message: { ready?: boolean }) => {
      const p = this.lobby.players.find((x) => x.sessionId === client.sessionId);
      if (!p || this.lobby.phase !== 'lobby') return;
      p.ready = !!message?.ready;
      this.broadcastLobby();
    });

    this.onMessage(ClientMsg.UPDATE_NAME, (client, message: { displayName?: string }) => {
      const name = validateDisplayName(String(message?.displayName || ''));
      if (!name) {
        client.send(ServerMsg.ERROR, { error: 'Invalid name' });
        return;
      }
      const p = this.lobby.players.find((x) => x.sessionId === client.sessionId);
      if (p) {
        p.displayName = name;
        this.broadcastLobby();
      }
    });

    this.onMessage(ClientMsg.SET_MODE, (client, message: { mode?: MatchMode; gameId?: GameId }) => {
      if (!this.isHost(client) || this.lobby.phase !== 'lobby') return;
      if (message?.mode === 'quick' || message?.mode === 'tournament') {
        this.lobby.mode = message.mode;
      }
      if (message?.gameId && GAME_IDS.includes(message.gameId)) {
        this.lobby.gameId = message.gameId;
      }
      this.broadcastLobby();
    });

    this.onMessage(ClientMsg.SET_TOURNAMENT, (client, message: TournamentConfig) => {
      if (!this.isHost(client) || this.lobby.phase !== 'lobby') return;
      const valid = validateTournament(message);
      if (!valid) {
        client.send(ServerMsg.ERROR, { error: 'Invalid tournament config' });
        return;
      }
      this.lobby.mode = 'tournament';
      this.lobby.tournament = valid;
      this.broadcastLobby();
    });

    this.onMessage(ClientMsg.PICK_GAME, (client, message: { gameId?: GameId }) => {
      if (!this.isHost(client) || this.lobby.phase !== 'lobby') return;
      if (message?.gameId && GAME_IDS.includes(message.gameId)) {
        this.lobby.gameId = message.gameId;
        this.broadcastLobby();
      }
    });

    this.onMessage(ClientMsg.START_MATCH, (client) => {
      if (!this.isHost(client) || this.lobby.phase !== 'lobby') return;
      if (this.lobby.players.length < MIN_PLAYERS) {
        client.send(ServerMsg.ERROR, { error: `Need at least ${MIN_PLAYERS} players` });
        return;
      }
      // optional: require all ready
      this.startMatch();
    });

    this.onMessage(ClientMsg.PLAYER_INPUT, (client, message: { input?: Record<string, boolean> }) => {
      if (!this.match || this.lobby.phase !== 'playing') return;
      const input = message?.input;
      if (!input || typeof input !== 'object') return;
      this.match.setInput(client.sessionId, {
        left: !!input.left,
        right: !!input.right,
        up: !!input.up,
        down: !!input.down,
        action: !!input.action,
        action2: !!input.action2,
      });
    });

    this.onMessage(ClientMsg.CONTINUE_ROUND, (client) => {
      if (!this.isHost(client)) return;
      this.match?.continueAfterRound();
    });

    this.onMessage(ClientMsg.REMATCH, (client) => {
      if (!this.isHost(client)) return;
      this.lobby.phase = 'lobby';
      this.lobby.players.forEach((p) => {
        p.ready = false;
        p.score = 0;
      });
      this.match?.cancel();
      this.match = null;
      this.broadcastLobby();
    });
  }

  onJoin(client: Client, options: JoinOptions) {
    if (this.lobby.phase !== 'lobby') {
      throw new Error('Match already started');
    }
    if (this.lobby.players.length >= MAX_PLAYERS) {
      throw new Error('Room full');
    }

    const name = validateDisplayName(options.displayName || 'Player') || 'Player';
    const colorId = options.color || 'color_blue';
    const color = getCosmeticById(colorId)?.preview || PLAYER_COLORS[this.lobby.players.length % PLAYER_COLORS.length];

    const player: LobbyPlayer = {
      sessionId: client.sessionId,
      guestId: options.guestId || client.sessionId,
      displayName: name,
      color,
      skin: options.skin || 'skin_classic',
      trail: options.trail || 'trail_none',
      ready: false,
      isHost: this.lobby.players.length === 0,
      score: 0,
    };

    if (player.isHost) this.lobby.hostId = client.sessionId;

    // Apply create options from host
    if (player.isHost) {
      if (options.config?.mode) this.lobby.mode = options.config.mode;
      if (options.config?.gameId) this.lobby.gameId = options.config.gameId;
      if (options.config?.tournament) {
        const t = validateTournament(options.config.tournament);
        if (t) this.lobby.tournament = t;
      }
      if (options.publicQueue) {
        this.lobby.isPublic = true;
      }
    }

    this.lobby.players.push(player);
    this.setMetadata({
      code: this.lobby.code,
      isPublic: this.lobby.isPublic,
      playerCount: this.lobby.players.length,
      mode: this.lobby.mode,
    });
    this.broadcastLobby();

    // Auto-start public quick match when enough players
    if (this.lobby.isPublic && this.lobby.players.length >= MIN_PLAYERS && this.lobby.mode === 'quick') {
      const allJoined = this.lobby.players.length >= MIN_PLAYERS;
      if (allJoined) {
        setTimeout(() => {
          if (this.lobby.phase === 'lobby' && this.lobby.players.length >= MIN_PLAYERS) {
            this.startMatch();
          }
        }, 1500);
      }
    }
  }

  onLeave(client: Client) {
    this.lobby.players = this.lobby.players.filter((p) => p.sessionId !== client.sessionId);
    if (this.lobby.hostId === client.sessionId && this.lobby.players[0]) {
      this.lobby.hostId = this.lobby.players[0].sessionId;
      this.lobby.players[0].isHost = true;
    }
    this.setMetadata({
      code: this.lobby.code,
      isPublic: this.lobby.isPublic,
      playerCount: this.lobby.players.length,
      mode: this.lobby.mode,
    });
    this.broadcastLobby();
    if (this.lobby.players.length === 0) {
      this.match?.cancel();
      this.disconnect();
    }
  }

  private isHost(client: Client) {
    return client.sessionId === this.lobby.hostId;
  }

  private broadcastLobby() {
    this.broadcast(ServerMsg.LOBBY_UPDATE, {
      code: this.lobby.code,
      players: this.lobby.players,
      mode: this.lobby.mode,
      gameId: this.lobby.gameId,
      tournament: this.lobby.tournament,
      phase: this.lobby.phase,
      isPublic: this.lobby.isPublic,
      hostId: this.lobby.hostId,
    });
  }

  private startMatch() {
    this.lobby.phase = 'playing';
    this.broadcastLobby();

    this.match = new MatchController();
    this.match.configure({
      mode: this.lobby.mode,
      gameId: this.lobby.gameId,
      tournament: this.lobby.tournament,
      players: this.lobby.players.map((p) => ({
        id: p.sessionId,
        guestId: p.guestId,
        displayName: p.displayName,
        color: p.color,
        skin: p.skin,
        trail: p.trail,
      })),
    });

    this.match.setListeners({
      onCountdown: (n) => this.broadcast(ServerMsg.COUNTDOWN, { n }),
      onRoundStart: (gameId, roundIndex) =>
        this.broadcast(ServerMsg.ROUND_START, { gameId, roundIndex }),
      onState: (state) => this.broadcast(ServerMsg.STATE, state),
      onRoundEnd: (result) => this.broadcast(ServerMsg.ROUND_END, result),
      onMatchEnd: (summary) => {
        this.lobby.phase = 'results';
        this.broadcast(ServerMsg.MATCH_END, summary);
        this.broadcastLobby();
      },
    });

    this.broadcast(ServerMsg.MATCH_START, {
      mode: this.lobby.mode,
      gameId: this.lobby.gameId,
      tournament: this.lobby.tournament,
    });

    this.match.start();
  }
}
