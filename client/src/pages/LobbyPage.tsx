import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_META, MIN_PLAYERS } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import { useGuest } from '../state/GuestContext';
import { useMatch } from '../state/MatchContext';
import { OnlineMatchConnection, type LobbySnapshot } from '../net/colyseus';
import { LocalMatchHost } from '../offline/LocalMatchHost';
import { getCosmeticById } from '@mayhem/shared';

/** Module-level hosts so PlayPage can reuse the same connection */
export const matchBridge = {
  online: null as OnlineMatchConnection | null,
  offline: null as LocalMatchHost | null,
  sessionId: '' as string,
};

export default function LobbyPage() {
  const navigate = useNavigate();
  const { profile } = useGuest();
  const { session, patchSession } = useMatch();
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(true);
  const [playerCount, setPlayerCount] = useState(2);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!session || !profile) return;
    let cancelled = false;

    const onPlaying = () => {
      if (!startedRef.current) {
        startedRef.current = true;
        navigate('/play');
      }
    };

    async function connect() {
      setConnecting(true);
      setError('');
      try {
        if (session!.playMode === 'offline') {
          const host = new LocalMatchHost();
          host.configure({
            mode: session!.matchMode,
            gameId: session!.gameId,
            tournament: session!.tournament,
            playerCount,
            hostName: profile!.displayName,
          });
          host.setHandlers({
            onLobby: (l) => {
              if (!cancelled) setLobby(l);
              if (l.phase === 'playing' || l.phase === 'results') onPlaying();
            },
            onMatchStart: () => onPlaying(),
            onRoundStart: () => onPlaying(),
            onMatchEnd: (summary) => {
              patchSession({ summary });
            },
          });
          matchBridge.offline = host;
          matchBridge.online = null;
          matchBridge.sessionId = 'p1';
          if (!cancelled) setConnecting(false);
        } else {
          const colorPreview =
            getCosmeticById(profile!.equippedColor)?.preview || '#0095FF';
          const conn = new OnlineMatchConnection();
          await conn.connect(
            {
              guestId: profile!.id,
              displayName: profile!.displayName,
              color: profile!.equippedColor,
              skin: profile!.equippedSkin,
              trail: profile!.equippedTrail,
              create: session!.isHost && !session!.roomCode && !session!.publicQueue,
              roomCode: session!.roomCode,
              publicQueue: session!.publicQueue,
              config: {
                mode: session!.matchMode,
                gameId: session!.gameId,
                tournament: session!.tournament,
              },
            },
            {
              onLobby: (l) => {
                if (!cancelled) {
                  setLobby(l);
                  patchSession({ roomCode: l.code });
                  if (l.phase === 'playing' || l.phase === 'results') onPlaying();
                }
              },
              onMatchStart: () => onPlaying(),
              onRoundStart: () => onPlaying(),
              onMatchEnd: (summary) => patchSession({ summary }),
              onError: (e) => setError(e),
            }
          );
          // Sync mode/config as host
          if (session!.isHost || !session!.roomCode) {
            if (session!.matchMode === 'tournament' && session!.tournament) {
              conn.sendTournament(session!.tournament);
            } else {
              conn.sendMode(session!.matchMode, session!.gameId);
            }
          }
          matchBridge.online = conn;
          matchBridge.offline = null;
          matchBridge.sessionId = conn.sessionId;
          // store color hex on join was cosmetic id — server maps it
          void colorPreview;
          if (!cancelled) setConnecting(false);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to connect');
          setConnecting(false);
        }
      }
    }

    void connect();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.playMode, profile?.id]);

  useEffect(() => {
    if (session?.playMode === 'offline' && matchBridge.offline) {
      matchBridge.offline.setPlayerCount(playerCount);
    }
  }, [playerCount, session?.playMode]);

  if (!session) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 items-center justify-center">
          <Link to="/">
            <ChunkyButton>Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell confetti={16}>
      <div className="flex flex-1 flex-col items-center px-4 py-8">
        <div className="panel-arcade relative w-full max-w-xl p-6 sm:p-8">
          <h2 className="mb-1 font-display text-3xl font-bold text-mayhem-navy">Lobby</h2>
          <p className="mb-4 text-sm font-bold text-mayhem-navy/70">
            {session.matchMode === 'tournament' ? 'Tournament' : 'Quick Match'}
            {lobby?.gameId ? ` — ${GAME_META[lobby.gameId].name}` : ''}
          </p>

          {lobby && (
            <div className="mb-4 flex items-center justify-between rounded-xl border-[3px] border-black bg-mayhem-navy px-4 py-3 text-white shadow-chunky-sm">
              <span className="font-display text-sm font-bold uppercase opacity-80">Room Code</span>
              <span className="font-display text-2xl font-bold tracking-[0.3em]">{lobby.code}</span>
            </div>
          )}

          {connecting && <p className="mb-3 font-bold text-mayhem-navy">Connecting…</p>}
          {error && <p className="mb-3 font-bold text-mayhem-red">{error}</p>}

          <ul className="mb-4 space-y-2">
            {(lobby?.players || []).map((p) => (
              <li
                key={p.sessionId}
                className="flex items-center justify-between rounded-xl border-[3px] border-black bg-white px-4 py-2 shadow-chunky-sm transition hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-9 w-9 rounded-full border-[3px] border-black shadow-sm"
                    style={{ background: p.color }}
                  />
                  <span className="font-display font-bold text-mayhem-navy">
                    {p.displayName}
                    {p.isHost ? ' ★' : ''}
                  </span>
                </div>
                <span
                  className={`rounded-lg px-2 py-0.5 text-sm font-bold ${
                    p.ready
                      ? 'bg-mayhem-green/20 text-mayhem-green'
                      : 'text-mayhem-navy/50'
                  }`}
                >
                  {p.ready ? 'Ready' : '…'}
                </span>
              </li>
            ))}
          </ul>

          {session.playMode === 'offline' && (
            <div className="mb-4 flex items-center gap-2">
              <span className="font-bold text-mayhem-navy">Players:</span>
              {[2, 3, 4].map((n) => (
                <ChunkyButton
                  key={n}
                  size="sm"
                  variant={playerCount === n ? 'purple' : 'white'}
                  onClick={() => setPlayerCount(n)}
                >
                  {n}
                </ChunkyButton>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {session.playMode === 'online' && (
              <ChunkyButton
                variant="blue"
                onClick={() => matchBridge.online?.sendReady(true)}
              >
                Ready
              </ChunkyButton>
            )}
            <ChunkyButton
              variant="green"
              size="lg"
              disabled={
                connecting ||
                !lobby ||
                (lobby.players.length < MIN_PLAYERS && session.playMode === 'online')
              }
              onClick={() => {
                if (session.playMode === 'offline') {
                  matchBridge.offline?.start();
                  navigate('/play');
                } else {
                  matchBridge.online?.sendStart();
                }
              }}
            >
              Start Match
            </ChunkyButton>
            <Link to="/mode">
              <ChunkyButton variant="white">← Back</ChunkyButton>
            </Link>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
