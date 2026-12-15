import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_META } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import BurstAccent from '../components/ui/BurstAccent';
import Stickman from '../components/ui/Stickman';
import { useGuest } from '../state/GuestContext';
import { useMatch } from '../state/MatchContext';
import { OnlineMatchConnection, type LobbySnapshot } from '../net/colyseus';
import { LocalMatchHost } from '../offline/LocalMatchHost';
import { getCosmeticById } from '@mayhem/shared';
import { getHeldKeys, retainHeldKeys } from '../hooks/heldKeys';
import { Sfx } from '../game/sfx';

/** Module-level hosts so PlayPage can reuse the same connection */
export const matchBridge = {
  online: null as OnlineMatchConnection | null,
  offline: null as LocalMatchHost | null,
  sessionId: '' as string,
};

if (typeof window !== 'undefined') {
  const w = window as unknown as {
    __mayhemBridge?: typeof matchBridge;
    __mayhemHeld?: typeof getHeldKeys;
  };
  w.__mayhemBridge = matchBridge;
  w.__mayhemHeld = getHeldKeys;
}

const KEY_HINTS = [
  'WASD · Space · Touch',
  'Arrows · Enter',
  'IJKL · U',
  'Numpad · 0',
];

export default function LobbyPage() {
  const navigate = useNavigate();
  const { profile } = useGuest();
  const { session, patchSession } = useMatch();
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(true);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!session) return;
    if (session.playMode === 'online') {
      navigate('/offline', { replace: true });
      return;
    }
    if (!profile) {
      setConnecting(false);
      return;
    }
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
          retainHeldKeys();
          const host = new LocalMatchHost();
          host.configure({
            mode: session!.matchMode,
            gameId: session!.gameId,
            tournament: session!.tournament,
            playerCount: session!.playerCount ?? 2,
            hostName: profile!.displayName,
            fillWithBots: !!session!.fillWithBots,
          });
          host.setHandlers({
            onLobby: (l) => {
              // Always accept latest lobby — Strict Mode cancel can race the first emit
              setLobby(l);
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
          // Re-emit after bridge assignment so React state cannot miss the lineup
          host.emitLobby();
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
    // Reconfigure when lineup / game selection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.playMode,
    session?.playerCount,
    session?.fillWithBots,
    session?.gameId,
    session?.matchMode,
    session?.tournament?.rounds,
    session?.tournament?.games?.join(','),
    profile?.id,
  ]);

  if (!session) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <Link to="/">
            <ChunkyButton>Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  if (!profile) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <p className="font-display text-xl font-bold text-white text-outline">
            Sign in as guest first
          </p>
          <Link to="/">
            <ChunkyButton>Go Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const gameName = lobby?.gameId
    ? GAME_META[lobby.gameId]?.name
    : session.gameId
      ? GAME_META[session.gameId]?.name
      : 'MAYHEM';
  const humanCount = lobby?.players.filter((p) => !p.isBot).length ?? session.playerCount ?? 1;
  let humanIdx = 0;

  return (
    <ScreenShell confetti={16} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-8">
        <BackButton to="/games" />

        <div className="mb-2 mt-1 flex animate-panel-in flex-col items-center px-10">
          <SetupLogo />
          <h2 className="mt-4 font-display text-[1.45rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
            Ready?
          </h2>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-xl border-[3px] border-black bg-mayhem-blue px-3 py-1 font-display text-sm font-bold uppercase text-white text-outline shadow-chunky-sm">
              {session.matchMode === 'tournament' ? 'Tournament' : 'Quick Match'}
            </span>
            <span className="rounded-xl border-[3px] border-black bg-mayhem-yellow px-3 py-1 font-display text-sm font-bold uppercase text-mayhem-navy shadow-chunky-sm">
              {gameName}
            </span>
            {session.matchMode === 'tournament' && session.tournament && (
              <span className="rounded-xl border-[3px] border-black bg-mayhem-purple px-3 py-1 font-display text-sm font-bold uppercase text-white text-outline shadow-chunky-sm">
                {session.tournament.rounds} Games
              </span>
            )}
          </div>
        </div>

        {error && (
          <p className="mb-3 font-display text-base font-bold text-mayhem-red text-outline">
            {error}
          </p>
        )}

        {lobby && (
          <div className="mt-4 grid w-full max-w-[820px] grid-cols-1 gap-3 sm:grid-cols-2">
            {lobby.players.map((p, i) => {
              const isHuman = !p.isBot;
              const seatHint = isHuman ? KEY_HINTS[humanIdx++] ?? KEY_HINTS[0] : 'AI rival';
              return (
                <div
                  key={p.sessionId}
                  style={{ animationDelay: `${0.04 + i * 0.06}s` }}
                  className="animate-btn-pop relative overflow-hidden rounded-[24px] border-[4px] border-black shadow-[0_7px_0_0_rgba(0,0,0,0.3)]"
                >
                  <div
                    className="absolute inset-0 opacity-90"
                    style={{
                      background: `linear-gradient(160deg, ${p.color} 0%, #162A6B 120%)`,
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-3 top-2 h-[40%] rounded-[16px] bg-gradient-to-b from-white/35 to-transparent" />
                  <div className="relative z-10 flex items-center gap-3 px-4 py-3">
                    <Stickman
                      color={p.color}
                      pose={p.isBot ? 'squat' : p.isHost ? 'cheer' : 'idle'}
                      size={64}
                      showCrown={p.isHost}
                      delay={`${i * 0.08}s`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-xl font-bold text-white text-outline">
                        {p.displayName}
                        {p.isHost ? ' ★' : ''}
                      </div>
                      <div className="mt-1 font-bold text-white/85 text-outline text-xs sm:text-sm">
                        {seatHint}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg border-[3px] border-black px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wide text-white text-outline shadow-[0_3px_0_0_rgba(0,0,0,0.3)] ${
                        p.isBot ? 'bg-mayhem-purple' : 'bg-mayhem-green'
                      }`}
                    >
                      {p.isBot ? 'Bot' : 'Human'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-4 font-display text-sm font-bold text-white/80 text-outline">
          {humanCount} human{humanCount === 1 ? '' : 's'}
          {lobby && lobby.players.some((p) => p.isBot)
            ? ` · ${lobby.players.filter((p) => p.isBot).length} bot${
                lobby.players.filter((p) => p.isBot).length === 1 ? '' : 's'
              }`
            : ''}
        </p>

        <div className="mt-6 flex items-center gap-2 sm:gap-3">
          <BurstAccent side="left" />
          <ChunkyButton
            variant="yellow"
            size="xl"
            disabled={
              session.playMode === 'offline'
                ? !lobby && !matchBridge.offline
                : connecting || !lobby
            }
            onClick={() => {
              Sfx.click();
              if (session.playMode === 'offline') {
                matchBridge.offline?.start();
                navigate('/play');
              }
            }}
          >
            Start Match
          </ChunkyButton>
          <BurstAccent side="right" />
        </div>
      </div>
    </ScreenShell>
  );
}
