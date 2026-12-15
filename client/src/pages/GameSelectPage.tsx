import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { type GameId } from '@mayhem/shared';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import BurstAccent from '../components/ui/BurstAccent';
import ChunkyButton from '../components/ui/ChunkyButton';
import GameArt, { GAME_CARD_COLORS, GAME_DISPLAY_ORDER } from '../components/setup/GameArt';
import { useMatch } from '../state/MatchContext';

function countInQueue(queue: GameId[], id: GameId): number {
  return queue.reduce((n, g) => (g === id ? n + 1 : n), 0);
}

function removeLastOccurrence(queue: GameId[], id: GameId): GameId[] {
  const idx = queue.lastIndexOf(id);
  if (idx < 0) return queue;
  return [...queue.slice(0, idx), ...queue.slice(idx + 1)];
}

export default function GameSelectPage() {
  const navigate = useNavigate();
  const { session, setSession } = useMatch();
  const isTournament = session?.matchMode === 'tournament';

  const [quickGame, setQuickGame] = useState<GameId>(session?.gameId || 'hex_fall');
  const [rounds, setRounds] = useState<3 | 5>(session?.tournament?.rounds || 3);
  const [queue, setQueue] = useState<GameId[]>(() => {
    const games = session?.tournament?.games;
    if (games && games.length > 0) return [...games];
    return [];
  });

  const totalPicked = queue.length;
  const canStartTournament = totalPicked === rounds;

  const backTo = useMemo(() => {
    if (!session) return '/';
    const n = session.playerCount ?? 2;
    if (session.playMode === 'offline') {
      return n >= 4 ? '/players' : '/bots';
    }
    return '/mode';
  }, [session]);

  if (!session) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 items-center justify-center p-8">
          <Link to="/">
            <ChunkyButton>Go Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const setRoundsSafe = (r: 3 | 5) => {
    setRounds(r);
    setQueue((prev) => (prev.length > r ? prev.slice(0, r) : prev));
  };

  const incrementGame = (id: GameId) => {
    if (!isTournament) {
      setQuickGame(id);
      return;
    }
    setQueue((prev) => {
      if (prev.length >= rounds) return prev;
      return [...prev, id];
    });
  };

  const decrementGame = (id: GameId) => {
    if (!isTournament) return;
    setQueue((prev) => removeLastOccurrence(prev, id));
  };

  const start = () => {
    if (isTournament) {
      if (queue.length !== rounds) return;
      setSession({
        ...session,
        matchMode: 'tournament',
        gameId: undefined,
        tournament: { rounds, games: [...queue] },
      });
    } else {
      setSession({
        ...session,
        matchMode: 'quick',
        gameId: quickGame,
        tournament: undefined,
      });
    }
    navigate('/lobby');
  };

  return (
    <ScreenShell confetti={12} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6">
        <BackButton to={backTo} />

        <div className="mb-4 mt-1 flex w-full max-w-3xl animate-panel-in flex-col items-center gap-1 px-10 sm:mb-5 sm:flex-row sm:items-end sm:justify-between sm:px-14">
          <SetupLogo className="sm:scale-90" />
          <div className="text-center sm:text-right">
            <h2 className="font-display text-[1.45rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
              Choose Game{isTournament ? '(s)' : ''}
            </h2>
            <p className="mt-1 text-sm font-bold text-white/90 text-outline sm:text-base">
              {isTournament
                ? 'Tap a game to add it to the queue. Same game can be picked more than once.'
                : 'Pick one game for your quick match.'}
            </p>
          </div>
        </div>

        {isTournament && (
          <div className="mb-3 flex animate-panel-in flex-wrap items-center justify-center gap-2">
            <span
              className={`rounded-xl border-[3px] border-black px-3 py-1.5 font-display text-sm font-bold uppercase shadow-chunky-sm ${
                canStartTournament
                  ? 'bg-mayhem-green text-white text-outline'
                  : 'bg-white text-mayhem-navy'
              }`}
            >
              {totalPicked} / {rounds} picks
            </span>
            {queue.length > 0 && (
              <span className="max-w-[min(100%,420px)] truncate rounded-xl border-[3px] border-black bg-[#2A1850] px-3 py-1.5 font-display text-xs font-bold uppercase text-white/90 text-outline shadow-chunky-sm">
                Queue:{' '}
                {queue
                  .map((g) => GAME_CARD_COLORS[g]?.title || g)
                  .join(' → ')}
              </span>
            )}
          </div>
        )}

        <div className="flex w-full max-w-3xl flex-col gap-3.5">
          {GAME_DISPLAY_ORDER.map((id, i) => {
            const count = isTournament ? countInQueue(queue, id) : quickGame === id ? 1 : 0;
            const selected = count > 0;
            const colors = GAME_CARD_COLORS[id];
            const atCap = isTournament && totalPicked >= rounds;
            return (
              <div
                key={id}
                style={{ animationDelay: `${0.04 + i * 0.07}s` }}
                className={`group relative animate-btn-pop flex min-h-[100px] items-stretch overflow-visible rounded-[24px] sm:min-h-[112px] ${
                  isTournament && atCap && count === 0 ? 'opacity-70' : ''
                }`}
              >
                <span
                  className="pointer-events-none absolute inset-x-0 bottom-0 top-2 rounded-[24px] border-[4px] border-black"
                  style={{ background: colors.bgDeep }}
                  aria-hidden
                />

                <button
                  type="button"
                  onClick={() => incrementGame(id)}
                  onContextMenu={(e) => {
                    if (!isTournament) return;
                    e.preventDefault();
                    decrementGame(id);
                  }}
                  className="relative z-10 flex min-h-[100px] w-full items-stretch overflow-hidden rounded-[24px] border-[4px] border-black shadow-[0_7px_0_0_rgba(0,0,0,0.28)] transition duration-200 group-active:translate-y-1 group-active:shadow-[0_2px_0_0_rgba(0,0,0,0.28)] sm:min-h-[112px] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-1 [@media(hover:hover)_and_(pointer:fine)]:group-hover:brightness-105"
                  style={{
                    background: `linear-gradient(180deg, ${colors.bg} 0%, ${colors.bgDeep} 100%)`,
                  }}
                  aria-label={
                    isTournament
                      ? `${colors.title}, ${count} picks. Click to add, right-click or minus to remove.`
                      : colors.title
                  }
                >
                  <span className="pointer-events-none absolute inset-x-2.5 top-2.5 h-[48%] rounded-[16px] bg-gradient-to-b from-white/35 to-transparent" />
                  <span className="pointer-events-none absolute inset-[5px] rounded-[18px] border border-white/20" />

                  {isTournament ? (
                    <span
                      className={`absolute right-3 top-3 z-20 flex h-9 min-w-9 items-center justify-center rounded-[10px] border-[3px] border-black px-2 font-display text-lg font-bold shadow-[0_3px_0_0_rgba(0,0,0,0.28)] transition ${
                        selected
                          ? 'bg-[#FF8C00] text-white scale-100'
                          : 'scale-95 bg-white/35 text-white/80'
                      }`}
                    >
                      {count > 0 ? count : '+'}
                    </span>
                  ) : (
                    <span
                      className={`absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-[10px] border-[3px] border-black shadow-[0_3px_0_0_rgba(0,0,0,0.28)] transition ${
                        selected ? 'bg-[#FF8C00] scale-100' : 'scale-95 bg-white/35'
                      }`}
                    >
                      {selected && (
                        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                          <path
                            d="M3.5 9.5 L7 13 L14.5 5"
                            stroke="#fff"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                          />
                        </svg>
                      )}
                    </span>
                  )}

                  <div className="relative z-10 flex w-[46%] max-w-[240px] items-center justify-center border-r-[3px] border-black/15 bg-black/10 p-2 sm:w-[40%]">
                    <div className="h-[84px] w-full sm:h-[92px]">
                      <GameArt gameId={id} />
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-1 flex-col justify-center px-4 py-3 pr-14 text-left">
                    <div className="font-display text-[1.55rem] font-bold uppercase leading-none tracking-wide text-white text-outline sm:text-[1.85rem]">
                      {colors.title}
                    </div>
                    <div className="mt-2 h-1.5 w-16 rounded-full bg-white/35" />
                    {isTournament && count > 0 && (
                      <div className="mt-2 font-display text-xs font-bold uppercase text-white/85 text-outline">
                        ×{count} in queue
                      </div>
                    )}
                  </div>
                </button>

                {isTournament && count > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      decrementGame(id);
                    }}
                    className="absolute right-[3.35rem] top-3 z-30 flex h-9 w-9 items-center justify-center rounded-[10px] border-[3px] border-black bg-white font-display text-xl font-bold leading-none text-mayhem-navy shadow-[0_3px_0_0_rgba(0,0,0,0.28)] transition hover:bg-[#FFE86A] active:translate-y-0.5 sm:right-[3.5rem]"
                    aria-label={`Remove one ${colors.title}`}
                  >
                    −
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {isTournament && (
          <div className="mt-6 flex animate-panel-in items-center rounded-full border-[3.5px] border-black bg-[#2A1850] p-1.5 shadow-[0_5px_0_0_rgba(0,0,0,0.3)]">
            {([3, 5] as const).map((r) => {
              const on = rounds === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoundsSafe(r)}
                  className={`flex items-center gap-2 rounded-full px-5 py-2.5 font-display text-base font-bold uppercase transition duration-150 sm:px-7 sm:text-lg ${
                    on
                      ? 'bg-gradient-to-b from-[#FFE86A] to-[#FFD200] text-mayhem-navy shadow-[0_3px_0_0_rgba(0,0,0,0.25)]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-md border-[2.5px] border-black ${
                      on ? 'bg-[#FF8C00]' : 'bg-[#1a1035]'
                    }`}
                  >
                    {on && (
                      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                        <path
                          d="M2.5 7.5 L5.5 10.5 L11.5 3.5"
                          stroke="#fff"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                        />
                      </svg>
                    )}
                  </span>
                  {r} Games
                </button>
              );
            })}
          </div>
        )}

        {isTournament && (
          <p className="mt-3 text-center text-xs font-bold text-white/80 text-outline sm:text-sm">
            Tap to add · − to remove · need exactly {rounds}
          </p>
        )}

        <div className="mt-7 flex w-full max-w-lg items-center justify-center gap-2 sm:gap-3">
          <BurstAccent side="left" />
          <ChunkyButton
            variant="yellow"
            size="xl"
            className="min-w-[240px] flex-1 animate-btn-pop sm:flex-none"
            style={{ animationDelay: '0.35s' }}
            onClick={start}
            disabled={isTournament && !canStartTournament}
          >
            {isTournament ? 'Start Tournament' : 'Start Match'}
          </ChunkyButton>
          <BurstAccent side="right" />
        </div>
      </div>
    </ScreenShell>
  );
}
