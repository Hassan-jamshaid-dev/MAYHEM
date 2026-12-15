import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import Stickman from '../components/ui/Stickman';
import { useMatch } from '../state/MatchContext';
import { useGuest } from '../state/GuestContext';
import { matchBridge } from './LobbyPage';
import { GAME_META, PLAYER_COLORS } from '@mayhem/shared';
import { Sfx } from '../game/sfx';

/** Podium heights / stickman sizes — left = highest score (1st). */
const PODIUM = [
  { height: 132, size: 96, pose: 'cheer' as const, delay: '0s', label: '1st' },
  { height: 96, size: 82, pose: 'jump' as const, delay: '0.12s', label: '2nd' },
  { height: 72, size: 74, pose: 'wave' as const, delay: '0.22s', label: '3rd' },
  { height: 56, size: 66, pose: 'idle' as const, delay: '0.32s', label: '4th' },
];

export default function ResultsPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();
  const { profile, refresh } = useGuest();
  const summary = session?.summary;

  useEffect(() => {
    if (summary) Sfx.results();
  }, [summary]);

  const podiumPlayers = useMemo(() => {
    if (!summary) return [];
    // Stickman Party style: highest score on the LEFT
    return summary.finalStandings.slice(0, 4);
  }, [summary]);

  if (!summary) {
    return (
      <ScreenShell confetti={10}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <p className="font-display text-xl font-bold text-white text-outline">No results yet</p>
          <Link to="/">
            <ChunkyButton>Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const winner = summary.finalStandings[0];
  const myCoins =
    profile && summary.coinsAwarded[profile.id]
      ? summary.coinsAwarded[profile.id]
      : Object.values(summary.coinsAwarded)[0] || 0;

  const colorFor = (guestId: string, place: number) => {
    const fromOffline = matchBridge.offline
      ?.getTournamentStandings()
      .find((s) => s.guestId === guestId)?.color;
    if (fromOffline) return fromOffline;
    return PLAYER_COLORS[(place - 1) % PLAYER_COLORS.length];
  };

  return (
    <ScreenShell confetti={56} intensity="full">
      <div className="flex flex-1 flex-col items-center px-3 py-5 sm:px-4 sm:py-8">
        <div className="panel-arcade relative w-full max-w-2xl overflow-hidden p-4 text-center sm:p-8">
          <div className="pointer-events-none absolute -right-8 -top-10 hidden h-36 w-36 rounded-full bg-[#FFD200]/25 blur-2xl sm:block" />
          <div className="pointer-events-none absolute -left-10 bottom-0 hidden h-40 w-40 rounded-full bg-[#8e2de2]/20 blur-2xl sm:block" />

          <h2 className="relative font-display text-2xl font-bold text-mayhem-navy sm:text-4xl">
            {summary.mode === 'tournament' ? 'Tournament Results' : 'Results'}
          </h2>
          <p className="relative mt-1 font-display text-lg font-bold text-mayhem-purple">
            {winner?.displayName || 'Winner'} takes the crown!
          </p>
          <p className="relative mt-2 inline-flex items-center gap-1 rounded-full border-[3px] border-black bg-mayhem-yellow px-3 py-1 font-bold text-mayhem-navy shadow-chunky-sm">
            +{myCoins} coins
          </p>

          {/* Stickman Party podium: L→R by score, highest left */}
          <div className="relative mt-5 flex items-end justify-center gap-1.5 sm:mt-6 sm:gap-4">
            {podiumPlayers.map((s, i) => {
              const slot = PODIUM[i] || PODIUM[PODIUM.length - 1];
              const color = colorFor(s.guestId, s.place);
              const isFirst = i === 0;
              const stickSize = Math.round(slot.size * 0.78);
              const podiumH = Math.round(slot.height * 0.82);
              return (
                <div
                  key={s.guestId}
                  className="relative flex w-[23%] min-w-[64px] max-w-[120px] flex-col items-center sm:min-w-[72px]"
                  style={{ animationDelay: slot.delay }}
                >
                  <div
                    className={`relative z-10 mb-1 flex flex-col items-center ${
                      isFirst ? 'animate-cheer-bounce' : ''
                    }`}
                  >
                    <Stickman
                      color={color}
                      pose={isFirst ? 'cheer' : slot.pose}
                      size={stickSize}
                      showCrown={isFirst}
                      delay={slot.delay}
                    />
                  </div>
                  <div
                    className={`relative flex w-full flex-col items-center justify-end rounded-t-[14px] border-[3.5px] border-black px-1 pb-2 pt-3 shadow-[0_5px_0_0_rgba(0,0,0,0.25)] sm:border-[3.5px] ${
                      isFirst
                        ? 'bg-gradient-to-b from-[#FFE86A] to-[#FFD200]'
                        : i === 1
                          ? 'bg-gradient-to-b from-[#E8EEF8] to-[#C5D0E4]'
                          : i === 2
                            ? 'bg-gradient-to-b from-[#F3C9A0] to-[#D89A06]'
                            : 'bg-gradient-to-b from-[#DCE8FF] to-[#A8BEE0]'
                    }`}
                    style={{ height: podiumH }}
                  >
                    {isFirst && (
                      <span className="pointer-events-none absolute inset-x-1 top-1 h-[40%] rounded-t-[10px] bg-gradient-to-b from-white/50 to-transparent" />
                    )}
                    <div className="relative font-display text-xs font-bold uppercase text-mayhem-navy/70">
                      {slot.label}
                    </div>
                    <div className="relative truncate px-0.5 font-display text-sm font-bold leading-tight text-mayhem-navy sm:text-base">
                      {s.displayName}
                    </div>
                    <div className="relative mt-0.5 font-display text-lg font-bold text-mayhem-navy sm:text-xl">
                      {s.score}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <ol className="relative mt-6 space-y-2 text-left">
            {summary.finalStandings.map((s, i) => (
              <li
                key={s.guestId}
                className="flex items-center justify-between rounded-xl border-[3px] border-black bg-white px-4 py-2 shadow-chunky-sm"
                style={{
                  background:
                    i === 0
                      ? 'linear-gradient(90deg, #FFE86A 0%, #fff 60%)'
                      : undefined,
                }}
              >
                <span className="font-display font-bold text-mayhem-navy">
                  #{s.place} {s.displayName}
                </span>
                <span className="font-bold text-mayhem-navy/70">{s.score} pts</span>
              </li>
            ))}
          </ol>

          {summary.rounds.length > 1 && (
            <div className="relative mt-4 rounded-2xl border-[3px] border-black/10 bg-mayhem-navy/5 p-3 text-left text-sm font-bold text-mayhem-navy">
              {summary.rounds.map((r) => (
                <div key={r.roundIndex}>
                  R{r.roundIndex + 1} {GAME_META[r.gameId]?.shortName || r.gameId}:{' '}
                  {r.placements[0]?.displayName}
                </div>
              ))}
            </div>
          )}

          <div className="relative mt-6 flex flex-wrap justify-center gap-3">
            <ChunkyButton
              variant="green"
              size="lg"
              onClick={() => {
                void refresh();
                if (session?.playMode === 'offline') {
                  matchBridge.offline?.rematch();
                  patchSession({ summary: undefined });
                  navigate('/lobby');
                } else {
                  matchBridge.online?.sendRematch();
                  patchSession({ summary: undefined });
                  navigate('/lobby');
                }
              }}
            >
              Rematch
            </ChunkyButton>
            <Link to="/">
              <ChunkyButton
                variant="white"
                size="lg"
                onClick={() => {
                  void matchBridge.online?.leave();
                  matchBridge.offline?.stop();
                  matchBridge.online = null;
                  matchBridge.offline = null;
                }}
              >
                Home
              </ChunkyButton>
            </Link>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
